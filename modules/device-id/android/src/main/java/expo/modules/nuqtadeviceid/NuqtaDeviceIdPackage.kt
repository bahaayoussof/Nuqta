package expo.modules.nuqtadeviceid

import android.app.Application
import android.content.Context
import android.provider.Settings
import android.util.Log
import expo.modules.core.interfaces.ApplicationLifecycleListener
import expo.modules.core.interfaces.Package
import java.io.File
import java.security.MessageDigest

/**
 * Counts a phone once in Sentry, however often Nuqta is reinstalled on it.
 *
 * The phones Sentry counts (release health) are told apart by the id that `sentry-android` reads
 * from `filesDir/INSTALLATION`. Left alone it writes a random one there, which goes away with the
 * app, so a reinstall counts as a new phone. `Sentry.setUser` doesn't change it: a session takes
 * `options.distinctId`, which is filled from this file.
 *
 * So this writes, before React Native and Sentry start, a SHA-256 of Android's ANDROID_ID with an
 * app prefix. The ANDROID_ID itself is never stored or sent. Android keeps it per signing key and
 * user: it survives a reinstall, and changes with a factory reset or another signing key.
 *
 * The file name belongs to the SDK, not to its public API: tests/unit/diagnostics/deviceId.test.ts
 * fails when sentry-android's version changes, so it gets checked again.
 */
class NuqtaDeviceIdPackage : Package {
  override fun createApplicationLifecycleListeners(context: Context): List<ApplicationLifecycleListener> =
    listOf(
      object : ApplicationLifecycleListener {
        override fun onCreate(application: Application) = writeDeviceId(application)
      },
    )
}

private const val SENTRY_ID_FILE = "INSTALLATION"

private fun writeDeviceId(context: Context) {
  try {
    val androidId = Settings.Secure.getString(context.contentResolver, Settings.Secure.ANDROID_ID)
    // Without one, Sentry keeps its own random id.
    if (androidId.isNullOrBlank()) return
    val id = MessageDigest.getInstance("SHA-256")
      .digest("com.nuqta.app:device:$androidId".toByteArray())
      .joinToString("") { "%02x".format(it) }
      .take(32)
    val file = File(context.filesDir, SENTRY_ID_FILE)
    if (!file.exists() || file.readText() != id) file.writeText(id)
  } catch (error: Exception) {
    // Counting must never stop the app from opening.
    Log.w("NuqtaDeviceId", "Could not set the device id", error)
  }
}
