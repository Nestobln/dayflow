package de.dayflow.voice;
import android.app.Activity;
import android.os.Bundle;
import android.os.Build;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.health.connect.HealthConnectManager;
import android.health.connect.AggregateRecordsRequest;
import android.health.connect.TimeInstantRangeFilter;
import android.health.connect.datatypes.StepsRecord;
import android.widget.*;
import android.net.Uri;
import java.time.*;
import org.json.*;
public class StepsActivity extends Activity {
 private static final String PERMISSION="android.permission.health.READ_STEPS";
 private TextView status; private Button export; private JSONArray values;
 private long generation=0;
 @Override public void onCreate(Bundle b){super.onCreate(b);LinearLayout l=new LinearLayout(this);l.setOrientation(1);l.setPadding(32,48,32,32);status=new TextView(this);status.setTextSize(20);l.addView(status);Button read=new Button(this);read.setText("Schritte aktualisieren");l.addView(read);read.setOnClickListener(v->load());export=new Button(this);export.setText("An DAYFLOW übergeben");export.setEnabled(false);l.addView(export);export.setOnClickListener(v->send());setContentView(l);load();}
 private void load(){generation++;values=null;export.setEnabled(false);if(Build.VERSION.SDK_INT<34){status.setText("Health Connect benötigt für diese Version Android 14 oder neuer.");return;}if(checkSelfPermission(PERMISSION)!=PackageManager.PERMISSION_GRANTED){status.setText("Bitte Lesezugriff auf Schritte erlauben.");requestPermissions(new String[]{PERMISSION},42);return;}HealthConnectManager m=getSystemService(HealthConnectManager.class);if(m==null){status.setText("Health Connect nicht verfügbar.");return;}status.setText("Schritte werden gelesen …");readDay(m,LocalDate.now().minusDays(6),LocalDate.now(),ZoneId.systemDefault(),new JSONArray(),generation);}
 @Override public void onRequestPermissionsResult(int r,String[] p,int[] g){super.onRequestPermissionsResult(r,p,g);if(r==42){if(g.length>0&&g[0]==PackageManager.PERMISSION_GRANTED)load();else status.setText("Schrittzugriff nicht erteilt. Du kannst ihn in Health Connect ändern.");}}
 private void readDay(HealthConnectManager m,LocalDate day,LocalDate today,ZoneId zone,JSONArray result,long token){if(token!=generation||isFinishing())return;try{Instant start=day.atStartOfDay(zone).toInstant(),end=day.equals(today)?Instant.now():day.plusDays(1).atStartOfDay(zone).toInstant();if(!end.isAfter(start)){status.setText("Noch keine Tagesdaten verfügbar.");return;}AggregateRecordsRequest<Long> req=new AggregateRecordsRequest.Builder<Long>(new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(end).build()).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();m.aggregate(req,getMainExecutor(),new android.os.OutcomeReceiver<android.health.connect.AggregateRecordsResponse<Long>,android.health.connect.HealthConnectException>(){public void onResult(android.health.connect.AggregateRecordsResponse<Long> response){if(token!=generation||isFinishing())return;try{Long count=response.get(StepsRecord.STEPS_COUNT_TOTAL);JSONObject item=new JSONObject();item.put("date",day.toString());item.put("steps",count==null?JSONObject.NULL:count);result.put(item);if(day.equals(today)){values=result;status.setText(count==null?"Heute keine Schrittdaten verfügbar.":String.format(java.util.Locale.GERMANY,"Heute: %,d Schritte",count));export.setEnabled(true);}else readDay(m,day.plusDays(1),today,zone,result,token);}catch(Exception e){status.setText("Schrittdaten konnten nicht verarbeitet werden.");}}public void onError(android.health.connect.HealthConnectException e){if(token==generation)status.setText("Schritte nicht verfügbar. Health Connect und Samsung Health prüfen.");}});}catch(Exception e){status.setText("Health Connect konnte nicht gelesen werden.");}}
 private void send(){if(values==null||checkSelfPermission(PERMISSION)!=PackageManager.PERMISSION_GRANTED)return;try{Intent i=new Intent(Intent.ACTION_VIEW,Uri.parse("https://nestobln.github.io/dayflow/#dfsteps="+Uri.encode(values.toString())));startActivity(i);}catch(Exception e){status.setText("DAYFLOW konnte nicht geöffnet werden.");}}
}