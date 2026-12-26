package com.mrm.invite;

import android.content.Context;
import android.net.Uri;
import android.os.Handler;
import android.os.Looper;

import androidx.media3.common.MediaItem;
import androidx.media3.common.MimeTypes;
import androidx.media3.effect.Presentation;
import androidx.media3.transformer.Composition;
import androidx.media3.transformer.DefaultEncoderFactory;
import androidx.media3.transformer.EditedMediaItem;
import androidx.media3.transformer.Effects;
import androidx.media3.transformer.ExportException;
import androidx.media3.transformer.ExportResult;
import androidx.media3.transformer.ProgressHolder;
import androidx.media3.transformer.Transformer;
import androidx.media3.transformer.VideoEncoderSettings;

import com.google.common.collect.ImmutableList;

import java.io.File;

/**
 * Cuts and shrinks a video with the phone's own video chips, usually much faster than playing it.
 * Every method must be called on the main thread.
 */
final class Shrinker {
    interface Done {
        void finished(boolean ok);
    }

    private final Handler main = new Handler(Looper.getMainLooper());
    private Transformer running;

    void start(Context context, Uri source, long fromMs, long toMs, int height, int bitrate, File out, Done done) {
        cancel();
        MediaItem item = new MediaItem.Builder()
                .setUri(source)
                .setClippingConfiguration(new MediaItem.ClippingConfiguration.Builder()
                        .setStartPositionMs(fromMs)
                        .setEndPositionMs(toMs)
                        .build())
                .build();
        EditedMediaItem edited = new EditedMediaItem.Builder(item)
                .setEffects(new Effects(ImmutableList.of(), ImmutableList.of(Presentation.createForHeight(height))))
                .build();
        run(context, edited, bitrate, out, done);
    }

    /** The whole video again as H.264 and AAC in an MP4 file, which chat apps can play. */
    void convert(Context context, Uri source, int bitrate, File out, Done done) {
        cancel();
        run(context, new EditedMediaItem.Builder(MediaItem.fromUri(source)).build(), bitrate, out, done);
    }

    private void run(Context context, EditedMediaItem edited, int bitrate, File out, Done done) {
        Transformer transformer = new Transformer.Builder(context)
                .setVideoMimeType(MimeTypes.VIDEO_H264)
                .setAudioMimeType(MimeTypes.AUDIO_AAC)
                .setEncoderFactory(new DefaultEncoderFactory.Builder(context)
                        .setRequestedVideoEncoderSettings(new VideoEncoderSettings.Builder().setBitrate(bitrate).build())
                        .build())
                .addListener(new Transformer.Listener() {
                    @Override
                    public void onCompleted(Composition composition, ExportResult result) {
                        running = null;
                        done.finished(true);
                    }

                    @Override
                    public void onError(Composition composition, ExportResult result, ExportException error) {
                        running = null;
                        done.finished(false);
                    }
                })
                .build();
        running = transformer;
        out.delete();
        try {
            transformer.start(edited, out.getAbsolutePath());
        } catch (RuntimeException e) {
            running = null;
            main.post(() -> done.finished(false));
        }
    }

    /** 0 to 99 while running. */
    int progress() {
        if (running == null) return 0;
        ProgressHolder holder = new ProgressHolder();
        return running.getProgress(holder) == Transformer.PROGRESS_STATE_AVAILABLE ? holder.progress : 0;
    }

    boolean busy() {
        return running != null;
    }

    void cancel() {
        if (running != null) running.cancel();
        running = null;
    }
}
