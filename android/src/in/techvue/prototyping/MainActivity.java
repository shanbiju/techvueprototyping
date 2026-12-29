package in.techvue.prototyping;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.provider.MediaStore;
import android.util.Base64;
import android.view.Gravity;
import android.view.View;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import java.io.OutputStream;

/** Shows the TechVue Prototyping web app full screen. */
public class MainActivity extends Activity {
    private static final String APP_HOST = "techvueprototyping.vercel.app";
    private static final String APP_URL = "https://" + APP_HOST + "/";
    private static final int FILE_REQUEST = 1;

    // WebView ignores blob: downloads, which is how the app exports Excel files.
    // This hands the file's bytes to saveFile() below instead.
    private static final String DOWNLOAD_HOOK =
        "(function(){if(window.__tvDownloads)return;window.__tvDownloads=true;"
        + "document.addEventListener('click',function(e){"
        + "var a=e.target&&e.target.closest?e.target.closest('a[download]'):null;"
        + "if(!a||a.href.indexOf('blob:')!==0)return;e.preventDefault();"
        + "fetch(a.href).then(function(r){return r.blob();}).then(function(b){"
        + "var f=new FileReader();f.onload=function(){"
        + "TechVueAndroid.saveFile(a.download,b.type,String(f.result).split(',')[1]);};"
        + "f.readAsDataURL(b);});},true);})();";

    private WebView web;
    private LinearLayout offlineView;
    private ValueCallback<Uri[]> fileCallback;
    private boolean loadFailed;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);

        web = new WebView(this);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // keeps the user signed in
        settings.setAllowFileAccess(false);
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        web.addJavascriptInterface(new Bridge(), "TechVueAndroid");
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());

        offlineView = buildOfflineView();
        FrameLayout root = new FrameLayout(this);
        root.addView(web);
        root.addView(offlineView);
        setContentView(root);

        if (state == null || web.restoreState(state) == null) web.loadUrl(APP_URL);
    }

    private LinearLayout buildOfflineView() {
        int pad = Math.round(24 * getResources().getDisplayMetrics().density);
        TextView text = new TextView(this);
        text.setText(R.string.offline_message);
        text.setTextSize(16);
        text.setTextColor(Color.rgb(17, 24, 39));
        text.setGravity(Gravity.CENTER);
        text.setPadding(0, 0, 0, pad);

        Button retry = new Button(this);
        retry.setText(R.string.retry);
        retry.setOnClickListener(v -> {
            String url = web.getUrl();
            web.loadUrl(url != null && isAppUrl(Uri.parse(url)) ? url : APP_URL);
        });

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(pad, pad, pad, pad);
        box.setBackgroundColor(Color.WHITE);
        box.addView(text);
        box.addView(retry, new LinearLayout.LayoutParams(
            LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT));
        box.setVisibility(View.GONE);
        return box;
    }

    private static boolean isAppUrl(Uri uri) {
        return "https".equals(uri.getScheme()) && APP_HOST.equals(uri.getHost());
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @Override
    protected void onDestroy() {
        web.destroy();
        super.onDestroy();
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        super.onActivityResult(request, result, data);
        if (request != FILE_REQUEST || fileCallback == null) return;
        fileCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
        fileCallback = null;
    }

    private class Client extends WebViewClient {
        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            // Only the TechVue site may run inside the app; other links open in the browser
            if (isAppUrl(request.getUrl())) return false;
            try {
                startActivity(new Intent(Intent.ACTION_VIEW, request.getUrl()));
            } catch (ActivityNotFoundException e) {
                Toast.makeText(MainActivity.this, R.string.no_app, Toast.LENGTH_SHORT).show();
            }
            return true;
        }

        @Override
        public void onPageStarted(WebView view, String url, Bitmap icon) {
            loadFailed = false;
        }

        @Override
        public void onPageFinished(WebView view, String url) {
            offlineView.setVisibility(loadFailed ? View.VISIBLE : View.GONE);
            if (!loadFailed) view.evaluateJavascript(DOWNLOAD_HOOK, null);
        }

        @Override
        public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
            if (!request.isForMainFrame()) return;
            loadFailed = true;
            offlineView.setVisibility(View.VISIBLE);
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
            if (fileCallback != null) fileCallback.onReceiveValue(null);
            fileCallback = callback;
            try {
                startActivityForResult(params.createIntent(), FILE_REQUEST);
                return true;
            } catch (ActivityNotFoundException e) {
                fileCallback = null;
                return false;
            }
        }
    }

    private class Bridge {
        @JavascriptInterface
        public void saveFile(String name, String mime, String base64) {
            int message = R.string.save_failed;
            ContentResolver resolver = getContentResolver();
            ContentValues values = new ContentValues();
            values.put(MediaStore.Downloads.DISPLAY_NAME, name);
            values.put(MediaStore.Downloads.MIME_TYPE, mime);
            values.put(MediaStore.Downloads.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS);
            Uri uri = null;
            try {
                byte[] bytes = Base64.decode(base64, Base64.DEFAULT);
                uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
                try (OutputStream out = resolver.openOutputStream(uri)) {
                    out.write(bytes);
                }
                message = R.string.saved;
            } catch (Exception e) {
                if (uri != null) resolver.delete(uri, null, null);
            }
            int result = message;
            runOnUiThread(() -> Toast.makeText(MainActivity.this, result, Toast.LENGTH_LONG).show());
        }
    }
}
