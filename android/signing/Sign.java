// Local signing with the Android Open Source Project's apksig (Apache License 2.0).
// java -cp apksig.jar Sign.java app-release-unsigned.apk kucharka.p12 Kucharka.apk
import com.android.apksig.ApkSigner;
import com.android.apksig.ApkVerifier;
import java.io.File;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.KeyStore;
import java.security.PrivateKey;
import java.security.cert.X509Certificate;
import java.util.List;

public class Sign {
    public static void main(String[] args) throws Exception {
        if (args.length != 3) throw new IllegalArgumentException("Expected unsigned.apk keystore.p12 output.apk");
        char[] password = System.getenv("KUCHARKA_PASS") == null
                ? System.console().readPassword("Heslo k podpisu: ") : System.getenv("KUCHARKA_PASS").toCharArray();
        KeyStore keys = KeyStore.getInstance("PKCS12");
        try (var input = Files.newInputStream(Path.of(args[1]))) { keys.load(input, password); }
        var certificate = (X509Certificate) keys.getCertificate("kucharka");
        var key = (PrivateKey) keys.getKey("kucharka", password);
        var config = new ApkSigner.SignerConfig.Builder("kucharka", key, List.of(certificate)).build();
        var output = new File(args[2]);
        new ApkSigner.Builder(List.of(config)).setInputApk(new File(args[0])).setOutputApk(output)
            .setV1SigningEnabled(false).setV2SigningEnabled(true).setV3SigningEnabled(true)
            .setV4SigningEnabled(false).build().sign();
        var result = new ApkVerifier.Builder(output).build().verify();
        if (!result.isVerified() || !result.isVerifiedUsingV2Scheme() || !result.isVerifiedUsingV3Scheme()
                || !result.getSignerCertificates().contains(certificate))
            throw new IllegalStateException("Verification failed: " + result.getErrors());
        System.out.println("Podpis APK v2 a v3 byl ověřen.");
    }
}
