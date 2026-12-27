package io.github.nadianven.timenote;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.net.Uri;
import android.os.Build;
import android.util.Log;
import java.time.Instant;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.format.DateTimeFormatter;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Les rappels, annoncés même quand TimeNote est fermé. Une seule alarme à la fois : la prochaine.
 * Les heures de l'agenda sont des « heures du mur » rangées comme de l'UTC ; elles ne deviennent un instant qu'ici, avec le fuseau du moment.
 */
final class Rappels {
  static final String SONNER = "io.github.nadianven.timenote.SONNER", REPORTER = "io.github.nadianven.timenote.REPORTER", FAIT = "io.github.nadianven.timenote.FAIT", OUVRIR = "io.github.nadianven.timenote.OUVRIR";
  private static final long MINUTE = 60_000L, JOUR = 24 * 60 * MINUTE;
  private Rappels() {}

  private static SharedPreferences memoire(Context c) { return c.getSharedPreferences("rappels", Context.MODE_PRIVATE); }
  private static JSONArray liste(Context c, String nom) { try { return new JSONArray(memoire(c).getString(nom, "[]")); } catch (JSONException e) { return new JSONArray(); } }
  private static LocalDateTime mur(long ms) { return LocalDateTime.ofEpochSecond(Math.floorDiv(ms, 1000L), 0, ZoneOffset.UTC); }
  private static long instant(long ms) { return mur(ms).atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(); }
  private static boolean meme(JSONObject a, JSONObject b) { return a.optString("id").equals(b.optString("id")) && a.optString("key").equals(b.optString("key")); }
  private static JSONArray sans(JSONArray l, JSONObject e) { JSONArray r = new JSONArray(); for (int i = 0; i < l.length(); i++) if (!meme(l.optJSONObject(i), e)) r.put(l.optJSONObject(i)); return r; }

  /** Nouvelle liste envoyée par l'agenda à chaque enregistrement. Rend vrai s'il y a quelque chose à annoncer. */
  static synchronized boolean planifier(Context c, String json) throws JSONException {
    JSONObject o = new JSONObject(json);
    JSONArray l = o.getJSONArray("list"), reports = liste(c, "reports"), gardes = new JSONArray();
    long maintenant = System.currentTimeMillis();
    for (int i = 0; i < reports.length(); i++) { // un report suit son rendez-vous : supprimé ou coché, il ne sonne plus
      JSONObject r = reports.getJSONObject(i); boolean garde = instant(r.optLong("at")) < maintenant - JOUR + 60 * MINUTE; // trop ancien pour être encore dans la liste
      for (int k = 0; k < l.length() && !garde; k++) garde = meme(l.getJSONObject(k), r);
      if (garde) gardes.put(r);
    }
    SharedPreferences.Editor e = memoire(c).edit().putString("liste", l.toString()).putString("reports", gardes.toString()).putBoolean("son", o.optBoolean("sound", true));
    if (!memoire(c).contains("dernier")) e.putLong("dernier", maintenant);
    e.apply(); passer(c);
    return l.length() > 0;
  }

