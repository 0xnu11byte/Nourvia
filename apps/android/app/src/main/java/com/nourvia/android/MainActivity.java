package com.nourvia.android;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Insets;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.*;
import android.widget.FrameLayout;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Collections;
import java.util.Set;
import org.json.JSONObject;

public final class MainActivity extends Activity {
    private static final int BG_COLOR = Color.rgb(8, 14, 28);
    private static final int PHOTO_PICKER = 701;
    private static final String[] PHOTO_MIME_TYPES = {"image/jpeg", "image/png", "image/webp"};
    private static final Set<String> ALLOWED_ORIGINS = Collections.singleton(SiteAssets.ORIGIN);

    private WebView web;
    private NativeApi api;
    private ValueCallback<Uri[]> chooser;

    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        FrameLayout root=setUpWindow();
        web=new WebView(this);
        root.addView(web,new FrameLayout.LayoutParams(-1,-1));
        root.requestApplyInsets();
        web.setBackgroundColor(BG_COLOR);
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG);
        configureSettings(web.getSettings());
        web.setWebViewClient(new AppWebViewClient(root));
        web.setWebChromeClient(new AppChromeClient());
        attachNativeBridge();
    }

    private FrameLayout setUpWindow() {
        getWindow().setStatusBarColor(BG_COLOR);
        getWindow().setNavigationBarColor(BG_COLOR);
        FrameLayout root=new FrameLayout(this);
        root.setBackgroundColor(BG_COLOR);
        if(Build.VERSION.SDK_INT>=30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets)->{
                Insets bars=insets.getInsets(WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                Insets ime=insets.getInsets(WindowInsets.Type.ime());
                v.setPadding(bars.left,bars.top,bars.right,Math.max(bars.bottom,ime.bottom));
                return insets;
            });
        }
        setContentView(root);
        return root;
    }

    private void configureSettings(WebSettings settings) {
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(true); // Android document picker supplies selected content URIs.
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setJavaScriptCanOpenWindowsAutomatically(false);
        settings.setSupportMultipleWindows(false);
        settings.setMediaPlaybackRequiresUserGesture(true);
        settings.setGeolocationEnabled(false);
        settings.setUseWideViewPort(true);
        settings.setLoadWithOverviewMode(false);
        settings.setSupportZoom(false);
        settings.setTextZoom(100);
        CookieManager.getInstance().setAcceptThirdPartyCookies(web,false);
        if(Build.VERSION.SDK_INT>=26)settings.setSafeBrowsingEnabled(true);
    }

    private void attachNativeBridge() {
        try {api=new NativeApi(readConfig());}
        catch(Exception e){showStartupError("The APK is missing a valid android-config.json.");return;}
        if(!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)){
            showStartupError("Update Android System WebView or Chrome, then reopen Nourvia.");return;
        }
        WebViewCompat.addWebMessageListener(web,"NourviaNative",ALLOWED_ORIGINS,
            (view,message,sourceOrigin,isMainFrame,reply)->{
                if(isMainFrame&&SiteAssets.isLocal(sourceOrigin)&&api!=null)api.receive(message.getData(),reply,this);
            });
        // Do not restore WebView history across process death: auth is memory-only.
        web.loadUrl(SiteAssets.ORIGIN+"/");
    }

    private final class AppWebViewClient extends WebViewClient {
        private final SiteAssets assets=new SiteAssets(getAssets());
        private final FrameLayout root;
        AppWebViewClient(FrameLayout root){this.root=root;}

        @Override public WebResourceResponse shouldInterceptRequest(WebView view,WebResourceRequest req) {
            if(SiteAssets.isLocal(req.getUrl()))return assets.get(req.getUrl());
            return null;
        }
        @Override public boolean shouldOverrideUrlLoading(WebView view,WebResourceRequest request) {
            Uri u=request.getUrl();
            if(SiteAssets.isLocal(u))return false;
            // The app never navigates the privileged WebView to a remote page.
            if(request.isForMainFrame()&&request.hasGesture()&&"https".equals(u.getScheme())) {
                try {startActivity(new Intent(Intent.ACTION_VIEW,u).addCategory(Intent.CATEGORY_BROWSABLE));}
                catch(ActivityNotFoundException ignored){}
            }
            return true;
        }
        @Override public void onReceivedSslError(WebView view,SslErrorHandler handler,SslError error){handler.cancel();}
        @Override public boolean onRenderProcessGone(WebView view,RenderProcessGoneDetail detail) {
            if(api!=null)api.close();
            root.removeView(view);view.destroy();web=null;
            new AlertDialog.Builder(MainActivity.this).setTitle("Nourvia needs to restart")
                .setMessage("The Android WebView stopped. Your session was cleared.")
                .setPositiveButton("Restart",(d,w)->recreate()).setNegativeButton("Close",(d,w)->finish()).setCancelable(false).show();
            return true;
        }
    }

    private final class AppChromeClient extends WebChromeClient {
        @Override public void onPermissionRequest(PermissionRequest request){request.deny();}
        @Override public boolean onShowFileChooser(WebView view,ValueCallback<Uri[]> callback,FileChooserParams params) {
            finishChooser(null);
            chooser=callback;
            Intent choose=new Intent(Intent.ACTION_OPEN_DOCUMENT);
            choose.addCategory(Intent.CATEGORY_OPENABLE);
            choose.setType("image/*");
            choose.putExtra(Intent.EXTRA_MIME_TYPES,PHOTO_MIME_TYPES);
            choose.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            try {startActivityForResult(choose,PHOTO_PICKER);}
            catch(ActivityNotFoundException e){finishChooser(null);}
            return true;
        }
    }

    private JSONObject readConfig() throws Exception {
        try(InputStream stream=getAssets().open("site/config.json");ByteArrayOutputStream out=new ByteArrayOutputStream()){
            byte[] block=new byte[2048];int n;
            while((n=stream.read(block))!=-1)out.write(block,0,n);
            return new JSONObject(new String(out.toByteArray(),StandardCharsets.UTF_8));
        }
    }
    private void showStartupError(String message){
        new AlertDialog.Builder(this).setTitle("Unable to open Nourvia").setMessage(message)
            .setPositiveButton("Close",(d,w)->finish()).setCancelable(false).show();
    }
    @Override protected void onActivityResult(int request,int result,Intent data){
        super.onActivityResult(request,result,data);
        if(request!=PHOTO_PICKER)return;
        Uri uri=result==RESULT_OK&&data!=null?data.getData():null;
        finishChooser(uri!=null&&"content".equals(uri.getScheme())?new Uri[]{uri}:null);
    }
    private void finishChooser(Uri[] result){
        if(chooser!=null){
            chooser.onReceiveValue(result);
            chooser=null;
        }
    }
    @Override public void onBackPressed(){
        if(web!=null&&web.canGoBack())web.goBack();else super.onBackPressed();
    }
    @Override protected void onPause(){if(web!=null)web.onPause();super.onPause();}
    @Override protected void onResume(){super.onResume();if(web!=null)web.onResume();}
    @Override protected void onDestroy(){
        finishChooser(null);
        if(api!=null){api.close();api=null;}
        if(web!=null){web.stopLoading();web.destroy();web=null;}
        super.onDestroy();
    }
}
