package com.mrm.invite;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.CalendarContract;
import android.util.Base64;
import android.view.WindowManager;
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
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;

public class MainActivity extends Activity {
    private static final int PICK_MEDIA = 1, PICK_MRM = 2, SAVE_MRM = 3;
    private static final int MAX_BYTES = 80 * 1024 * 1024;

    WebView web; // read by the device test
    private ValueCallback<Uri[]> mediaCallback;
    private volatile String pendingOpen;
    private File outgoing;
    private OutputStream outgoingStream;
    private volatile File pendingSave;
    private volatile Uri lastPick;
    private final Shrinker shrinker = new Shrinker();
    private final Shrinker converter = new Shrinker();
    private volatile String shrinkState = "idle";
    private int shrinkRun;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.getSettings().setJavaScriptEnabled(true);
        web.getSettings().setDomStorageEnabled(true);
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
                    Intent pick = params.createIntent();
                    if (params.getMode() == FileChooserParams.MODE_OPEN_MULTIPLE) pick.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                    startActivityForResult(pick, PICK_MEDIA);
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
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        web.evaluateJavascript("window.goBack ? goBack() : false", handled -> {
            if (!"true".equals(handled)) finish();
        });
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
        web.evaluateJavascript("window.cameBack && cameBack()", null);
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

    // One file, or all of them when several were marked in the picker.
    static Uri[] pickedFiles(int result, Intent data) {
        if (result == RESULT_OK && data != null && data.getClipData() != null) {
            ClipData clip = data.getClipData();
            Uri[] all = new Uri[clip.getItemCount()];
            for (int i = 0; i < all.length; i++) all[i] = clip.getItemAt(i).getUri();
            return all;
        }
        return WebChromeClient.FileChooserParams.parseResult(result, data);
    }

    @Override
    protected void onActivityResult(int request, int result, Intent data) {
        if (request == PICK_MEDIA && mediaCallback != null) {
            lastPick = result == RESULT_OK && data != null ? data.getData() : null;
            mediaCallback.onReceiveValue(pickedFiles(result, data));
            mediaCallback = null;
            return;
        }
        if (result != RESULT_OK || data == null || data.getData() == null) return;
        if (request == PICK_MRM) read(data.getData());
        if (request == SAVE_MRM && pendingSave != null) {
            File source = pendingSave;
            Uri target = data.getData();
            pendingSave = null;
            new Thread(() -> {
                try (InputStream in = new FileInputStream(source);
                     OutputStream out = getContentResolver().openOutputStream(target)) {
                    byte[] buffer = new byte[65536];
                    int n;
                    while ((n = in.read(buffer)) > 0) out.write(buffer, 0, n);
                    toast("Saved");
                } catch (Exception e) {
                    toast("Could not save the file");
                }
            }).start();
        }
    }

    private File shrunk() {
        File dir = new File(getCacheDir(), "shrink");
        dir.mkdirs();
        return new File(dir, "video.mp4");
    }

    private void stopShrink() {
        shrinkRun++;
        shrinker.cancel();
        stopService(new Intent(this, WorkService.class));
    }

    private void startShrink(long fromMs, long toMs, int height, int bitrate) {
        stopShrink();
        int run = shrinkRun;
        try {
            Intent work = new Intent(this, WorkService.class);
            if (android.os.Build.VERSION.SDK_INT >= 26) startForegroundService(work);
            else startService(work);
        } catch (RuntimeException e) {
            // it still works while the app stays open
        }
        shrinker.start(this, lastPick, fromMs, toMs, height, bitrate, shrunk(), ok -> {
            shrinkState = ok ? "done:" + shrunk().length() : "failed";
            stopService(new Intent(this, WorkService.class));
        });
        watchShrink(run);
    }

    private void watchShrink(int run) {
        web.postDelayed(() -> {
            if (run != shrinkRun || !shrinker.busy()) return;
            shrinkState = "running:" + shrinker.progress();
            watchShrink(run);
        }, 300);
    }

