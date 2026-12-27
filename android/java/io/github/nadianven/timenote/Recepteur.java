package io.github.nadianven.timenote;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Réveillé par l'alarme, les boutons d'un rappel, le démarrage du téléphone, un changement d'heure ou une mise à jour. */
public final class Recepteur extends BroadcastReceiver {
  @Override public void onReceive(Context c, Intent i) {
    String a = i.getAction();
    if (MiseAJour.INSTALLATION.equals(a)) { MiseAJour.resultat(c, i); return; }
    if (Rappels.REPORTER.equals(a) || Rappels.FAIT.equals(a)) Rappels.bouton(c, i); else Rappels.passer(c);
    if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(a)) MiseAJour.faite(c);
  }
}
