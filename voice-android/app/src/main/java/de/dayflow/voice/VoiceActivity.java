package de.dayflow.voice;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.widget.Toast;
import java.util.ArrayList;

public class VoiceActivity extends Activity {
 private static final int SPEECH = 101;
 private static final String ASSISTANT = "https://nestobln.github.io/dayflow/?voice=1";
 private boolean launched;

 @Override public void onCreate(Bundle state) {
  super.onCreate(state);
  launched = state != null && state.getBoolean("launched");
  if (launched) return;
  launched = true;
  Intent speech = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
  speech.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
  speech.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "de-DE");
  speech.putExtra(RecognizerIntent.EXTRA_PROMPT, "DAYFLOW – Was möchtest du erledigen?");
  speech.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
  try { startActivityForResult(speech, SPEECH); }
  catch (ActivityNotFoundException | SecurityException e) {
   Toast.makeText(this, "Android-Spracherkennung nicht verfügbar.", Toast.LENGTH_SHORT).show();
   openAssistant("");
  }
 }

 @Override protected void onSaveInstanceState(Bundle out) {
  out.putBoolean("launched", launched);
  super.onSaveInstanceState(out);
 }

 @Override protected void onActivityResult(int requestCode, int resultCode, Intent data) {
  super.onActivityResult(requestCode, resultCode, data);
  if (requestCode != SPEECH) return;
  if (resultCode != RESULT_OK || data == null) { finish(); return; }
  ArrayList<String> results = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
  String text = results == null || results.isEmpty() || results.get(0) == null ? "" : results.get(0).trim();
  if (text.length() > 3000) text = text.substring(0, 3000);
  openAssistant(text);
 }

 private void openAssistant(String text) {
  try {
   Uri url = Uri.parse(ASSISTANT + (text.isEmpty() ? "" : "#dfvoice=" + Uri.encode(text)));
   Intent browser = new Intent(Intent.ACTION_VIEW, url);
   browser.addCategory(Intent.CATEGORY_BROWSABLE);
   startActivity(browser);
  } catch (ActivityNotFoundException e) {
   Toast.makeText(this,"Bitte einen Browser installieren.",Toast.LENGTH_LONG).show();
  } finally { finish(); }
 }
}
