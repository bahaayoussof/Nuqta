package expo.modules.nuqtagoogleauth

import android.accounts.Account
import android.accounts.AccountManager
import android.app.Activity
import android.content.ActivityNotFoundException
import android.os.Handler
import android.os.Looper
import androidx.credentials.ClearCredentialStateRequest
import androidx.credentials.CredentialManager
import androidx.credentials.CredentialManagerCallback
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.GetCredentialResponse
import androidx.credentials.exceptions.ClearCredentialException
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.AccountPicker
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.util.concurrent.Executor

private const val REQUEST_AUTHORIZE = 47_201
private const val REQUEST_CHOOSE_ACCOUNT = 47_202
private const val GOOGLE_ACCOUNT_TYPE = "com.google"
/** The type some Google versions give the button flow's answer; the same data as the usual one. */
private const val SIWG_CREDENTIAL_SUFFIX = "TYPE_GOOGLE_ID_TOKEN_SIWG_CREDENTIAL"

private class GoogleAuthException(code: String, message: String, cause: Throwable? = null) :
  CodedException(code, message, cause)

/**
 * Google authorization for Drive backup through Play Services' AuthorizationClient. No sign-in
 * session and no token storage here: Play Services keeps the grant, the app asks for a short-lived
 * access token when it needs one.
 */
class NuqtaGoogleAuthModule : Module() {
  private var pending: Promise? = null
  private var pendingChoice: Promise? = null
  private val mainThread = Handler(Looper.getMainLooper()).let { main -> Executor { main.post(it) } }

  private val context
    get() = appContext.reactContext ?: throw GoogleAuthException("E_UNAVAILABLE", "No context")

  /**
   * `account`: the email the app is linked to. Without it Google picks an account itself, and with
   * two on the phone a backup could go to the wrong one (audit Dec 24, #36).
   */
  private fun request(scopes: List<String>, account: String?): AuthorizationRequest {
    val builder = AuthorizationRequest.builder().setRequestedScopes(scopes.map { Scope(it) })
    if (!account.isNullOrBlank()) builder.setAccount(Account(account, GOOGLE_ACCOUNT_TYPE))
    return builder.build()
  }

  override fun definition() = ModuleDefinition {
    Name("NuqtaGoogleAuth")

    // Google's sign-in window, the one behind its "Sign in with Google" button (Credential Manager),
    // where the user picks the account. Like the list below it only answers the chosen email: the ID
    // token that comes with it is dropped here, and `authorize` asks for Drive. `webClientId` is the
    // project's "Web application" OAuth client, which Google requires here; it is not a secret.
    // E_CANCELLED: the user closed it. E_NO_WINDOW: it could not show or finish (a client not set
    // up), and the caller opens the list instead.
    AsyncFunction("chooseAccountInWindow") { webClientId: String, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(GoogleAuthException("E_NO_ACTIVITY", "No foreground activity"))
        return@AsyncFunction
      }
      try {
        val option = GetSignInWithGoogleOption.Builder(webClientId).build()
        val request = GetCredentialRequest.Builder()
          .addCredentialOption(option)
          .build()
        CredentialManager.create(activity).getCredentialAsync(
          activity,
          request,
          null,
          mainThread,
          object : CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {
            override fun onResult(result: GetCredentialResponse) {
              val email = emailOf(result)
              if (email.isNullOrBlank()) {
                promise.reject(GoogleAuthException("E_NO_WINDOW", "The window gave no email"))
              } else {
                promise.resolve(email)
              }
            }

            override fun onError(e: GetCredentialException) = promise.reject(windowError(e))
          }
        )
      } catch (e: Exception) {
        promise.reject(GoogleAuthException("E_NO_WINDOW", e.message ?: "Could not show the window", e))
      }
    }.runOnQueue(Queues.MAIN)

    // Signing out: Credential Manager forgets the account chosen in the window.
    AsyncFunction("clearAccountChoice") { promise: Promise ->
      try {
        CredentialManager.create(context).clearCredentialStateAsync(
          ClearCredentialStateRequest(),
          null,
          mainThread,
          object : CredentialManagerCallback<Void?, ClearCredentialException> {
            override fun onResult(result: Void?) = promise.resolve(null)
            override fun onError(e: ClearCredentialException) =
              promise.reject(GoogleAuthException("E_FAILED", e.message ?: "Could not clear", e))
          }
        )
      } catch (e: Exception) {
        promise.reject(GoogleAuthException("E_FAILED", e.message ?: "Could not clear", e))
      }
    }

