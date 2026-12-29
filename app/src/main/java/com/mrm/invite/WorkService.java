package com.mrm.invite;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.os.Build;
import android.os.IBinder;

/** Keeps the app alive while a video is being prepared, so the user may switch to another app. */
public class WorkService extends Service {
    private static final String CHANNEL = "work";
    // Stopping a foreground service before it has shown its notification crashes the app,
    // so a stop that comes that early is remembered. All of this runs on the main thread.
    private static boolean starting, stopWanted;

    static void begin(Context context) {
        stopWanted = false;
        starting = true;
        try {
            Intent work = new Intent(context, WorkService.class);
            if (Build.VERSION.SDK_INT >= 26) context.startForegroundService(work);
            else context.startService(work);
        } catch (RuntimeException e) {
            starting = false; // the work still runs while the app stays open
        }
    }

    static void end(Context context) {
        if (starting) stopWanted = true;
        else context.stopService(new Intent(context, WorkService.class));
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    @SuppressWarnings("deprecation")
    public int onStartCommand(Intent intent, int flags, int startId) {
        Notification.Builder builder;
        if (Build.VERSION.SDK_INT >= 26) {
            getSystemService(NotificationManager.class).createNotificationChannel(
                    new NotificationChannel(CHANNEL, "Video preparing", NotificationManager.IMPORTANCE_LOW));
            builder = new Notification.Builder(this, CHANNEL);
        } else {
            builder = new Notification.Builder(this);
        }
        Notification note = builder.setSmallIcon(android.R.drawable.stat_sys_upload)
                .setContentTitle("MRM Invite")
                .setContentText("Preparing your video")
                .build();
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(1, note, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC);
            else startForeground(1, note);
        } catch (RuntimeException e) {
            stopSelf(); // the video is still prepared while the app stays open
        }
        starting = false;
        if (stopWanted) stopSelf();
        return START_NOT_STICKY;
    }

    /** The system allows this kind of service a limited time per day. */
    @Override
    public void onTimeout(int startId) {
        stopSelf();
    }
}