  /** Annonce ce qui est arrivé à l'heure depuis le dernier passage, puis règle l'alarme suivante. */
  static synchronized void passer(Context c) {
    long maintenant = System.currentTimeMillis(), dernier = Math.min(memoire(c).getLong("dernier", maintenant), maintenant), prochain = Long.MAX_VALUE;
    JSONArray l = liste(c, "liste"), reports = liste(c, "reports"), restent = new JSONArray();
    for (int i = 0; i < l.length(); i++) {
      JSONObject r = l.optJSONObject(i); long at = instant(r.optLong("at"));
      if (at > maintenant) prochain = Math.min(prochain, at);
      else if (at > dernier && instant(r.optLong("end")) > maintenant - JOUR) annoncer(c, r);
    }
    for (int i = 0; i < reports.length(); i++) {
      JSONObject r = reports.optJSONObject(i); long at = r.optLong("quand");
      if (at > maintenant) { prochain = Math.min(prochain, at); restent.put(r); } else annoncer(c, r);
    }
    memoire(c).edit().putLong("dernier", maintenant).putString("reports", restent.toString()).apply();
    AlarmManager a = c.getSystemService(AlarmManager.class);
    PendingIntent p = PendingIntent.getBroadcast(c, 0, new Intent(c, Recepteur.class).setAction(SONNER), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    if (prochain == Long.MAX_VALUE) { a.cancel(p); return; }
    if (Build.VERSION.SDK_INT < 31 || a.canScheduleExactAlarms()) a.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prochain, p);
    else a.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, prochain, p);
  }

  private static PendingIntent bouton(Context c, String action, JSONObject r, int minutes) {
    Intent i = new Intent(c, Recepteur.class).setAction(action).setData(adresse(r, minutes)).putExtra("rappel", r.toString()).putExtra("minutes", minutes);
    return PendingIntent.getBroadcast(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
  }
  private static Uri adresse(JSONObject r, int minutes) { return new Uri.Builder().scheme("timenote").authority("rappel").appendPath(r.optString("id")).appendPath(r.optString("key")).appendPath("" + minutes).build(); }

  private static String quand(JSONObject r) {
    LocalDateTime debut = mur(r.optLong("start")); LocalDate jour = debut.toLocalDate(), ici = LocalDate.now();
    String j = jour.equals(ici) ? "Aujourd'hui" : jour.equals(ici.plusDays(1)) ? "Demain" : jour.equals(ici.minusDays(1)) ? "Hier" : jour.format(DateTimeFormatter.ofPattern("EEEE d MMMM", Locale.FRANCE));
    String t = r.optBoolean("allDay") ? j : j + " à " + debut.format(DateTimeFormatter.ofPattern("HH:mm", Locale.FRANCE));
    return r.optString("place").isEmpty() ? t : t + ", " + r.optString("place");
  }

  private static void annoncer(Context c, JSONObject r) {
    NotificationManager n = c.getSystemService(NotificationManager.class);
    boolean son = memoire(c).getBoolean("son", true); // Android fige le son d'une catégorie : il en faut donc deux
    NotificationChannel k = new NotificationChannel(son ? "rappels" : "rappels-muets", son ? "Rappels" : "Rappels sans son", NotificationManager.IMPORTANCE_HIGH);
    if (!son) { k.setSound(null, null); k.enableVibration(false); }
    n.createNotificationChannel(k);
    Intent ouvrir = new Intent(c, Ecran.class).setAction(OUVRIR).setData(adresse(r, 0)).putExtra("id", r.optString("id")).putExtra("key", r.optString("key"));
    Notification.Builder b = new Notification.Builder(c, k.getId()).setSmallIcon(R.drawable.rappel).setColor(c.getColor(R.color.encre)).setContentTitle(r.optString("title")).setContentText(quand(r))
      .setStyle(new Notification.BigTextStyle().bigText(quand(r))).setCategory(r.optBoolean("task") ? Notification.CATEGORY_REMINDER : Notification.CATEGORY_EVENT).setAutoCancel(true).setShowWhen(false)
      .setVisibility(Notification.VISIBILITY_PRIVATE).setContentIntent(PendingIntent.getActivity(c, 0, ouvrir, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
      .addAction(new Notification.Action.Builder(null, "10 min", bouton(c, REPORTER, r, 10)).build()).addAction(new Notification.Action.Builder(null, "1 h", bouton(c, REPORTER, r, 60)).build());
    if (r.optBoolean("task")) b.addAction(new Notification.Action.Builder(null, "Fait", bouton(c, FAIT, r, 0)).build());
    n.notify(etiquette(r), 1, b.build());
  }
  private static String etiquette(JSONObject r) { return r.optString("id") + "|" + r.optString("key"); }

  /** Un bouton d'une notification a été touché. */
  static synchronized void bouton(Context c, Intent i) {
    try {
      JSONObject r = new JSONObject(i.getStringExtra("rappel"));
      c.getSystemService(NotificationManager.class).cancel(etiquette(r), 1);
      JSONArray reports = sans(liste(c, "reports"), r);
      if (REPORTER.equals(i.getAction())) reports.put(r.put("quand", System.currentTimeMillis() + i.getIntExtra("minutes", 10) * MINUTE));
      else { memoire(c).edit().putString("liste", sans(liste(c, "liste"), r).toString()).apply(); evenement(c, new JSONObject().put("type", "done").put("id", r.optString("id")).put("key", r.optString("key"))); }
      memoire(c).edit().putString("reports", reports.toString()).apply(); passer(c);
    } catch (JSONException | NullPointerException e) { Log.e("TimeNote", "bouton", e); }
  }

  /** Ce qui s'est passé hors de l'écran, gardé jusqu'à ce que l'agenda le lise. */
  static synchronized void evenement(Context c, JSONObject e) { memoire(c).edit().putString("evenements", liste(c, "evenements").put(e).toString()).apply(); Ecran.signaler(); }
  static synchronized String evenements(Context c) { String t = liste(c, "evenements").toString(); memoire(c).edit().remove("evenements").apply(); return t; }
}
