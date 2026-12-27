package io.github.nadianven.timenote;

import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.content.pm.PackageManager;
import android.os.Build;
import android.util.Log;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.StandardCopyOption;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Les mises à jour, et le seul endroit qui va sur Internet : lire le numéro de la dernière version publique de TimeNote, puis télécharger son fichier.
 * Rien n'est envoyé. À l'installation, Android refuse de lui-même un fichier signé avec une autre clé ou une version plus ancienne, et garde les données.
 */
public final class MiseAJour extends JobService {
  static final String INSTALLATION = "io.github.nadianven.timenote.INSTALLATION";
  private static final int CHERCHER = 1, INSTALLER = 2, MAX = 20 << 20;
  private static final long JOUR = 24 * 60 * 60_000L;

  // Mémoire : « auto » le réglage, « essai » la dernière recherche, « prete » la version téléchargée, « refusee » celle qu'Android n'a pas voulue,
  // « appui » si l'installation ne peut pas se faire toute seule, « demande » si elle attend l'autorisation que l'utilisateur est parti donner.
  private static SharedPreferences memoire(Context c) { return c.getSharedPreferences("maj", Context.MODE_PRIVATE); }
  private static File fichier(Context c) { return new File(c.getCacheDir(), "maj.apk"); }
  private static String nom(int code) { return code / 10000 + "." + code / 100 % 100 + "." + code % 100; }
  private static int installee(Context c) { try { return c.getPackageManager().getPackageInfo(c.getPackageName(), 0).versionCode; } catch (PackageManager.NameNotFoundException e) { throw new IllegalStateException(e); } }
  private static int prete(Context c) { int n = memoire(c).getInt("prete", 0); return n > installee(c) && fichier(c).exists() ? n : 0; }
  private static boolean auto(Context c) { return memoire(c).getBoolean("auto", true); }
  /** Android 12 et plus récent laisse une application se mettre à jour sans rien demander, une fois l'autorisation donnée. */
  private static boolean seule(Context c) { return Build.VERSION.SDK_INT >= 31 && auto(c) && permis(c) && !memoire(c).getBoolean("appui", false); }
  static boolean permis(Context c) { return c.getPackageManager().canRequestPackageInstalls(); }

  static String etat(Context c) {
    int n = prete(c);
    try { return new JSONObject().put("version", nom(installee(c))).put("auto", auto(c)).put("prete", n == 0 ? "" : nom(n)).put("seule", seule(c)).put("permis", permis(c)).put("accord", Build.VERSION.SDK_INT >= 31 && !permis(c)).toString(); }
    catch (JSONException e) { throw new IllegalStateException(e); }
  }
  private static void dire(Context c, String quoi, String valeur) { try { Rappels.evenement(c, new JSONObject().put("type", "maj").put(quoi, valeur)); } catch (JSONException e) { Log.e("TimeNote", "maj", e); } }

  /* ---------- Quand ---------- */
  static void regler(Context c, boolean oui) { memoire(c).edit().putBoolean("auto", oui).apply(); programmer(c); }

