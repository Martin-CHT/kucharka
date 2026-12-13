package cz.martincht.kucharka;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.Intent;
import android.graphics.Insets;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.provider.AlarmClock;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.TextView;
import android.widget.Toast;
import android.window.OnBackInvokedDispatcher;

import androidx.webkit.JavaScriptReplyProxy;
import androidx.webkit.WebViewAssetLoader;
import androidx.webkit.WebViewCompat;
import androidx.webkit.WebViewFeature;

import org.json.JSONObject;

import java.io.ByteArrayInputStream;
import java.io.OutputStream;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** The cookbook origin is served exclusively from the APK. Google login runs in a separate frame. */
public final class MainActivity extends Activity {
    private static final String HOST = "martin-cht.github.io";
    private static final String ORIGIN = "https://" + HOST;
    private static final String HOME = ORIGIN + "/kucharka/index.html";
    private static final int PICK = 1, EXPORT = 2;
    private final ExecutorService io = Executors.newSingleThreadExecutor();
    private WebView web;
    private Vault vault;
    private ValueCallback<Uri[]> chooser;
    private String exportData;
    private JavaScriptReplyProxy exportReply;
    private int exportId;

    @SuppressLint("SetJavaScriptEnabled")
    @Override public void onCreate(Bundle saved) {
        super.onCreate(saved);
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            TextView message = new TextView(this);
            message.setPadding(48, 96, 48, 48);
            message.setText("V Obchodě Play aktualizuj Android System WebView a Chrome. Potom znovu otevři kuchařku.");
            setContentView(message);
            return;
        }

