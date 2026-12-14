package de.dayflow.voice;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.widget.Toast;
public class VoiceActivity extends Activity {
 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  try {
   Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse("https://nestobln.github.io/dayflow/?voice=1"));
   intent.addCategory(Intent.CATEGORY_BROWSABLE);
   startActivity(intent);
  } catch (android.content.ActivityNotFoundException e) {
   Toast.makeText(this,"Bitte einen Browser installieren.",Toast.LENGTH_LONG).show();
  } finally { finish(); }
 }
}