  /** Une recherche par jour, même TimeNote fermé ; l'installation attend que le téléphone ne serve pas. */
  static void programmer(Context c) {
    JobScheduler s = c.getSystemService(JobScheduler.class); ComponentName ici = new ComponentName(c, MiseAJour.class);
    if (!auto(c)) { s.cancel(CHERCHER); s.cancel(INSTALLER); return; }
    if (s.getPendingJob(CHERCHER) == null) s.schedule(new JobInfo.Builder(CHERCHER, ici).setPeriodic(JOUR).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
    if (prete(c) > 0 && seule(c) && s.getPendingJob(INSTALLER) == null) s.schedule(new JobInfo.Builder(INSTALLER, ici).setRequiresDeviceIdle(true).setPersisted(true).build());
  }
  @Override public boolean onStartJob(JobParameters p) {
    new Thread(() -> {
      if (p.getJobId() == CHERCHER) { chercher(this, false); programmer(this); }
      else if (prete(this) > 0 && seule(this) && !Ecran.ouvert()) installer(this);
      jobFinished(p, false);
    }).start();
    return true;
  }
  @Override public boolean onStopJob(JobParameters p) { return false; }

  /** L'écran s'affiche : on finit l'installation qui attendait une autorisation, et on cherche si la tâche du jour n'a pas pu passer. */
  static void ouvrir(Context c) {
    boolean demande = memoire(c).getBoolean("demande", false), tard = auto(c) && Math.abs(System.currentTimeMillis() - memoire(c).getLong("essai", 0)) > JOUR;
    if (demande) memoire(c).edit().remove("demande").apply();
    new Thread(() -> { if (demande && permis(c)) installer(c); if (tard) { chercher(c, false); Ecran.signaler(); } programmer(c); }).start();
  }
  static void demander(Context c) { memoire(c).edit().putBoolean("demande", prete(c) > 0).commit(); } // écrit tout de suite : Android ferme parfois l'application en donnant l'autorisation

  /** TimeNote vient d'être remplacé par une version plus récente. */
  static void faite(Context c) {
    fichier(c).delete(); memoire(c).edit().remove("prete").remove("refusee").remove("appui").remove("demande").apply();
    programmer(c); dire(c, "faite", nom(installee(c)));
  }

  /* ---------- Chercher et télécharger ---------- */
  static synchronized void chercher(Context c, boolean main) {
    String r = "erreur"; memoire(c).edit().putLong("essai", System.currentTimeMillis()).apply();
    try { r = nouvelle(c, main) ? "prete" : "rien"; } catch (IOException | JSONException | GeneralSecurityException | RuntimeException e) { Log.w("TimeNote", "recherche de mise à jour : " + e); }
    if (main) dire(c, "recherche", r);
  }

  private static boolean nouvelle(Context c, boolean main) throws IOException, JSONException, GeneralSecurityException {
    JSONObject v = new JSONObject(new String(telecharger(c.getString(R.string.maj_derniere), 1 << 20), StandardCharsets.UTF_8));
    String etiquette = v.getString("tag_name"); Matcher m = Pattern.compile("v?(\\d{1,2})\\.(\\d{1,2})\\.(\\d{1,2})").matcher(etiquette);
    if (!m.matches()) return false;
    int code = Integer.parseInt(m.group(1)) * 10000 + Integer.parseInt(m.group(2)) * 100 + Integer.parseInt(m.group(3)); // comme scripts/android.mjs
    if (code <= installee(c)) { fichier(c).delete(); return false; }
    if (code == prete(c)) return true;
    if (code == memoire(c).getInt("refusee", 0) && !main) return false;
    String f = "TimeNote-" + nom(code) + "-android.apk"; JSONArray l = v.getJSONArray("assets");
    for (int i = 0; i < l.length(); i++) if (f.equals(l.getJSONObject(i).optString("name"))) {
      byte[] b = telecharger(c.getString(R.string.maj_fichiers) + etiquette + "/" + f, MAX); // adresse écrite ici, jamais lue dans la réponse
      StringBuilder h = new StringBuilder("sha256:"); for (byte x : MessageDigest.getInstance("SHA-256").digest(b)) h.append(String.format("%02x", x));
      if (!h.toString().equals(l.getJSONObject(i).optString("digest"))) throw new IOException("fichier abîmé");
      File t = new File(c.getCacheDir(), "maj.tmp"); Files.write(t.toPath(), b);
      PackageInfo p = c.getPackageManager().getPackageArchiveInfo(t.getPath(), 0);
      if (p == null || !c.getPackageName().equals(p.packageName) || p.versionCode != code) { t.delete(); throw new IOException("ce n'est pas TimeNote " + nom(code)); }
      Files.move(t.toPath(), fichier(c).toPath(), StandardCopyOption.REPLACE_EXISTING);
      memoire(c).edit().putInt("prete", code).remove("appui").remove("refusee").apply();
      return true;
    }
    return false; // version sans fichier Android
  }

  private static byte[] telecharger(String adresse, int max) throws IOException {
    HttpURLConnection h = (HttpURLConnection) new URL(adresse).openConnection();
    h.setConnectTimeout(15_000); h.setReadTimeout(15_000); h.setUseCaches(false); h.setRequestProperty("User-Agent", "TimeNote"); // sinon Android y met le modèle du téléphone
    try {
      if (h.getResponseCode() != 200) throw new IOException("réponse " + h.getResponseCode());
      ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] t = new byte[1 << 16];
      try (InputStream i = h.getInputStream()) { for (int n; (n = i.read(t)) > 0; ) { b.write(t, 0, n); if (b.size() > max) throw new IOException("trop gros"); } }
      return b.toByteArray();
    } finally { h.disconnect(); }
  }