    @Override
    protected void onDestroy() {
        stopShrink();
        super.onDestroy();
    }

    private class Bridge {
        // Fast video preparing: works on the video chosen last, on the phone's own video chips.
        @JavascriptInterface
        public boolean shrinkVideo(double fromMs, double toMs, int height, int bitrate) {
            if (lastPick == null) return false;
            shrinkState = "running:0";
            runOnUiThread(() -> startShrink((long) fromMs, (long) toMs, height, bitrate));
            return true;
        }

        @JavascriptInterface
        public String shrinkStatus() {
            return shrinkState;
        }

        @JavascriptInterface
        public void cancelShrink() {
            runOnUiThread(MainActivity.this::stopShrink);
        }

        // the finished video, one piece at a time
        @JavascriptInterface
        public String readShrunk(int offset) {
            try (java.io.RandomAccessFile file = new java.io.RandomAccessFile(shrunk(), "r")) {
                int size = (int) Math.max(0, Math.min(384 * 1024, file.length() - offset));
                byte[] piece = new byte[size];
                file.seek(offset);
                file.readFully(piece);
                return Base64.encodeToString(piece, Base64.NO_WRAP);
            } catch (IOException e) {
                return "";
            }
        }

        @JavascriptInterface
        public String takePending() {
            String text = pendingOpen;
            pendingOpen = null;
            return text == null ? "" : text;
        }

        @JavascriptInterface
        public void keepAwake(boolean on) {
            runOnUiThread(() -> {
                if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            });
        }

        @JavascriptInterface
        public void pickFile() {
            Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*");
            runOnUiThread(() -> startActivityForResult(intent, PICK_MRM));
        }

        @JavascriptInterface
        public void beginFile(String name) {
            try {
                if (outgoingStream != null) outgoingStream.close();
                File dir = new File(getCacheDir(), "shared");
                dir.mkdirs();
                outgoing = new File(dir, new File(name).getName());
                outgoingStream = new FileOutputStream(outgoing);
            } catch (IOException e) {
                outgoingStream = null;
                toast("Could not create the file");
            }
        }

        @JavascriptInterface
        public void appendFile(String base64) {
            if (outgoingStream == null) return;
            try {
                outgoingStream.write(Base64.decode(base64, Base64.DEFAULT));
            } catch (IOException e) {
                outgoingStream = null;
                toast("Could not write the file. Check free space.");
            }
        }

        // The buttons under a received card. The values come from that card, so they are checked here.
        @JavascriptInterface
        public void openAction(String kind, String value, String title, double start) {
            runOnUiThread(() -> guestAction(kind, value, title, (long) start));
        }

        // action: "save", "share", "video" (ask which of the two) or "wa:<number>"
        @JavascriptInterface
        public void finishFile(String action, String mime) {
            if (outgoingStream == null) return;
            try {
                outgoingStream.close();
            } catch (IOException e) {
                toast("Could not write the file");
                return;
            } finally {
                outgoingStream = null;
            }
            File file = outgoing;
            runOnUiThread(() -> {
                if (action.startsWith("wa:")) whatsApp(file, mime, action.substring(3));
                else if ("save".equals(action)) save(file, mime);
                else if ("share".equals(action)) share(file, mime);
                else if (file.getName().endsWith(".webm")) makeMp4(file);
                else videoReady(file, mime);
            });
        }
    }

    private void videoReady(File file, String mime) {
        if (isFinishing()) return;
        new AlertDialog.Builder(this)
                .setTitle("Video ready")
                .setPositiveButton("Share", (d, w) -> share(file, mime))
                .setNegativeButton("Save", (d, w) -> save(file, mime))
                .show();
    }

    // Older WebViews can only record WebM, which WhatsApp does not play as a video.
    private void makeMp4(File webm) {
        String name = webm.getName();
        File mp4 = new File(webm.getParentFile(), name.substring(0, name.length() - ".webm".length()) + ".mp4");
        toast("Making an MP4. Keep the app open...");
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        converter.convert(this, Uri.fromFile(webm), 8_000_000, mp4, ok -> {
            getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            if (ok) videoReady(mp4, "video/mp4");
            else videoReady(webm, "video/webm");
        });
    }

