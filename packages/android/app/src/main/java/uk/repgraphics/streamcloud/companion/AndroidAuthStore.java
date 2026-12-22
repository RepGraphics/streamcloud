package uk.repgraphics.streamcloud.companion;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;

import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.KeyStore;
import java.util.Arrays;

import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

final class AndroidAuthStore {
    static final int MAX_TOKEN_LENGTH = 16_384;
    private static final String KEY_ALIAS = "streamcloud.android.refresh-token.v1";
    private static final String PREFERENCES = "streamcloud-auth";
    private static final String TOKEN_KEY = "encrypted-refresh-token";
    private static final byte[] ASSOCIATED_DATA = "streamcloud-android-refresh-v1".getBytes(StandardCharsets.UTF_8);
    private final SharedPreferences preferences;

    AndroidAuthStore(Context context) {
        preferences = context.getApplicationContext().getSharedPreferences(PREFERENCES, Context.MODE_PRIVATE);
    }

    synchronized String read() throws GeneralSecurityException, IOException {
        String encoded = preferences.getString(TOKEN_KEY, null);
        if (encoded == null) return null;
        byte[] stored = Base64.decode(encoded, Base64.NO_WRAP);
        if (stored.length < 28 || stored.length > MAX_TOKEN_LENGTH + 28) {
            throw new GeneralSecurityException("Invalid saved credentials.");
        }
        byte[] iv = Arrays.copyOfRange(stored, 0, 12);
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.DECRYPT_MODE, key(false), new GCMParameterSpec(128, iv));
        cipher.updateAAD(ASSOCIATED_DATA);
        byte[] plaintext = cipher.doFinal(stored, 12, stored.length - 12);
        String token = new String(plaintext, StandardCharsets.UTF_8);
        if (token.isEmpty() || token.length() > MAX_TOKEN_LENGTH) {
            throw new GeneralSecurityException("Invalid saved credentials.");
        }
        return token;
    }

    synchronized void save(String token) throws GeneralSecurityException, IOException {
        if (token == null || token.isEmpty() || token.length() > MAX_TOKEN_LENGTH) {
            throw new GeneralSecurityException("Invalid credentials.");
        }
        Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
        cipher.init(Cipher.ENCRYPT_MODE, key(true));
        cipher.updateAAD(ASSOCIATED_DATA);
        byte[] ciphertext = cipher.doFinal(token.getBytes(StandardCharsets.UTF_8));
        byte[] stored = new byte[cipher.getIV().length + ciphertext.length];
        System.arraycopy(cipher.getIV(), 0, stored, 0, cipher.getIV().length);
        System.arraycopy(ciphertext, 0, stored, cipher.getIV().length, ciphertext.length);
        if (!preferences.edit().putString(TOKEN_KEY, Base64.encodeToString(stored, Base64.NO_WRAP)).commit()) {
            throw new IOException("Unable to save credentials.");
        }
    }

    synchronized void clear() throws GeneralSecurityException, IOException {
        if (!preferences.edit().remove(TOKEN_KEY).commit()) throw new IOException("Unable to clear credentials.");
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) store.deleteEntry(KEY_ALIAS);
    }

    private static SecretKey key(boolean create) throws GeneralSecurityException, IOException {
        KeyStore store = KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if (store.containsAlias(KEY_ALIAS)) {
            java.security.Key existing = store.getKey(KEY_ALIAS, null);
            if (existing instanceof SecretKey) return (SecretKey) existing;
            throw new GeneralSecurityException("Saved credential key is unavailable.");
        }
        if (!create) throw new GeneralSecurityException("Saved credential key is unavailable.");
        KeyGenerator generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore");
        generator.init(new KeyGenParameterSpec.Builder(KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT)
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setRandomizedEncryptionRequired(true)
            .build());
        return generator.generateKey();
    }
}
