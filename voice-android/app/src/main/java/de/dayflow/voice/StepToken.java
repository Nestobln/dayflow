package de.dayflow.voice;
import android.content.Context;
import android.security.keystore.*;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.security.KeyStore;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
final class StepToken {
 private static javax.crypto.SecretKey key() throws Exception {KeyStore ks=KeyStore.getInstance("AndroidKeyStore");ks.load(null);if(!ks.containsAlias("dayflow.steps.v28")){KeyGenerator g=KeyGenerator.getInstance("AES","AndroidKeyStore");g.init(new KeyGenParameterSpec.Builder("dayflow.steps.v28",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT).setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());g.generateKey();}return (javax.crypto.SecretKey)ks.getKey("dayflow.steps.v28",null);}
 static void put(Context c,String token)throws Exception{if(!token.matches("[a-f0-9]{64}"))throw new IllegalArgumentException();Cipher x=Cipher.getInstance("AES/GCM/NoPadding");x.init(Cipher.ENCRYPT_MODE,key());String v=Base64.encodeToString(x.getIV(),Base64.NO_WRAP)+":"+Base64.encodeToString(x.doFinal(token.getBytes(StandardCharsets.UTF_8)),Base64.NO_WRAP);c.getSharedPreferences("stepSync",0).edit().putString("token",v).apply();}
 static String get(Context c)throws Exception{String v=c.getSharedPreferences("stepSync",0).getString("token",null);if(v==null)return null;String[] s=v.split(":");Cipher x=Cipher.getInstance("AES/GCM/NoPadding");x.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(s[0],Base64.NO_WRAP)));return new String(x.doFinal(Base64.decode(s[1],Base64.NO_WRAP)),StandardCharsets.UTF_8);}
}