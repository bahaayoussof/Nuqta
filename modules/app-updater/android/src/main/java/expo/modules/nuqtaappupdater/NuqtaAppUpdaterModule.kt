package expo.modules.nuqtaappupdater

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageInstaller
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.os.Build
import android.provider.Settings
import androidx.core.content.ContextCompat
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import java.security.MessageDigest

private const val ACTION_INSTALL_STATUS = "expo.modules.nuqtaappupdater.INSTALL_STATUS"

private class UpdaterException(code: String, message: String, cause: Throwable? = null) :
  CodedException(code, message, cause)

/**
 * Installs the app's own APK updates (GitHub Releases) through a PackageInstaller session.
 *
 * On Android 12+ (API 31) the session asks for no user action: once the user has allowed Nuqta to
 * install apps (REQUEST_INSTALL_PACKAGES, a one-time switch in Settings) and the manifest declares
 * UPDATE_PACKAGES_WITHOUT_USER_ACTION, an app updating itself installs without the system
 * confirmation screen. Android may still ask (STATUS_PENDING_USER_ACTION): the confirmation screen
 * is shown at once when the app is in front, or kept for `confirmPendingInstall` when it is not.
 * Android stops the app while it replaces it; it cannot reopen itself from the background.
 *
 * installApk resolves "success" (rarely seen: the process is usually gone by then) or
 * "pending_user_action" (confirmation kept for later); it rejects with E_CANCELLED when the user
 * declines, E_INSTALL otherwise. A new call ends a previous one that never got its status.
 * confirmPendingInstall shows the kept confirmation and settles the same way, with that install's
 * final status (audit Dec 24, #36: it used to be lost, so a failed install showed nothing).
 */
class NuqtaAppUpdaterModule : Module() {
  private var pending: Promise? = null
  private var receiver: BroadcastReceiver? = null
  /** The application context the receiver was registered with: it outlives a JavaScript restart. */
  private var receiverContext: Context? = null
  private var confirmIntent: Intent? = null
  /** The session under way: a late status of an older one must not settle the newer install. */
  @Volatile private var currentSession = -1

  private val context: Context
    get() = appContext.reactContext ?: throw UpdaterException("E_UNAVAILABLE", "No context")

  @Suppress("DEPRECATION")
  private fun versionName(): String? =
    context.packageManager.getPackageInfo(context.packageName, 0).versionName

