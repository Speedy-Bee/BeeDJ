package com.speedybee.beedjpiloto;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;

/** Servicio en primer plano: mientras el piloto está activo, el celular no corta el sonido ni el Wi-Fi. */
public class PlayService extends Service {
    static final String CHANNEL = "piloto";
    static final int ID = 1;
    PowerManager.WakeLock wake;
    WifiManager.WifiLock wifi;

    static void start(Context c, String title, String state) {
        Intent i = new Intent(c, PlayService.class);
        i.putExtra("title", title);
        i.putExtra("state", state);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception e) { /* sin servicio igual suena mientras la app esté abierta */ }
    }

    static void refresh(Context c, String title, String state) {
        try {
            NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
            nm.notify(ID, build(c, title, state));
        } catch (Exception e) { }
    }

    static void stop(Context c) {
        try { c.stopService(new Intent(c, PlayService.class)); } catch (Exception e) { }
    }

    static Notification build(Context c, String title, String state) {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE);
            if (nm.getNotificationChannel(CHANNEL) == null) {
                NotificationChannel ch = new NotificationChannel(CHANNEL, "Piloto automático", NotificationManager.IMPORTANCE_LOW);
                ch.setDescription("Muestra qué está sonando mientras el piloto automático mezcla");
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
        Intent open = new Intent(c, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent pi = PendingIntent.getActivity(c, 0, open, flags);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CHANNEL) : new Notification.Builder(c);
        String st = state == null || state.isEmpty() ? "Piloto automático" : "Piloto automático · " + state.toLowerCase();
        b.setSmallIcon(R.drawable.ic_stat)
         .setContentTitle(title == null || title.isEmpty() ? "BeeDJ Piloto" : title)
         .setContentText(st)
         .setContentIntent(pi)
         .setOngoing(true)
         .setOnlyAlertOnce(true)
         .setShowWhen(false)
         .setColor(0xFFF2B530)
         .setCategory(Notification.CATEGORY_TRANSPORT)
         .setVisibility(Notification.VISIBILITY_PUBLIC);
        return b.build();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        String title = intent != null ? intent.getStringExtra("title") : "";
        String state = intent != null ? intent.getStringExtra("state") : "";
        Notification n = build(this, title, state);
        if (Build.VERSION.SDK_INT >= 29) startForeground(ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
        else startForeground(ID, n);
        if (wake == null) {
            PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
            wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "BeeDJ:piloto");
            wake.setReferenceCounted(false);
            wake.acquire(6 * 60 * 60 * 1000L);       // como máximo 6 horas seguidas
        }
        if (wifi == null) {
            try {
                WifiManager wm = (WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE);
                wifi = wm.createWifiLock(WifiManager.WIFI_MODE_FULL_HIGH_PERF, "BeeDJ:piloto");
                wifi.setReferenceCounted(false);
                wifi.acquire();
            } catch (Exception e) { wifi = null; }
        }
        return START_NOT_STICKY;
    }

    @Override
    public void onDestroy() {
        if (wake != null && wake.isHeld()) wake.release();
        if (wifi != null && wifi.isHeld()) wifi.release();
        wake = null; wifi = null;
        if (Build.VERSION.SDK_INT >= 24) stopForeground(STOP_FOREGROUND_REMOVE); else stopForeground(true);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) { return null; }
}
