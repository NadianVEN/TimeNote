package io.github.nadianven.timenote;

import android.content.Context;
import android.util.AtomicFile;
import android.util.JsonReader;
import android.util.JsonToken;
import android.util.Log;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.StringReader;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;

/** L'agenda sur le téléphone : agenda.json, et une copie par jour gardée 30 jours. */
final class Fichiers {
  private static final int GARDEES = 30;
  private Fichiers() {}

  private static AtomicFile agenda(Context c) { return new AtomicFile(new File(c.getFilesDir(), "agenda.json")); }
  private static File dossier(Context c) { File d = new File(c.getFilesDir(), "Sauvegardes"); d.mkdirs(); return d; }
  private static File[] copies(Context c) {
    File[] l = dossier(c).listFiles((d, n) -> n.matches("agenda-\\d{4}-\\d{2}-\\d{2}\\.json"));
    if (l == null) return new File[0];
    Arrays.sort(l); return l;
  }
  /** L'image d'arrière-plan : reçue par morceaux à côté, elle ne remplace l'ancienne qu'une fois complète. */
  static File fond(Context c) { return new File(c.getFilesDir(), "fond"); }
  static boolean fond(Context c, byte[] b, boolean debut, boolean fin) {
    File f = new File(c.getFilesDir(), "fond.tmp");
    if (!debut && f.length() + b.length > 50L * 1024 * 1024) { f.delete(); return false; }
    try (FileOutputStream o = new FileOutputStream(f, !debut)) { o.write(b); if (fin) o.getFD().sync(); }
    catch (IOException e) { Log.e("TimeNote", "arrière-plan", e); f.delete(); return false; }
    return !fin || f.renameTo(fond(c));
  }
  private static String texte(AtomicFile f) throws IOException { return new String(f.readFully(), StandardCharsets.UTF_8); }

  /** Vrai si le texte est un objet JSON complet : un fichier coupé en route ne passe pas. */
  private static boolean valide(String t) {
    try (JsonReader r = new JsonReader(new StringReader(t))) {
      if (r.peek() != JsonToken.BEGIN_OBJECT) return false;
      r.skipValue(); return r.peek() == JsonToken.END_DOCUMENT;
    } catch (IOException | IllegalStateException | NumberFormatException e) { return false; }
  }
  private static boolean ecrire(AtomicFile f, byte[] b) {
    FileOutputStream o = null;
    try { o = f.startWrite(); o.write(b); f.finishWrite(o); return true; }
    catch (IOException e) { Log.e("TimeNote", "écriture", e); if (o != null) f.failWrite(o); return false; }
  }

  static synchronized String lire(Context c) {
    AtomicFile f = agenda(c);
    boolean abime = false;
    try { String t = texte(f); if (valide(t)) return t; abime = true; }
    catch (IOException e) { abime = f.getBaseFile().exists(); }
    if (abime && !f.getBaseFile().renameTo(new File(c.getFilesDir(), "agenda-illisible-" + System.currentTimeMillis() + ".json"))) Log.e("TimeNote", "agenda illisible non mis de côté");
    File[] l = copies(c);
    for (int i = l.length - 1; i >= 0; i--) try { String t = texte(new AtomicFile(l[i])); if (valide(t)) return t; } catch (IOException e) { /* copie suivante */ }
    return "";
  }

  static synchronized boolean ecrire(Context c, String texte, String jour) {
    if (!jour.matches("\\d{4}-\\d{2}-\\d{2}") || !valide(texte)) return false;
    AtomicFile f = agenda(c);
    File copie = new File(dossier(c), "agenda-" + jour + ".json");
    if (!copie.exists()) try { // l'état d'avant la première modification du jour
      String avant = texte(f);
      if (valide(avant) && ecrire(new AtomicFile(copie), avant.getBytes(StandardCharsets.UTF_8))) { File[] l = copies(c); for (int i = 0; i < l.length - GARDEES; i++) l[i].delete(); }
    } catch (IOException e) { /* premier enregistrement : rien à copier */ }
    return ecrire(f, texte.getBytes(StandardCharsets.UTF_8));
  }
}
