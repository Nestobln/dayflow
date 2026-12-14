package de.dayflow.voice;
import android.app.Activity;
import android.os.Bundle;
import android.widget.TextView;
public class HealthPrivacyActivity extends Activity {
 @Override public void onCreate(Bundle state){super.onCreate(state);TextView t=new TextView(this);t.setPadding(32,48,32,32);t.setText("DAYFLOW Schritte\n\nDAYFLOW liest ausschließlich Schrittzahlen aus Health Connect, wenn du die Berechtigung erteilst. Standardmäßig bleiben die Daten lokal. Bei freiwillig aktivierter Hintergrundsynchronisierung werden bis zu sieben Tageswerte über HTTPS an dein DAYFLOW-Konto in Supabase übertragen. Beim ausdrücklich gewählten Export an DAYFLOW werden die letzten sieben Tageswerte an die lokale Webapp übergeben, nicht an einen Server oder Gemini. Du kannst die Berechtigung jederzeit in Health Connect widerrufen und lokale sowie Cloud-Werte in DAYFLOW löschen. Gerätezugang kann in DAYFLOW widerrufen werden.");setContentView(t);}
}