  /* ---------- Installer ---------- */
  static synchronized void installer(Context c) {
    int n = prete(c); if (n == 0) return;
    try {
      abandonner(c);
      PackageInstaller p = c.getPackageManager().getPackageInstaller();
      PackageInstaller.SessionParams s = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); s.setAppPackageName(c.getPackageName());
      if (Build.VERSION.SDK_INT >= 31) s.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
      int id = p.createSession(s);
      try (PackageInstaller.Session x = p.openSession(id)) {
        try (OutputStream o = x.openWrite("TimeNote", 0, fichier(c).length())) { Files.copy(fichier(c).toPath(), o); x.fsync(o); }
        // Android complète cette réponse : elle doit être modifiable. Elle ne peut aller qu'à notre Recepteur, fermé aux autres applications.
        x.commit(PendingIntent.getBroadcast(c, 0, new Intent(c, Recepteur.class).setAction(INSTALLATION), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
      }
    } catch (IOException | RuntimeException e) { Log.e("TimeNote", "installation", e); rate(c, n, false); }
  }
  private static void abandonner(Context c) {
    PackageInstaller p = c.getPackageManager().getPackageInstaller();
    for (PackageInstaller.SessionInfo s : p.getMySessions()) try { p.abandonSession(s.getSessionId()); } catch (RuntimeException e) { Log.w("TimeNote", "abandon", e); }
  }
  private static void rate(Context c, int n, boolean jamais) { // la suite demande un appui ; une version qu'Android n'acceptera jamais est oubliée
    SharedPreferences.Editor e = memoire(c).edit().putBoolean("appui", true); if (jamais) { fichier(c).delete(); e.remove("prete").putInt("refusee", n); }
    e.apply(); dire(c, "echec", nom(n));
  }

  /** La réponse d'Android. En cas de réussite, TimeNote est fermé avant de la recevoir : voir « faite ». */
  static void resultat(Context c, Intent i) {
    int r = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE), n = prete(c);
    if (r == PackageInstaller.STATUS_SUCCESS || n == 0) return;
    if (r == PackageInstaller.STATUS_PENDING_USER_ACTION) {
      Intent confirmer = i.getParcelableExtra(Intent.EXTRA_INTENT);
      if (confirmer != null && Ecran.confirmer(confirmer)) return;
      memoire(c).edit().putBoolean("appui", true).apply(); abandonner(c); // TimeNote est fermé : le bandeau le proposera à la prochaine ouverture
    } else if (r == PackageInstaller.STATUS_FAILURE_ABORTED) { memoire(c).edit().putBoolean("appui", true).apply(); Ecran.signaler(); } // l'utilisateur a dit non
    else { Log.w("TimeNote", "installation refusée : " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE)); rate(c, n, r == PackageInstaller.STATUS_FAILURE_CONFLICT || r == PackageInstaller.STATUS_FAILURE_INVALID || r == PackageInstaller.STATUS_FAILURE_INCOMPATIBLE); }
  }
}