    // What to start for one of the buttons; null if the value is not usable.
    static Intent guestIntent(String kind, String value, String title, long start) {
        if ("calendar".equals(kind)) {
            return new Intent(Intent.ACTION_INSERT)
                    .setData(CalendarContract.Events.CONTENT_URI)
                    .putExtra(CalendarContract.EXTRA_EVENT_BEGIN_TIME, start)
                    .putExtra(CalendarContract.EXTRA_EVENT_END_TIME, start + 3 * 60 * 60 * 1000L)
                    .putExtra(CalendarContract.Events.TITLE, title)
                    .putExtra(CalendarContract.Events.EVENT_LOCATION, value);
        }
        if ("rsvp".equals(kind)) {
            if (!value.matches("[0-9]{8,15}")) return null;
            return new Intent(Intent.ACTION_VIEW, Uri.parse("https://wa.me/" + value + "?text=" + Uri.encode(title)));
        }
        if (!"map".equals(kind)) return null;
        if (isWebLink(value)) return new Intent(Intent.ACTION_VIEW, Uri.parse(value).normalizeScheme());
        return new Intent(Intent.ACTION_VIEW, Uri.parse("geo:0,0?q=" + Uri.encode(value)));
    }

    private static boolean isWebLink(String value) {
        return value.regionMatches(true, 0, "http://", 0, 7) || value.regionMatches(true, 0, "https://", 0, 8);
    }

    private void guestAction(String kind, String value, String title, long start) {
        Intent intent = guestIntent(kind, value, title, start);
        if (intent == null) return;
        String problem = "calendar".equals(kind) ? "No calendar app was found"
                : "rsvp".equals(kind) ? "Could not open WhatsApp" : "Could not open the location";
        if ("map".equals(kind) && isWebLink(value)) {
            // a link inside a card from someone else: show it before going there
            new AlertDialog.Builder(this)
                    .setTitle("Open this link?")
                    .setMessage(value)
                    .setPositiveButton("Open", (d, w) -> view(intent, problem))
                    .setNegativeButton("Cancel", null)
                    .show();
        } else {
            view(intent, problem);
        }
    }

    private void view(Intent intent, String problem) {
        try {
            startActivity(intent);
        } catch (RuntimeException e) {
            toast(problem);
        }
    }

    private void save(File file, String mime) {
        pendingSave = file;
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                .addCategory(Intent.CATEGORY_OPENABLE)
                .setType(mime)
                .putExtra(Intent.EXTRA_TITLE, file.getName());
        startActivityForResult(intent, SAVE_MRM);
    }

    // Opens one person's WhatsApp chat with the file ready to send; they press send themselves.
    private void whatsApp(File file, String mime, String number) {
        Uri uri = FileProvider.getUriForFile(this, "com.mrm.invite.files", file);
        if (number.matches("[0-9]{8,15}")) {
            for (String app : new String[]{"com.whatsapp", "com.whatsapp.w4b"}) {
                Intent send = new Intent(Intent.ACTION_SEND)
                        .setType(mime)
                        .setPackage(app)
                        .putExtra(Intent.EXTRA_STREAM, uri)
                        .putExtra("jid", number + "@s.whatsapp.net")
                        .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
                try {
                    startActivity(send);
                    return;
                } catch (android.content.ActivityNotFoundException e) {
                    // try the other WhatsApp
                }
            }
            toast("WhatsApp was not found");
        }
        share(file, mime);
    }

    private void share(File file, String mime) {
        Uri uri = FileProvider.getUriForFile(this, "com.mrm.invite.files", file);
        Intent send = new Intent(Intent.ACTION_SEND)
                .setType(mime)
                .putExtra(Intent.EXTRA_STREAM, uri)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
        send.setClipData(ClipData.newRawUri(file.getName(), uri));
        startActivity(Intent.createChooser(send, "Share invitation"));
    }
}
