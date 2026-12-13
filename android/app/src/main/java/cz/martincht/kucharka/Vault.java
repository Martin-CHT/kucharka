package cz.martincht.kucharka;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

/** Single active session. Only encrypted session data goes to disk. */
final class Vault {
    private static final String ALIAS = "cz.martincht.kucharka.session.v1";
    private final SharedPreferences preferences;

    Vault(Context context) {
        preferences = context.getSharedPreferences("private", Context.MODE_PRIVATE);
    }

    private SecretKey key() throws Exception {
        KeyStore keys = KeyStore.getInstance("AndroidKeyStore");
        keys.load(null);
        SecretKey existing = (SecretKey) keys.getKey(ALIAS, null);
        if (existing != null) return existing;
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(ALIAS,
                KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
                .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
                .setKeySize(256).build());
        return generator.generateKey();
    }

    void clear() throws IOException {
        if (!preferences.edit().clear().commit()) throw new IOException();
    }

    void save(String value) throws Exception {
        if (value.length() > 8192) throw new IllegalArgumentException();
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key());
        byte[] iv = cipher.getIV();
        if (iv.length != 12) throw new IOException();
        byte[] bytes = cipher.doFinal(value.getBytes(StandardCharsets.UTF_8));
        byte[] result = Arrays.copyOf(iv, iv.length + bytes.length);
        System.arraycopy(bytes, 0, result, iv.length, bytes.length);
        if (!preferences.edit().putString("session", Base64.encodeToString(result, Base64.NO_WRAP)).commit())
            throw new IOException();
    }

    String read() throws Exception {
        String stored = preferences.getString("session", null);
        if (stored == null) return "";
        byte[] bytes = Base64.decode(stored, Base64.NO_WRAP);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(), new GCMParameterSpec(128, bytes, 0, 12));
        return new String(cipher.doFinal(bytes, 12, bytes.length - 12), StandardCharsets.UTF_8);
    }
}