        vault = new Vault(this);
        web = new WebView(this);
        web.setBackgroundColor(0xfff6f5ee);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        settings.setCacheMode(WebSettings.LOAD_NO_CACHE);
        web.setWebViewClient(new LocalPages());
        web.setWebChromeClient(new WebChromeClient() {
            @Override public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback,
                                                        FileChooserParams params) {
                if (chooser != null) chooser.onReceiveValue(null);
                chooser = callback;
                try {
                    Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE);
                    pick.setType("*/*");
                    startActivityForResult(pick, PICK);
                } catch (RuntimeException error) {
                    chooser = null;
                    callback.onReceiveValue(null);
                }
                return true;
            }
        });
        WebViewCompat.addWebMessageListener(web, "CookbookAndroid", Collections.singleton(ORIGIN),
                (view, message, origin, main, reply) -> {
                    if (main && HOST.equals(origin.getHost()) && HOME.equals(view.getUrl()))
                        dispatch(message.getData(), reply);
                });
        setContentView(web);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            int light = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS
                    | WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS;
            getWindow().getInsetsController().setSystemBarsAppearance(light, light);
            web.setOnApplyWindowInsetsListener((view, insets) -> {
                Insets safe = insets.getInsets(WindowInsets.Type.systemBars()
                        | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                view.setPadding(safe.left, safe.top, safe.right, safe.bottom);
                return WindowInsets.CONSUMED;
            });
            web.requestApplyInsets();
        } else {
            web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
            getWindow().setStatusBarColor(0xfff6f5ee);
            getWindow().setNavigationBarColor(0xfff6f5ee);
        }
        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                    OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::navigateBack);
        }
        web.loadUrl(HOME);
    }

    private final class LocalPages extends WebViewClient {
        private final WebViewAssetLoader loader = new WebViewAssetLoader.Builder().setDomain(HOST)
                .addPathHandler("/kucharka/", new WebViewAssetLoader.AssetsPathHandler(MainActivity.this)).build();

        @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri url = request.getUrl();
            if (HOST.equalsIgnoreCase(url.getHost())) {
                WebResourceResponse asset = loader.shouldInterceptRequest(url);
                if (asset != null && asset.getData() != null) return asset;
            } else if (!request.isForMainFrame() && "https".equals(url.getScheme())) {
                return null;
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found",
                    Collections.emptyMap(), new ByteArrayInputStream(new byte[0]));
        }

        @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            if (!request.isForMainFrame() || HOME.equals(request.getUrl().toString())) return false;
            Uri url = request.getUrl();
            if (request.hasGesture() && "https".equals(url.getScheme())
                    && ("drive.google.com".equals(url.getHost()) || "script.google.com".equals(url.getHost()))) {
                try { startActivity(new Intent(Intent.ACTION_VIEW, url)); }
                catch (RuntimeException error) { Toast.makeText(MainActivity.this, "Odkaz se nepodařilo otevřít.", Toast.LENGTH_SHORT).show(); }
            }
            return true;
        }
    }

    private void respond(JavaScriptReplyProxy proxy, int id, String value, String error) {
        runOnUiThread(() -> {
            if (isDestroyed() || isFinishing()) return;
            try {
                proxy.postMessage(new JSONObject().put("id", id).put("value", value).put("error", error).toString());
            } catch (Exception ignored) { /* Page was closed. */ }
        });
    }

    private void dispatch(String message, JavaScriptReplyProxy reply) {
        int call = -1;
        try {
            JSONObject request = new JSONObject(message);
            call = request.getInt("id");
            final int id = call;
            String action = request.getString("action");
            String value = request.optString("value", "");
            switch (action) {
                case "read":
                case "save":
                case "clear":
                    io.execute(() -> {
                        try {
                            if ("save".equals(action)) vault.save(value);
                            if ("clear".equals(action)) vault.clear();
                            respond(reply, id, "read".equals(action) ? vault.read() : "", "");
                        } catch (Exception error) {
                            respond(reply, id, "", "Android nemohl otevřít nebo uložit přihlášení.");
                        }
                    });
                    return;
                case "screen":
                    web.setKeepScreenOn(request.getBoolean("value"));
                    break;
                case "timer":
                    int seconds = request.getInt("value");
                    if (seconds < 1 || seconds > 86400) throw new IllegalArgumentException();
                    startActivity(new Intent(AlarmClock.ACTION_SET_TIMER).putExtra(AlarmClock.EXTRA_LENGTH, seconds)
                            .putExtra(AlarmClock.EXTRA_MESSAGE, request.optString("name", "Kuchařka")));
                    break;
                case "share":
                    if (value.length() > 90000) throw new IllegalArgumentException();
                    startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND)
                            .setType("text/plain").putExtra(Intent.EXTRA_TEXT, value), "Sdílet"));
                    break;
                case "export":
                    String name = request.getString("name");
                    if (exportData != null || !name.matches("[A-Za-z0-9_-]+[.](pdf|json)") || value.length() > 64000000)
                        throw new IllegalArgumentException();
                    Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                            .setType(name.endsWith(".pdf") ? "application/pdf" : "application/json")
                            .putExtra(Intent.EXTRA_TITLE, name);
                    startActivityForResult(save, EXPORT);
                    exportData = value;
                    exportReply = reply;
                    exportId = id;
                    return;
                default: throw new IllegalArgumentException();
            }
            respond(reply, id, "", "");
        } catch (Exception error) {
            respond(reply, call, "", "Android nemohl akci provést. Ověř dostupnou aplikaci a velikost souboru.");
        }
    }

    @Override protected void onActivityResult(int requestCode, int resultCode, Intent intent) {
        super.onActivityResult(requestCode, resultCode, intent);
        Uri uri = resultCode == RESULT_OK && intent != null ? intent.getData() : null;
        if (uri != null && !"content".equals(uri.getScheme())) uri = null;
        if (requestCode == PICK && chooser != null) {
            chooser.onReceiveValue(uri == null ? null : new Uri[]{uri});
            chooser = null;
        } else if (requestCode == EXPORT && exportData != null) {
            final Uri dest = uri;
            final String payload = exportData;
            final JavaScriptReplyProxy reply = exportReply;
            final int id = exportId;
            exportData = null;
            exportReply = null;
            if (dest == null) { respond(reply, id, "", "Uložení zrušeno."); return; }
            io.execute(() -> {
                try (OutputStream out = getContentResolver().openOutputStream(dest, "wt")) {
                    if (out == null) throw new java.io.IOException();
                    out.write(Base64.decode(payload, Base64.DEFAULT));
                } catch (Exception error) {
                    respond(reply, id, "", "Soubor se nepodařilo uložit.");
                    return;
                }
                respond(reply, id, "", "");
            });
        }
    }

    private void navigateBack() {
        if (web == null) { finish(); return; }
        web.evaluateJavascript("window.CookPhone?.back?.() === true", result -> {
            if (!"true".equals(result)) moveTaskToBack(true);
        });
    }

    @Override public void onBackPressed() { navigateBack(); }
    @Override protected void onPause() {
        if (web != null) web.onPause();
        super.onPause();
    }
    @Override protected void onResume() {
        super.onResume();
        if (web != null) {
            web.onResume();
            web.evaluateJavascript("window.CookPhone?.resume?.()", null);
        }
    }
    @Override protected void onDestroy() {
        if (chooser != null) chooser.onReceiveValue(null);
        if (web != null) web.destroy();
        io.shutdown();
        super.onDestroy();
    }
}
