package io.github.nadianven.timenote;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.app.NotificationManager;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ApplicationInfo;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.res.Configuration;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.Settings;
import android.util.Base64;
import android.util.Log;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.FileInputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.util.Collections;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import org.json.JSONException;
import org.json.JSONObject;

/** L'unique écran : il affiche l'agenda, rangé dans l'application (dossier www), et lui rend les services du téléphone par « Pont ». */
public final class Ecran extends Activity {
  private static final String HOTE = "appassets.androidplatform.net", AJOUTER = "io.github.nadianven.timenote.AJOUTER"; // adresse réservée par Google à cet usage : elle ne mène nulle part
  private static final int IMPORTER = 1, ENREGISTRER = 2, PREVENIR = 3, CONFIRMER = 4;
  private static Ecran visible;
  private FrameLayout cadre;
  private WebView web;
  private ValueCallback<Uri[]> importation;
  private byte[] aEnregistrer;

  static boolean ouvert() { return visible != null; }
  /** Android veut un appui avant d'installer la mise à jour : sa question s'affiche par-dessus TimeNote, s'il est à l'écran. */
  static boolean confirmer(Intent question) { Ecran e = visible; if (e != null) e.runOnUiThread(() -> e.lancer(question, CONFIRMER)); return e != null; }
  static void signaler() { Ecran e = visible; if (e != null) e.runOnUiThread(() -> { if (e.web != null) e.web.evaluateJavascript("window.pont && pont()", null); }); }

