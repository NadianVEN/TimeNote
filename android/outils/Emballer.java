import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.*;
import java.nio.file.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.zip.*;

/** Ajoute le programme (classes.dex) au paquet, l'aligne, le signe puis vérifie la signature. Arguments : paquet, dex, clé, fichier du mot de passe, sortie. */
class Emballer {
  public static void main(String[] a) throws Exception {
    File brut = new File(a[4] + ".brut");
    try (ZipFile z = new ZipFile(a[0]); ZipOutputStream o = new ZipOutputStream(new FileOutputStream(brut))) {
      for (ZipEntry e : Collections.list(z.entries())) mettre(o, e.getName().replace('\\', '/'), z.getInputStream(e).readAllBytes(), e.getMethod() == ZipEntry.STORED);
      mettre(o, "classes.dex", Files.readAllBytes(Path.of(a[1])), false);
    }
    try (ZipFile z = new ZipFile(brut)) { if (z.getEntry("assets/www/index.html") == null) throw new IllegalStateException("page absente du paquet"); } // aapt2 met des « \\ » sous Windows
    char[] mot = Files.readString(Path.of(a[3])).trim().toCharArray();
    KeyStore k = KeyStore.getInstance("PKCS12"); try (InputStream i = new FileInputStream(a[2])) { k.load(i, mot); }
    String nom = k.aliases().nextElement();
    ApkSigner.SignerConfig s = new ApkSigner.SignerConfig.Builder("TIMENOTE", (PrivateKey) k.getKey(nom, mot), List.of((X509Certificate) k.getCertificate(nom))).build();
    File sortie = new File(a[4]);
    new ApkSigner.Builder(List.of(s)).setInputApk(brut).setOutputApk(sortie).setMinSdkVersion(26).setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true).build().sign();
    Files.delete(brut.toPath());
    ApkVerifier.Result r = new ApkVerifier.Builder(sortie).setMinCheckedPlatformVersion(26).build().verify();
    if (!r.isVerified()) throw new IllegalStateException("signature refusée : " + r.getErrors());
    byte[] h = MessageDigest.getInstance("SHA-256").digest(r.getSignerCertificates().get(0).getEncoded());
    System.out.println("signature vérifiée, clé " + HexFormat.of().formatHex(h).substring(0, 16));
  }
  static void mettre(ZipOutputStream o, String nom, byte[] b, boolean tel) throws IOException {
    ZipEntry e = new ZipEntry(nom); e.setTime(315532800000L + 86400000L);
    if (tel) { CRC32 c = new CRC32(); c.update(b); e.setMethod(ZipEntry.STORED); e.setSize(b.length); e.setCrc(c.getValue()); }
    o.putNextEntry(e); o.write(b); o.closeEntry();
  }
}
