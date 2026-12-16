package com.speedybee.beedjpiloto;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.speech.RecognizerIntent;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.GeolocationPermissions;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;

import org.json.JSONObject;

/** BeeDJ Piloto: la interfaz web del piloto automático dentro de un WebView. */
public class MainActivity extends Activity {
    static final String HOST = "appassets.androidplatform.net";   // origen https para los archivos de la app
    static final int REQ_FILES = 7, REQ_NOTIF = 8, REQ_VOICE = 9, REQ_LOC = 10;
    GeolocationPermissions.Callback geoCb; String geoOrigin;

    WebView web;
    ValueCallback<Uri[]> fileCb;
    boolean pilotOn = false;
    String ytPending;          // login de YouTube que llegó antes de que cargara la página

    /** WebView que nunca se da por "oculto": así el piloto sigue mezclando con la pantalla apagada. */
    static class KeepAliveWebView extends WebView {
        KeepAliveWebView(Context c) { super(c); }
        @Override protected void onWindowVisibilityChanged(int visibility) {
            super.onWindowVisibilityChanged(View.VISIBLE);
        }
    }

    @Override
    protected void onCreate(Bundle saved) {
        super.onCreate(saved);
        web = new KeepAliveWebView(this);
        web.setBackgroundColor(0xFF0D0C0A);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        s.setTextZoom(100);
        s.setGeolocationEnabled(true);
        if (Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);
        web.addJavascriptInterface(new Bridge(), "AndroidBee");

        web.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (!HOST.equals(u.getHost())) return null;
                String p = u.getPath();
                if (p == null || p.equals("/") || p.isEmpty()) p = "/index.html";
                try {
                    InputStream in = getAssets().open("www" + p);
                    String mime = p.endsWith(".html") ? "text/html" : p.endsWith(".js") ? "application/javascript"
                            : p.endsWith(".css") ? "text/css" : p.endsWith(".png") ? "image/png" : "application/octet-stream";
                    return new WebResourceResponse(mime, "utf-8", in);
                } catch (IOException e) {
                    return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, null);
                }
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
                Uri u = r.getUrl();
                if (HOST.equals(u.getHost()) || !r.isForMainFrame()) return false;   // los iframes (reproductor de YouTube) cargan adentro
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { }
                return true;
            }
        });

        web.setWebChromeClient(new WebChromeClient() {
            /** El mapa del modo manejo pide la ubicación: se la damos a la página de la app si Android lo permite. */
            @Override
            public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback cb) {
                if (!("https://" + HOST + "/").startsWith(origin)) { cb.invoke(origin, false, false); return; }
                if (Build.VERSION.SDK_INT < 23 || checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                    cb.invoke(origin, true, false); return;
                }
                geoCb = cb; geoOrigin = origin;
                requestPermissions(new String[]{Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, REQ_LOC);
            }

            @Override
            public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (fileCb != null) fileCb.onReceiveValue(null);
                fileCb = cb;
                Intent i = new Intent(Intent.ACTION_GET_CONTENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("audio/*");
                i.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                try {
                    startActivityForResult(Intent.createChooser(i, "Elegí tus canciones"), REQ_FILES);
                } catch (ActivityNotFoundException e) {
                    fileCb = null;
                    return false;
                }
                return true;
            }
        });

        setContentView(web);
        ytPending = ytQuery(getIntent());
        if (saved == null) web.loadUrl("https://" + HOST + "/index.html");
        else web.restoreState(saved);

        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) {
            requestPermissions(new String[]{Manifest.permission.POST_NOTIFICATIONS}, REQ_NOTIF);
        }
    }

    /** Vuelta del login de YouTube: beedjyt://auth?access_token=...&state=... */
    static String ytQuery(Intent i) {
        Uri u = i == null ? null : i.getData();
        if (u == null || !"beedjyt".equals(u.getScheme()) || !"auth".equals(u.getHost())) return null;
        return u.getEncodedQuery();
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        String q = ytQuery(intent);
        if (q == null || web == null) return;
        web.evaluateJavascript("typeof YTM !== 'undefined' ? YTM.onAuth(" + JSONObject.quote(q) + ") : 0", null);
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req == REQ_VOICE) {
            String text = "";
            if (res == RESULT_OK && data != null) {
                ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
                if (r != null && !r.isEmpty()) text = r.get(0);
            }
            if (web != null) web.evaluateJavascript("typeof YTM !== 'undefined' ? YTM.onVoice(" + JSONObject.quote(text) + ") : 0", null);
            return;
        }
        if (req != REQ_FILES) { super.onActivityResult(req, res, data); return; }
        Uri[] out = null;
        if (res == RESULT_OK && data != null) {
            ClipData clip = data.getClipData();
            if (clip != null && clip.getItemCount() > 0) {
                out = new Uri[clip.getItemCount()];
                for (int i = 0; i < out.length; i++) out[i] = clip.getItemAt(i).getUri();
            } else if (data.getData() != null) {
                out = new Uri[]{data.getData()};
            }
        }
        if (fileCb != null) fileCb.onReceiveValue(out);
        fileCb = null;
    }

    @Override
    public void onRequestPermissionsResult(int req, String[] perms, int[] res) {
        if (req == REQ_LOC && geoCb != null) {
            boolean ok = false;
            for (int r : res) if (r == PackageManager.PERMISSION_GRANTED) ok = true;
            geoCb.invoke(geoOrigin, ok, false);
            geoCb = null;
        }
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    /** Atrás no cierra la app: la manda al fondo y la música sigue. */
    @Override
    public void onBackPressed() {
        moveTaskToBack(true);
    }

    @Override
    protected void onDestroy() {
        PlayService.stop(this);
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Lo llama la página: prende/apaga el servicio que mantiene vivo el sonido y actualiza la notificación. */
    class Bridge {
        @JavascriptInterface
        public void update(final boolean on, final String title, final String state) {
            runOnUiThread(new Runnable() {
                @Override public void run() {
                    if (on) {
                        if (!pilotOn) PlayService.start(MainActivity.this, title, state);
                        else PlayService.refresh(MainActivity.this, title, state);
                    } else if (pilotOn) {
                        PlayService.stop(MainActivity.this);
                    }
                    pilotOn = on;
                }
            });
        }

        @JavascriptInterface
        public void ready() { }

        /** Devuelve (una sola vez) el login de YouTube con el que se abrió la app. */
        @JavascriptInterface
        public String ytTake() { String q = ytPending; ytPending = null; return q; }

        /** Dictado: abre el reconocedor de voz del celular y devuelve el texto a YTM.onVoice(). */
        @JavascriptInterface
        public boolean voice(final String prompt) {
            final Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
            i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-AR");
            i.putExtra(RecognizerIntent.EXTRA_PROMPT, prompt == null ? "" : prompt);
            i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1);
            final boolean[] ok = {true};
            try { startActivityForResult(i, REQ_VOICE); } catch (ActivityNotFoundException e) { ok[0] = false; }
            return ok[0];
        }

        /** Empieza la navegación paso a paso en Google Maps hacia el destino dictado. */
        @JavascriptInterface
        public boolean navigate(String dest) {
            if (dest == null || dest.trim().isEmpty()) return false;
            Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse("google.navigation:q=" + Uri.encode(dest.trim()) + "&mode=d"));
            i.setPackage("com.google.android.apps.maps");
            try { startActivity(i); return true; } catch (ActivityNotFoundException e) { }
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.google.com/maps/dir/?api=1&travelmode=driving&dir_action=navigate&destination=" + Uri.encode(dest.trim()))));
                return true;
            } catch (ActivityNotFoundException e) { return false; }
        }

        /** Abre el inicio de sesión de Google en el navegador (Google no lo permite dentro de un WebView). */
        @JavascriptInterface
        public void openBrowser(String url) {
            Uri u = Uri.parse(url);
            if (!"https".equals(u.getScheme()) || !"accounts.google.com".equals(u.getHost())) return;
            try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException e) { }
        }
    }
}