  @Suppress("DEPRECATION")
  private fun installerPackageName(): String? =
    try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
        context.packageManager.getInstallSourceInfo(context.packageName).installingPackageName
      } else {
        context.packageManager.getInstallerPackageName(context.packageName)
      }
    } catch (e: Exception) {
      null
    }

  private fun canRequestPackageInstalls(): Boolean =
    Build.VERSION.SDK_INT < Build.VERSION_CODES.O || context.packageManager.canRequestPackageInstalls()

  @SuppressLint("MissingPermission")
  private fun isUnmeteredNetwork(): Boolean {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
    val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_NOT_METERED)
  }

  /**
   * Whether the phone has a network that claims internet access, from the OS network state — no
   * request is fired to test it. NET_CAPABILITY_VALIDATED is deliberately not required: Android
   * sets it only after its own connectivity check reaches Google, which fails behind some VPNs,
   * private DNS and networks that block that check, and lags a few seconds after a network
   * change — the internet works there, but backups would never run. A network that really has
   * no upstream (captive portal) makes the request itself fail, which reads as offline.
   */
  @SuppressLint("MissingPermission")
  private fun isOnline(): Boolean {
    val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return false
    val caps = cm.getNetworkCapabilities(cm.activeNetwork ?: return false) ?: return false
    return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
  }

  /**
   * SHA-256 hex (lowercase) of the file at this file:// path, streamed in 8 KiB chunks so
   * the file is never loaded into memory whole. Verifies a downloaded APK against the
   * `.sha256` asset of its GitHub release before installing it.
   */
  private fun sha256File(path: String): String {
    val file = File(Uri.parse(path).path ?: path)
    if (!file.isFile) throw UpdaterException("E_HASH", "File not found")
    val digest = MessageDigest.getInstance("SHA-256")
    file.inputStream().use { input ->
      val buffer = ByteArray(8192)
      var read: Int
      while (input.read(buffer).also { read = it } != -1) {
        digest.update(buffer, 0, read)
      }
    }
    return digest.digest().joinToString("") { "%02x".format(it.toInt() and 0xFF) }
  }

  private fun startActivity(intent: Intent) {
    val activity = appContext.currentActivity
    if (activity != null) {
      activity.startActivity(intent)
    } else {
      context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }
  }

  private fun stopListening() {
    receiver?.let { r -> runCatching { receiverContext?.unregisterReceiver(r) } }
    receiver = null
    receiverContext = null
  }

  /** Answers the waiting call, if any; `keepListening` when the install's final status is still due. */
  private fun settle(keepListening: Boolean = false, block: (Promise) -> Unit) {
    val p = pending
    pending = null
    if (!keepListening) {
      stopListening()
      confirmIntent = null
    }
    if (p != null) block(p)
  }

  private fun onStatus(intent: Intent) {
    val session = intent.getIntExtra(PackageInstaller.EXTRA_SESSION_ID, -1)
    if (session != -1 && session != currentSession) return
    val status = intent.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE)
    when (status) {
      PackageInstaller.STATUS_PENDING_USER_ACTION -> {
        val confirm: Intent? = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
          intent.getParcelableExtra(Intent.EXTRA_INTENT, Intent::class.java)
        } else {
          @Suppress("DEPRECATION")
          intent.getParcelableExtra(Intent.EXTRA_INTENT)
        }
        if (confirm == null) {
          settle { it.reject(UpdaterException("E_INSTALL", "No confirmation screen")) }
        } else if (appContext.currentActivity != null) {
          // In front: show Android's confirmation now and wait for the final status.
          runCatching { startActivity(confirm) }.onFailure { e ->
            settle { it.reject(UpdaterException("E_INSTALL", "Could not show confirmation", e)) }
          }
        } else {
          // In the background Android blocks the screen: keep it for when the app is back.
          // Still listening: its final status comes after the user has answered that screen.
          confirmIntent = confirm
          settle(keepListening = true) { it.resolve("pending_user_action") }
        }
      }
      PackageInstaller.STATUS_SUCCESS -> settle { it.resolve("success") }
      PackageInstaller.STATUS_FAILURE_ABORTED ->
        settle { it.reject(UpdaterException("E_CANCELLED", "Install cancelled")) }
      else -> {
        val message = intent.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE) ?: "status $status"
        settle { it.reject(UpdaterException("E_INSTALL", message)) }
      }
    }
  }

  /**
   * Not exported on every Android version (review Dec 23, item 4): before Android 13 a plain
   * registerReceiver let any app send this status, and its EXTRA_INTENT was then started as Nuqta.
   * ContextCompat guards older versions with a signature permission of the app's own.
   */
  private fun listen() {
    val r = object : BroadcastReceiver() {
      override fun onReceive(c: Context, intent: Intent) = onStatus(intent)
    }
    val app = context.applicationContext
    ContextCompat.registerReceiver(
      app,
      r,
      IntentFilter(ACTION_INSTALL_STATUS),
      ContextCompat.RECEIVER_NOT_EXPORTED,
    )
    receiver = r
    receiverContext = app
  }

  private fun install(path: String) {
    val file = File(Uri.parse(path).path ?: path)
    if (!file.isFile) throw UpdaterException("E_INSTALL", "APK not found")
    val installer = context.packageManager.packageInstaller
    val params = PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL)
    params.setAppPackageName(context.packageName)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
      params.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED)
    }
    val sessionId = installer.createSession(params)
    currentSession = sessionId
    try {
      installer.openSession(sessionId).use { session ->
        file.inputStream().use { input ->
          session.openWrite("base.apk", 0, file.length()).use { out ->
            input.copyTo(out)
            session.fsync(out)
          }
        }
        val status = Intent(ACTION_INSTALL_STATUS).setPackage(context.packageName)
        var flags = PendingIntent.FLAG_UPDATE_CURRENT
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) flags = flags or PendingIntent.FLAG_MUTABLE
        val callback = PendingIntent.getBroadcast(context, sessionId, status, flags)
        session.commit(callback.intentSender)
      }
    } catch (e: Exception) {
      runCatching { installer.abandonSession(sessionId) }
      throw e
    }
  }

  override fun definition() = ModuleDefinition {
    Name("NuqtaAppUpdater")

    // JavaScript restarted (an OTA update, a reload): nobody is left to answer, and the receiver
    // would stay registered for the rest of the process.
    OnDestroy {
      pending = null
      confirmIntent = null
      stopListening()
    }

    Function("versionName") { versionName() }

    Function("installerPackageName") { installerPackageName() }

    Function("isUnmeteredNetwork") { isUnmeteredNetwork() }

    /** Whether the phone has a network with internet access (OS network state, no request). */
    Function("isOnline") { isOnline() }

    /**
     * SHA-256 hex of the file at this file:// path, streamed in 8 KiB chunks. Used to verify
     * a downloaded APK against its release's `.sha256` asset before installing it.
     */
    AsyncFunction("sha256File") { path: String -> sha256File(path) }

    Function("canRequestPackageInstalls") { canRequestPackageInstalls() }

    /** True when an update can install with no screen: Android 12+ and the user's one-time OK. */
    Function("canInstallSilently") {
      Build.VERSION.SDK_INT >= Build.VERSION_CODES.S && canRequestPackageInstalls()
    }

    /** Opens Settings > Install unknown apps for Nuqta. */
    Function("openInstallPermissionSettings") {
      val intent = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:${context.packageName}"))
      } else {
        Intent(Settings.ACTION_SECURITY_SETTINGS)
      }
      startActivity(intent)
    }

    /**
     * Shows a confirmation screen kept while the app was in the background, then settles like
     * installApk with the final status. "none" when there is no screen to show any more.
     */
    AsyncFunction("confirmPendingInstall") { promise: Promise ->
      val intent = confirmIntent
      if (intent == null) {
        promise.resolve("none")
        return@AsyncFunction
      }
      confirmIntent = null
      pending = promise
      try {
        startActivity(intent)
      } catch (e: Exception) {
        settle { it.reject(UpdaterException("E_INSTALL", "Could not show confirmation", e)) }
      }
    }

    AsyncFunction("installApk") { path: String, promise: Promise ->
      // A session whose final status never came (review Dec 23, item 16) must not block every
      // later try until the app is closed: the older wait ends, and this one starts.
      settle { it.reject(UpdaterException("E_INSTALL", "Superseded by a new install")) }
      pending = promise
      try {
        listen()
        install(path)
      } catch (e: Exception) {
        settle { it.reject(UpdaterException("E_INSTALL", e.message ?: "Install failed", e)) }
      }
    }
  }
}
