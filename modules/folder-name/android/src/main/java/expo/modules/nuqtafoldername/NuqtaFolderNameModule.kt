package expo.modules.nuqtafoldername

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.util.Log
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

/**
 * The name Android itself shows for a picked folder (the export sheet's "فولدر Nuqta").
 *
 * The folder picker returns only an address, and the Downloads app writes a number in it
 * (`tree/msd%3A2164`) where other apps write the path. The name is the document's display name,
 * read with the access the picker already gave.
 */
class NuqtaFolderNameModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("NuqtaFolderName")

    // Synchronous, like expo-file-system's own look at the folder: one row from its provider.
    Function("displayName") { folderUri: String ->
      val context = appContext.reactContext
      if (context == null) null else displayName(context, Uri.parse(folderUri))
    }
  }

  private fun displayName(context: Context, folder: Uri): String? =
    try {
      // The picker gives a `tree/…` address; a `tree/…/document/…` one names its own document.
      val id =
        if (DocumentsContract.isDocumentUri(context, folder)) {
          DocumentsContract.getDocumentId(folder)
        } else {
          DocumentsContract.getTreeDocumentId(folder)
        }
      context.contentResolver
        .query(
          DocumentsContract.buildDocumentUriUsingTree(folder, id),
          arrayOf(DocumentsContract.Document.COLUMN_DISPLAY_NAME),
          null,
          null,
          null,
        )
        ?.use { row -> if (row.moveToFirst()) row.getString(0) else null }
    } catch (error: Exception) {
      // Gone, or no longer allowed: the app reads what it can from the address.
      Log.w("NuqtaFolderName", "Could not read the folder's name", error)
      null
    }
}
