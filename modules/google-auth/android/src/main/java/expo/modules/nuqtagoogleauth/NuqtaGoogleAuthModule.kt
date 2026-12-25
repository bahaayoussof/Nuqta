package expo.modules.nuqtagoogleauth

import android.accounts.Account
import android.accounts.AccountManager
import android.app.Activity
import android.content.ActivityNotFoundException
import com.google.android.gms.auth.api.identity.AuthorizationRequest
import com.google.android.gms.auth.api.identity.AuthorizationResult
import com.google.android.gms.auth.api.identity.ClearTokenRequest
import com.google.android.gms.auth.api.identity.Identity
import com.google.android.gms.common.AccountPicker
import com.google.android.gms.common.api.ApiException
import com.google.android.gms.common.api.CommonStatusCodes
import com.google.android.gms.common.api.Scope
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.functions.Queues
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

private const val REQUEST_AUTHORIZE = 47_201
private const val REQUEST_CHOOSE_ACCOUNT = 47_202
private const val GOOGLE_ACCOUNT_TYPE = "com.google"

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