  @Override protected void onCreate(Bundle b) {
    super.onCreate(b);
    cadre = new FrameLayout(this);
    if (Build.VERSION.SDK_INT >= 30) getWindow().setDecorFitsSystemWindows(false);
    getWindow().setStatusBarColor(Color.TRANSPARENT); getWindow().setNavigationBarColor(Color.TRANSPARENT);
    cadre.setOnApplyWindowInsetsListener((v, i) -> { // l'agenda s'arrête aux barres du téléphone, à l'encoche et au clavier
      if (Build.VERSION.SDK_INT >= 30) { Insets m = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime()); v.setPadding(m.left, m.top, m.right, m.bottom); return WindowInsets.CONSUMED; }
      v.setPadding(i.getSystemWindowInsetLeft(), i.getSystemWindowInsetTop(), i.getSystemWindowInsetRight(), i.getSystemWindowInsetBottom()); return i.consumeSystemWindowInsets();
    });
    setContentView(cadre); if (Build.VERSION.SDK_INT >= 29) getWindow().setNavigationBarContrastEnforced(false); // après setContentView, qui remet le voile gris
    peindre(getPreferences(MODE_PRIVATE).getInt("fond", getColor(R.color.fond)), getPreferences(MODE_PRIVATE).getBoolean("sombre", nuit()));
    ouvrirAgenda(); if (b == null) traiter(getIntent());
  }

  private void ouvrirAgenda() {
    WebView.setWebContentsDebuggingEnabled((getApplicationInfo().flags & ApplicationInfo.FLAG_DEBUGGABLE) != 0);
    web = new WebView(this); web.setBackgroundColor(Color.TRANSPARENT); web.setOverScrollMode(View.OVER_SCROLL_NEVER);
    WebSettings s = web.getSettings(); s.setJavaScriptEnabled(true); s.setAllowFileAccess(false); s.setAllowContentAccess(false); s.setGeolocationEnabled(false); s.setBlockNetworkLoads(true); s.setMediaPlaybackRequiresUserGesture(false); s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
    web.setWebViewClient(new WebViewClient() {
      @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) { return fichier(r.getUrl()); }
      @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) { return !HOTE.equals(r.getUrl().getHost()); }
      @Override public boolean onRenderProcessGone(WebView v, RenderProcessGoneDetail d) { cadre.removeView(v); v.destroy(); if (v == web) ouvrirAgenda(); return true; } // tout est déjà enregistré : on rouvre la page
    });
    web.setWebChromeClient(new WebChromeClient() {
      @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> suite, FileChooserParams p) {
        if (importation != null) importation.onReceiveValue(null);
        importation = suite;
        Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"); String[] genres = p.getAcceptTypes();
        if (genres != null && genres.length > 0 && !genres[0].isEmpty()) i.putExtra(Intent.EXTRA_MIME_TYPES, String.join(",", genres).split(",")); // images et vidéos pour l'arrière-plan
        if (!lancer(i, IMPORTER)) { importation = null; return false; }
        return true;
      }
    });
    web.addJavascriptInterface(new Pont(), "Pont");
    cadre.addView(web, new FrameLayout.LayoutParams(-1, -1)); if (moteurAJour()) web.loadUrl("https://" + HOTE + "/index.html");
  }

  /** L'agenda s'affiche avec « Android System WebView », que le Play Store met à jour tout seul. Trop ancien, il montrerait une page illisible : on le dit. */
  private boolean moteurAJour() {
    PackageInfo p = WebView.getCurrentWebViewPackage(); int n = 0;
    try { n = Integer.parseInt(p.versionName.split("\\.")[0]); } catch (NullPointerException | NumberFormatException e) { Log.w("TimeNote", "moteur web inconnu"); }
    if (n >= 123) return true; // light-dark() dans src/style.css
    Uri u = Uri.parse("market://details?id=" + (p == null ? "com.google.android.webview" : p.packageName));
    new AlertDialog.Builder(this).setTitle("Mise à jour nécessaire").setMessage("TimeNote a besoin d'une version plus récente de « Android System WebView », un composant gratuit de Google. Mettez-le à jour, puis rouvrez TimeNote.")
      .setCancelable(false).setNegativeButton("Fermer", (d, x) -> finish()).setPositiveButton("Mettre à jour", (d, x) -> { lancer(new Intent(Intent.ACTION_VIEW, u), PREVENIR); finish(); }).show();
    return false;
  }

  /** Seuls les fichiers de l'application sont servis ; toute autre adresse reçoit un refus. */
  private WebResourceResponse fichier(Uri u) {
    String p = u.getPath();
    try {
      if ("https".equals(u.getScheme()) && HOTE.equals(u.getHost()) && "/fond".equals(p) && Fichiers.fond(this).exists())
        return new WebResourceResponse("application/octet-stream", null, 200, "OK", Collections.singletonMap("Cache-Control", "no-store"), new FileInputStream(Fichiers.fond(this)));
      if ("https".equals(u.getScheme()) && HOTE.equals(u.getHost()) && p != null && p.matches("(/[A-Za-z0-9_-]+)*/[A-Za-z0-9_.-]+") && !p.contains(".."))
        return new WebResourceResponse(type(p), "utf-8", 200, "OK", Collections.singletonMap("X-Content-Type-Options", "nosniff"), getAssets().open("www" + p));
    } catch (IOException e) { Log.w("TimeNote", "absent : " + p); }
    return new WebResourceResponse("text/plain", "utf-8", 404, "Absent", Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
  }
  private static String type(String p) { return p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "text/javascript" : p.endsWith(".css") ? "text/css" : p.endsWith(".woff2") ? "font/woff2" : p.endsWith(".svg") ? "image/svg+xml" : p.endsWith(".png") ? "image/png" : "application/octet-stream"; }

  private void traiter(Intent i) {
    if (i == null || (i.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
    try {
      if (AJOUTER.equals(i.getAction())) Rappels.evenement(this, new JSONObject().put("type", "add"));
      else if (Rappels.OUVRIR.equals(i.getAction())) Rappels.evenement(this, new JSONObject().put("type", "open").put("id", i.getStringExtra("id")).put("key", i.getStringExtra("key")));
    } catch (JSONException e) { Log.e("TimeNote", "ouverture", e); }
  }
  private boolean nuit() { return (getResources().getConfiguration().uiMode & Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES; }
  @Override public void onConfigurationChanged(Configuration c) { super.onConfigurationChanged(c); web.evaluateJavascript("window.theme && theme()", null); }
  @Override protected void onNewIntent(Intent i) { super.onNewIntent(i); setIntent(i); traiter(i); }
  @Override protected void onResume() { super.onResume(); visible = this; web.onResume(); Rappels.passer(this); MiseAJour.ouvrir(getApplicationContext()); signaler(); }
  @Override protected void onPause() { visible = null; web.onPause(); super.onPause(); }
  @Override protected void onDestroy() { cadre.removeView(web); web.destroy(); super.onDestroy(); }
  @Override public void onBackPressed() { web.evaluateJavascript("!!(window.retour && retour())", r -> { if (!"true".equals(r)) moveTaskToBack(true); }); }

  private boolean lancer(Intent i, int code) {
    try { startActivityForResult(i, code); return true; }
    catch (ActivityNotFoundException e) { dire("Aucune application du téléphone ne sait faire ça."); return false; }
  }
  private void dire(String t) { runOnUiThread(() -> Toast.makeText(this, t, Toast.LENGTH_LONG).show()); }
  private void fichierFini(boolean ok) { try { Rappels.evenement(this, new JSONObject().put("type", "file").put("ok", ok)); } catch (JSONException e) { Log.e("TimeNote", "fichier", e); } }

  @Override protected void onActivityResult(int code, int resultat, Intent d) {
    Uri u = resultat == RESULT_OK && d != null ? d.getData() : null;
    if (code == IMPORTER && importation != null) { importation.onReceiveValue(u == null ? null : new Uri[] { u }); importation = null; }
    if (code == ENREGISTRER) {
      byte[] b = aEnregistrer; aEnregistrer = null;
      if (u == null || b == null) { fichierFini(false); return; }
      new Thread(() -> {
        boolean ok = false;
        try (OutputStream o = getContentResolver().openOutputStream(u, "wt")) { o.write(b); o.flush(); ok = true; }
        catch (IOException | RuntimeException e) { Log.e("TimeNote", "enregistrement", e); dire("Le fichier n'a pas pu être enregistré."); }
        fichierFini(ok);
      }).start();
    }
  }

  private void peindre(int couleur, boolean sombre) {
    cadre.setBackgroundColor(couleur);
    if (Build.VERSION.SDK_INT >= 30) { int m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS; getWindow().getInsetsController().setSystemBarsAppearance(sombre ? 0 : m, m); }
    else getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_LAYOUT_STABLE | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION | (sombre ? 0 : View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR));
  }
  private boolean permis() { return Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED; }

  /** Ce que la page a le droit de demander au téléphone (src/telephone.js). Appelé hors du fil de l'écran. */
  private final class Pont {
    private final Context c = getApplicationContext();

    @JavascriptInterface public String lire() { return Fichiers.lire(c); }
    @JavascriptInterface public boolean ecrire(String texte, String jour) { return Fichiers.ecrire(c, texte, jour); }
    @JavascriptInterface public boolean aFond() { return Fichiers.fond(c).exists(); }
    @JavascriptInterface public boolean fond(String b64, boolean debut, boolean fin) { return Fichiers.fond(c, Base64.decode(b64, Base64.DEFAULT), debut, fin); }
    @JavascriptInterface public String evenements() { return Rappels.evenements(c); }
    @JavascriptInterface public void planifier(String json) throws JSONException {
      if (!Rappels.planifier(c, json) || permis() || getPreferences(MODE_PRIVATE).getBoolean("demande", false)) return;
      getPreferences(MODE_PRIVATE).edit().putBoolean("demande", true).apply(); // une seule fois, au premier rappel
      runOnUiThread(() -> requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, PREVENIR));
    }
    @JavascriptInterface public boolean nuit() { return Ecran.this.nuit(); }
    @JavascriptInterface public boolean bloque() { return !c.getSystemService(NotificationManager.class).areNotificationsEnabled(); }
    @JavascriptInterface public void autoriser() { runOnUiThread(() -> lancer(new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()), PREVENIR)); }
    @JavascriptInterface public String maj() { return MiseAJour.etat(c); }
    @JavascriptInterface public void majAuto(boolean oui) { MiseAJour.regler(c, oui); }
    @JavascriptInterface public void majChercher() { new Thread(() -> { MiseAJour.chercher(c, true); MiseAJour.programmer(c); }).start(); }
    @JavascriptInterface public void majInstaller() { // sans l'autorisation d'Android, on ouvre d'abord son réglage ; l'installation reprend au retour
      if (MiseAJour.permis(c)) { new Thread(() -> MiseAJour.installer(c)).start(); return; }
      MiseAJour.demander(c); runOnUiThread(() -> lancer(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())), PREVENIR));
    }
    @JavascriptInterface public void enregistrer(String nom, String mime, String base64) {
      byte[] b = Base64.decode(base64, Base64.DEFAULT);
      runOnUiThread(() -> { aEnregistrer = b; if (!lancer(new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, nom), ENREGISTRER)) { aEnregistrer = null; fichierFini(false); } });
    }
    @JavascriptInterface public void partager(String nom, String base64) throws IOException {
      Uri u = Images.preparer(c, nom, Base64.decode(base64, Base64.DEFAULT));
      Intent i = new Intent(Intent.ACTION_SEND).setType("image/png").putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION); i.setClipData(ClipData.newRawUri(null, u));
      runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
    }
    @JavascriptInterface public void partagerTexte(String t) { runOnUiThread(() -> startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t), null))); }
    @JavascriptInterface public void copier(String t) { runOnUiThread(() -> getSystemService(ClipboardManager.class).setPrimaryClip(ClipData.newPlainText("TimeNote", t))); }
    @JavascriptInterface public void couleur(String css, boolean sombre) { // « #rrggbb » ou « rgb(r, g, b) »
      Matcher m = Pattern.compile("^rgba?\\((\\d+), (\\d+), (\\d+)").matcher(css); int x;
      try { x = m.find() ? Color.rgb(Integer.parseInt(m.group(1)), Integer.parseInt(m.group(2)), Integer.parseInt(m.group(3))) : Color.parseColor(css); } catch (IllegalArgumentException e) { return; }
      getPreferences(MODE_PRIVATE).edit().putInt("fond", x).putBoolean("sombre", sombre).apply(); runOnUiThread(() -> peindre(x, sombre));
    }
  }
}
