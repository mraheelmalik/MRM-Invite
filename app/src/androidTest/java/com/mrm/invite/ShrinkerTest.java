package com.mrm.invite;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertTrue;

import android.content.Context;
import android.media.MediaExtractor;
import android.media.MediaFormat;
import android.media.MediaMetadataRetriever;
import android.net.Uri;
import android.util.Log;

import androidx.test.ext.junit.runners.AndroidJUnit4;
import androidx.test.platform.app.InstrumentationRegistry;

import org.junit.Test;
import org.junit.runner.RunWith;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.atomic.AtomicBoolean;

/** Runs the real video preparing on an Android device or emulator. */
@RunWith(AndroidJUnit4.class)
public class ShrinkerTest {
    @Test
    public void cutsAndShrinksWithSound() throws Exception {
        Context app = InstrumentationRegistry.getInstrumentation().getTargetContext();
        File in = new File(app.getCacheDir(), "sample.mp4");
        try (InputStream from = InstrumentationRegistry.getInstrumentation().getContext().getAssets().open("sample.mp4");
             OutputStream to = new FileOutputStream(in)) {
            byte[] buffer = new byte[65536];
            for (int n; (n = from.read(buffer)) > 0; ) to.write(buffer, 0, n);
        }
        File out = new File(app.getCacheDir(), "out.mp4");
        CountDownLatch latch = new CountDownLatch(1);
        AtomicBoolean ok = new AtomicBoolean();
        long began = System.currentTimeMillis();
        InstrumentationRegistry.getInstrumentation().runOnMainSync(() ->
                new Shrinker().start(app, Uri.fromFile(in), 2000, 8000, 360, 1_000_000, out, result -> {
                    ok.set(result);
                    latch.countDown();
                }));
        assertTrue("timed out", latch.await(180, TimeUnit.SECONDS));
        Log.i("ShrinkerTest", "took " + (System.currentTimeMillis() - began) + " ms for 6 s of video, " + out.length() + " bytes");
        assertTrue("failed", ok.get());
        MediaMetadataRetriever info = new MediaMetadataRetriever();
        info.setDataSource(out.getAbsolutePath());
        assertEquals("360", info.extractMetadata(MediaMetadataRetriever.METADATA_KEY_VIDEO_HEIGHT));
        long length = Long.parseLong(info.extractMetadata(MediaMetadataRetriever.METADATA_KEY_DURATION));
        assertTrue("length " + length, Math.abs(length - 6000) < 500);
        info.release();
        MediaExtractor tracks = new MediaExtractor();
        tracks.setDataSource(out.getAbsolutePath());
        boolean sound = false;
        for (int i = 0; i < tracks.getTrackCount(); i++)
            sound |= tracks.getTrackFormat(i).getString(MediaFormat.KEY_MIME).startsWith("audio/");
        tracks.release();
        assertTrue("sound kept", sound);
    }
}
