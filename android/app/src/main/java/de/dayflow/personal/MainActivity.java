package de.dayflow.personal;
import android.app.Activity;
import android.os.Bundle;
import android.content.Intent;
import android.net.Uri;
import android.webkit.*;
import android.view.View;
import android.widget.Toast;
import android.graphics.Color;
public class MainActivity extends Activity {
 private WebView web;
 private boolean assistant;
 private static final String HOME="https://nestobln.github.io/dayflow/";
 private boolean trusted(Uri u){return "https".equals(u.getScheme())&&"nestobln.github.io".equals(u.getHost())&&u.getPath()!=null&&u.getPath().startsWith("/dayflow/");}
 private void handle(Intent i){Uri u=i.getData();assistant=u!=null&&"dayflow".equals(u.getScheme())&&"assistant".equals(u.getHost());}
 private void openAssistant(){if(assistant&&trusted(Uri.parse(web.getUrl()==null?"":web.getUrl()))){assistant=false;web.evaluateJavascript("(function(){var b=document.getElementById('assistantOpen');if(b)b.click()})()",null);}}
 @Override public void onCreate(Bundle b){super.onCreate(b);handle(getIntent());web=new WebView(this);web.setBackgroundColor(Color.WHITE);setContentView(web);if(android.os.Build.VERSION.SDK_INT>=35)web.setOnApplyWindowInsetsListener((v,insets)->{android.graphics.Insets bars=insets.getInsets(android.view.WindowInsets.Type.systemBars());v.setPadding(bars.left,bars.top,bars.right,bars.bottom);return insets;});WebSettings s=web.getSettings();s.setJavaScriptEnabled(true);s.setDomStorageEnabled(true);s.setAllowFileAccess(false);s.setAllowContentAccess(false);s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);s.setJavaScriptCanOpenWindowsAutomatically(false);web.setWebViewClient(new WebViewClient(){@Override public boolean shouldOverrideUrlLoading(WebView w,WebResourceRequest r){Uri u=r.getUrl();if(trusted(u))return false;if(!r.isForMainFrame())return true;try{if("https".equals(u.getScheme())||"http".equals(u.getScheme()))startActivity(new Intent(Intent.ACTION_VIEW,u));else if("intent".equals(u.getScheme())){Intent i=Intent.parseUri(u.toString(),Intent.URI_INTENT_SCHEME);i.addCategory(Intent.CATEGORY_BROWSABLE);i.setComponent(null);i.setSelector(null);startActivity(i);}}catch(Exception e){Toast.makeText(MainActivity.this,"Link konnte nicht geöffnet werden",Toast.LENGTH_SHORT).show();}return true;}@Override public void onPageFinished(WebView w,String url){openAssistant();}});web.setWebChromeClient(new WebChromeClient(){@Override public void onPermissionRequest(PermissionRequest request){request.deny();}});web.loadUrl(HOME);}
 @Override protected void onNewIntent(Intent i){super.onNewIntent(i);setIntent(i);handle(i);openAssistant();}
 @Override public void onBackPressed(){if(web.canGoBack())web.goBack();else super.onBackPressed();}
}
