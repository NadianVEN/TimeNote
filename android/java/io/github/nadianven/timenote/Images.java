package io.github.nadianven.timenote;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.FileOutputStream;
import java.io.IOException;

/** Prête l'image d'une semaine à l'application choisie pour l'envoyer, et rien d'autre. */
public final class Images extends ContentProvider {
  private static File dossier(Context c) { File d = new File(c.getCacheDir(), "partage"); d.mkdirs(); return d; }
  static String propre(String nom) { String n = nom.replaceAll("[^\\p{L}\\p{N} ._-]", "").replaceAll("^\\.+", ""); return n.isEmpty() ? "TimeNote" : n.substring(0, Math.min(n.length(), 80)); }

  static Uri preparer(Context c, String nom, byte[] image) throws IOException {
    File f = new File(dossier(c), propre(nom));
    try (FileOutputStream o = new FileOutputStream(f)) { o.write(image); }
    return new Uri.Builder().scheme("content").authority(c.getPackageName() + ".images").appendPath(f.getName()).build();
  }
  private File fichier(Uri u) throws FileNotFoundException {
    String n = u.getLastPathSegment();
    if (u.getPathSegments().size() != 1 || n == null || !n.equals(propre(n))) throw new FileNotFoundException();
    File f = new File(dossier(getContext()), n);
    if (!f.isFile()) throw new FileNotFoundException();
    return f;
  }

  @Override public boolean onCreate() { return true; }
  @Override public String getType(Uri u) { return "image/png"; }
  @Override public ParcelFileDescriptor openFile(Uri u, String mode) throws FileNotFoundException {
    if (!"r".equals(mode)) throw new SecurityException("lecture seule");
    return ParcelFileDescriptor.open(fichier(u), ParcelFileDescriptor.MODE_READ_ONLY);
  }
  @Override public Cursor query(Uri u, String[] colonnes, String s, String[] a, String t) {
    MatrixCursor r = new MatrixCursor(new String[] { OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE });
    try { File f = fichier(u); r.addRow(new Object[] { f.getName(), f.length() }); } catch (FileNotFoundException e) { /* rien à montrer */ }
    return r;
  }
  @Override public Uri insert(Uri u, ContentValues v) { throw new UnsupportedOperationException(); }
  @Override public int delete(Uri u, String s, String[] a) { throw new UnsupportedOperationException(); }
  @Override public int update(Uri u, ContentValues v, String s, String[] a) { throw new UnsupportedOperationException(); }
}