    // Google's list of the accounts on the phone, shown every time, also with one account: without
    // it `authorize` goes straight back to the account it used last. It only answers the chosen
    // email: nothing is signed in or allowed until `authorize` is called for it.
    AsyncFunction("chooseAccount") { promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(GoogleAuthException("E_NO_ACTIVITY", "No foreground activity"))
        return@AsyncFunction
      }
      val options = AccountPicker.AccountChooserOptions.Builder()
        .setAllowableAccountsTypes(listOf(GOOGLE_ACCOUNT_TYPE))
        .setAlwaysShowAccountPicker(true)
        .build()
      // A list that never answered (its screen was destroyed) must not block the next one.
      pendingChoice?.reject(GoogleAuthException("E_CANCELLED", "Another account list was opened"))
      pendingChoice = promise
      try {
        activity.startActivityForResult(
          AccountPicker.newChooseAccountIntent(options),
          REQUEST_CHOOSE_ACCOUNT
        )
      } catch (e: ActivityNotFoundException) {
        pendingChoice = null
        promise.reject(GoogleAuthException("E_UNAVAILABLE", "Google Play services unavailable", e))
      } catch (e: Exception) {
        pendingChoice = null
        promise.reject(GoogleAuthException("E_FAILED", "Could not show the account list", e))
      }
    }.runOnQueue(Queues.MAIN)

    AsyncFunction("authorize") { scopes: List<String>, account: String?, promise: Promise ->
      val activity = appContext.currentActivity
      if (activity == null) {
        promise.reject(GoogleAuthException("E_NO_ACTIVITY", "No foreground activity"))
        return@AsyncFunction
      }
      if (pending != null) {
        promise.reject(GoogleAuthException("E_FAILED", "Authorization already in progress"))
        return@AsyncFunction
      }
      Identity.getAuthorizationClient(activity)
        .authorize(request(scopes, account))
        .addOnSuccessListener { result: AuthorizationResult ->
          val intent = result.pendingIntent
          if (result.hasResolution() && intent != null) {
            pending = promise
            try {
              activity.startIntentSenderForResult(intent.intentSender, REQUEST_AUTHORIZE, null, 0, 0, 0, null)
            } catch (e: Exception) {
              pending = null
              promise.reject(GoogleAuthException("E_FAILED", "Could not show Google consent", e))
            }
          } else {
            resolveToken(result, promise)
          }
        }
        .addOnFailureListener { e -> promise.reject(toCoded(e)) }
    }

    AsyncFunction("getAccessToken") { scopes: List<String>, account: String?, promise: Promise ->
      Identity.getAuthorizationClient(context)
        .authorize(request(scopes, account))
        .addOnSuccessListener { result: AuthorizationResult ->
          // A resolution means the user has to be asked again: the caller shows "link again".
          if (result.hasResolution()) promise.resolve(null) else promise.resolve(result.accessToken)
        }
        .addOnFailureListener { e -> promise.reject(toCoded(e)) }
    }

    AsyncFunction("clearToken") { token: String, promise: Promise ->
      Identity.getAuthorizationClient(context)
        .clearToken(ClearTokenRequest.builder().setToken(token).build())
        .addOnSuccessListener { promise.resolve(null) }
        .addOnFailureListener { e -> promise.reject(toCoded(e)) }
    }

    OnActivityResult { activity, payload ->
      if (payload.requestCode == REQUEST_CHOOSE_ACCOUNT) {
        val choice = pendingChoice ?: return@OnActivityResult
        pendingChoice = null
        val email = payload.data?.getStringExtra(AccountManager.KEY_ACCOUNT_NAME)
        if (payload.resultCode == Activity.RESULT_OK && !email.isNullOrBlank()) {
          choice.resolve(email)
        } else {
          choice.reject(GoogleAuthException("E_CANCELLED", "No account chosen"))
        }
        return@OnActivityResult
      }
      if (payload.requestCode != REQUEST_AUTHORIZE) return@OnActivityResult
      val promise = pending ?: return@OnActivityResult
      pending = null
      if (payload.resultCode != Activity.RESULT_OK || payload.data == null) {
        promise.reject(GoogleAuthException("E_CANCELLED", "The user cancelled"))
        return@OnActivityResult
      }
      try {
        val result = Identity.getAuthorizationClient(activity).getAuthorizationResultFromIntent(payload.data)
        resolveToken(result, promise)
      } catch (e: Exception) {
        promise.reject(toCoded(e))
      }
    }
  }

  private fun emailOf(response: GetCredentialResponse): String? {
    val credential = response.credential as? CustomCredential ?: return null
    val isGoogle = credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL ||
      credential.type.endsWith(SIWG_CREDENTIAL_SUFFIX)
    if (!isGoogle) return null
    // `id` is the account's email (googleid 1.1).
    return GoogleIdTokenCredential.createFrom(credential.data).id
  }

  /**
   * Google also answers "cancelled" when it is not the user who closed the window: a client or SHA-1
   * that is not set up ("Account reauth failed"), or a pause after several closed ones
   * ("temporarily blocked"). Those must open the list, not look like a press that did nothing.
   */
  private fun windowError(e: GetCredentialException): CodedException {
    val message = e.message.orEmpty()
    val closedByUser = e is GetCredentialCancellationException &&
      !message.contains("reauth failed", ignoreCase = true) &&
      !message.contains("temporarily blocked", ignoreCase = true)
    return GoogleAuthException(
      if (closedByUser) "E_CANCELLED" else "E_NO_WINDOW",
      "${e.javaClass.simpleName}: $message",
      e
    )
  }

  private fun resolveToken(result: AuthorizationResult, promise: Promise) {
    val token = result.accessToken
    if (token == null) {
      promise.reject(GoogleAuthException("E_FAILED", "No access token"))
    } else {
      // Granular consent: the user may allow the email and untick Drive.
      promise.resolve(mapOf("accessToken" to token, "grantedScopes" to result.grantedScopes))
    }
  }

  private fun toCoded(e: Exception): CodedException {
    if (e is ApiException) {
      return when (e.statusCode) {
        CommonStatusCodes.DEVELOPER_ERROR ->
          GoogleAuthException("E_SETUP", "OAuth client or SHA-1 not set up", e)
        CommonStatusCodes.NETWORK_ERROR -> GoogleAuthException("E_NETWORK", "No connection", e)
        CommonStatusCodes.CANCELED, 12501 -> GoogleAuthException("E_CANCELLED", "The user cancelled", e)
        CommonStatusCodes.API_NOT_CONNECTED, CommonStatusCodes.SERVICE_DISABLED ->
          GoogleAuthException("E_UNAVAILABLE", "Google Play services unavailable", e)
        else -> GoogleAuthException("E_FAILED", e.message ?: "Authorization failed", e)
      }
    }
    return GoogleAuthException("E_FAILED", e.message ?: "Authorization failed", e)
  }
}
