package com.mrm.invite;

import android.app.Activity;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Toast;

import androidx.core.content.FileProvider;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

public class MainActivity extends Activity {
    private static final int PICK_MEDIA = 1, PICK_MRM = 2, SAVE_MRM = 3;
    private static final int MAX_BYTES = 12 * 1024 * 1024;

    private WebView web;
    private ValueCallback<Uri[]> mediaCallback;
    private volatile String pendingOpen;
    private volatile String pendingSave;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setMediaPlaybackRequiresUserGesture(false);
        web.getSettings().setAllowFileAccess(false);
        web.getSettings().setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "Android");
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return true; // the app never leaves its own page
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (mediaCallback != null) mediaCallback.onReceiveValue(null);
                mediaCallback = callback;
                try {
                    startActivityForResult(params.createIntent(), PICK_MEDIA);
                } catch (Exception e) {
                    mediaCallback = null;
                    return false;
                }
                return true;
            }
        });
        setContentView(web);
        if (state == null) read(incomingUri(getIntent()));
        web.loadUrl("file:///android_asset/index.html");
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        read(incomingUri(intent));
    }

    @Override
    protected void onPause() {
        super.onPause();
        web.onPause(); // stops music and animation in the background
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
    }

    @SuppressWarnings("deprecation")
    private Uri incomingUri(Intent intent) {
        if (Intent.ACTION_VIEW.equals(intent.getAction())) return intent.getData();
        if (Intent.ACTION_SEND.equals(intent.getAction())) return intent.getParcelableExtra(Intent.EXTRA_STREAM);
        return null;
    }

    private void read(Uri uri) {
        // Only content URIs: a file path from another app could point at our private files.
        if (uri == null || !"content".equals(uri.getScheme())) return;
        new Thread(() -> {
            try (InputStream in = getContentResolver().openInputStream(uri)) {
                ByteArrayOutputStream out = new ByteArrayOutputStream();
                byte[] buffer = new byte[8192];
                int n;
                while ((n = in.read(buffer)) > 0) {
                    out.write(buffer, 0, n);
                    if (out.size() > MAX_BYTES) throw new IOException("File too large");
                }
                pendingOpen = out.toString("UTF-8");
                runOnUiThread(() -> web.evaluateJavascript("window.checkIncoming && checkIncoming()", null));
            } catch (Exception e) {
                toast("Could not open this file");
            }
        }).start();
    }

    private void toast(String text) {
        runOnUiThread(() -> Toast.makeText(this, text, Toast.LENGTH_LONG).show());
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_MEDIA && mediaCallback != null) {
            mediaCallback.onReceiveValue(WebChromeClient.FileChooserParams.parseResult(result, data));
            mediaCallback = null;
            return;
        }
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        if (request == PICK_MRM) read(data.getData());
        if (request == SAVE_MRM && pendingSave != null) {
            try (OutputStream out = getContentResolver().openOutputStream(data.getData())) {
                out.write(pendingSave.getBytes(StandardCharsets.UTF_8));
                toast("Saved");
            } catch (Exception e) {
                toast("Could not save the file");
            }
            pendingSave = null;
        }
    }

    private class Bridge {
        @JavascriptInterface
        public String takePending() {
            String text = pendingOpen;
            pendingOpen = null;
            return text == null ? "" : text;
        }

        @JavascriptInterface
        public void pickFile() {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
            runOnUiThread(() -> startActivityForResult(intent, PICK_MRM));
        }

        @JavascriptInterface
        public void saveFile(String name, String content) {
            pendingSave = content;
            Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("application/octet-stream")
                    .putExtra(Intent.EXTRA_TITLE, new File(name).getName());
            runOnUiThread(() -> startActivityForResult(intent, SAVE_MRM));
        }

        @JavascriptInterface
        public void shareFile(String name, String content) {
            try {
                File dir = new File(getCacheDir(), "shared");
                dir.mkdirs();
                File file = new File(dir, new File(name).getName());
                try (OutputStream out = new FileOutputStream(file)) {
                    out.write(content.getBytes(StandardCharsets.UTF_8));
                }
                Uri uri = FileProvider.getUriForFile(MainActivity.this, "com.mrm.invite.files", file);
                Intent send = new Intent(Intent.ACTION_SEND)
                        .setType("application/octet-stream")
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                send.setClipData(ClipData.newRawUri(name, uri));
                runOnUiThread(() -> startActivity(Intent.createChooser(send, "Share invitation")));
            } catch (Exception e) {
                toast("Could not share the file");
            }
        }
    }
}
