package de.dayflow.voice;
import android.app.job.*;
import android.content.*;
import android.content.pm.PackageManager;
import android.health.connect.*;
import android.health.connect.datatypes.StepsRecord;
import android.os.*;
import java.time.*;
import java.net.*;
import java.nio.charset.StandardCharsets;
import org.json.*;
public class StepSyncJob extends JobService {
 static final String BG="android.permission.health.READ_HEALTH_DATA_IN_BACKGROUND";
 static final String READ="android.permission.health.READ_STEPS";
 static final int ID=2801;
 private volatile boolean stopped;
 public static void schedule(Context c){JobScheduler j=c.getSystemService(JobScheduler.class);j.schedule(new JobInfo.Builder(ID,new ComponentName(c,StepSyncJob.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPeriodic(30*60*1000L).setPersisted(true).build());}
 public static void cancel(Context c){c.getSystemService(JobScheduler.class).cancel(ID);}
 private boolean allowed(){return !stopped&&getSharedPreferences("stepSync",0).getBoolean("enabled",false)&&checkSelfPermission(BG)==PackageManager.PERMISSION_GRANTED&&checkSelfPermission(READ)==PackageManager.PERMISSION_GRANTED;}
 @Override public boolean onStartJob(JobParameters p){stopped=false;if(!allowed())return false;new Thread(()->{try{String token=StepToken.get(this);if(token==null){finish(p,"Gerät nicht verbunden",false);return;}HealthConnectManager h=getSystemService(HealthConnectManager.class);if(h==null){finish(p,"Health Connect fehlt",false);return;}ZoneId z=ZoneId.of("Europe/Berlin");LocalDate today=LocalDate.now(z);JSONArray rows=new JSONArray();for(int i=6;i>=0;i--){if(!allowed())return;LocalDate d=today.minusDays(i);Instant start=d.atStartOfDay(z).toInstant(),end=i==0?Instant.now():d.plusDays(1).atStartOfDay(z).toInstant();if(!end.isAfter(start))continue;java.util.concurrent.CompletableFuture<Long> f=new java.util.concurrent.CompletableFuture<>();AggregateRecordsRequest<Long> req=new AggregateRecordsRequest.Builder<Long>(new TimeInstantRangeFilter.Builder().setStartTime(start).setEndTime(end).build()).addAggregationType(StepsRecord.STEPS_COUNT_TOTAL).build();h.aggregate(req,getMainExecutor(),new OutcomeReceiver<AggregateRecordsResponse<Long>,HealthConnectException>(){public void onResult(AggregateRecordsResponse<Long> r){f.complete(r.get(StepsRecord.STEPS_COUNT_TOTAL));}public void onError(HealthConnectException e){f.completeExceptionally(e);}});Long count=f.get(15,java.util.concurrent.TimeUnit.SECONDS);if(count!=null&&count>=0&&count<=250000)rows.put(new JSONObject().put("date",d.toString()).put("steps",count));}if(!allowed())return;if(rows.length()==0){finish(p,"Keine Schrittwerte verfügbar",false);return;}HttpURLConnection c=(HttpURLConnection)new URL("https://bcbvbfqraqocnmdzyixc.supabase.co/functions/v1/dayflow-steps").openConnection();try{c.setInstanceFollowRedirects(false);c.setConnectTimeout(15000);c.setReadTimeout(15000);c.setRequestMethod("POST");c.setDoOutput(true);c.setRequestProperty("Authorization","Bearer "+token);c.setRequestProperty("Content-Type","application/json");byte[] body=new JSONObject().put("action","sync").put("rows",rows).toString().getBytes(StandardCharsets.UTF_8);if(!allowed())return;try(java.io.OutputStream out=c.getOutputStream()){out.write(body);}int code=c.getResponseCode();if(code==401){finish(p,"Gerätezugang abgelaufen oder widerrufen",false);}else if(code>=200&&code<300){getSharedPreferences("stepSync",0).edit().putLong("last",System.currentTimeMillis()).apply();finish(p,"Synchronisiert",false);}else finish(p,"Synchronisierung fehlgeschlagen",true);}finally{c.disconnect();}}catch(Exception e){finish(p,"Synchronisierung derzeit nicht möglich",true);}}).start();return true;}
 private void finish(JobParameters p,String status,boolean retry){if(stopped)return;getSharedPreferences("stepSync",0).edit().putString("status",status).apply();jobFinished(p,retry);}
 @Override public boolean onStopJob(JobParameters p){stopped=true;return true;}
}