package com.fieldops.mobile

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat

/** Notification channels + helpers (alerts are high priority, services low). */
object Notify {
    const val CH_ALERTS = "fieldops_alerts"
    const val CH_SERVICE = "fieldops_service"
    const val ID_BUBBLE = 1001
    const val ID_GEO = 1002
    const val ID_SESSION = 1003
    const val ID_ROAM_BASE = 2000

    fun ensureChannels(ctx: Context) {
        val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.createNotificationChannel(
            NotificationChannel(CH_ALERTS, "FieldOps alerts", NotificationManager.IMPORTANCE_HIGH)
        )
        nm.createNotificationChannel(
            NotificationChannel(CH_SERVICE, "FieldOps services", NotificationManager.IMPORTANCE_LOW)
        )
    }

    fun alert(
        ctx: Context, id: Int, title: String, text: String,
        actions: List<Pair<String, PendingIntent>> = emptyList(),
        sticky: Boolean = false
    ) {
        val pi = PendingIntent.getActivity(
            ctx, 0, Intent(ctx, MainActivity::class.java),
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val b = NotificationCompat.Builder(ctx, CH_ALERTS)
            .setSmallIcon(android.R.drawable.stat_notify_error)
            .setContentTitle(title)
            .setContentText(text)
            .setStyle(NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(pi)
            .setAutoCancel(!sticky)
            .setOngoing(sticky)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
        actions.forEach { (label, intent) -> b.addAction(0, label, intent) }
        notify(ctx, id, b.build())
    }

    fun service(ctx: Context, id: Int, title: String, text: String): Notification =
        NotificationCompat.Builder(ctx, CH_SERVICE)
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .setContentTitle(title)
            .setContentText(text)
            .setOngoing(true)
            .build()

    private fun notify(ctx: Context, id: Int, n: Notification) {
        try {
            if (Looper.myLooper() == Looper.getMainLooper()) {
                NotificationManagerCompat.from(ctx).notify(id, n)
            } else {
                Handler(Looper.getMainLooper()).post {
                    try { NotificationManagerCompat.from(ctx).notify(id, n) } catch (e: SecurityException) {}
                }
            }
        } catch (e: SecurityException) { /* no permission */ }
    }

    fun cancel(ctx: Context, id: Int) {
        NotificationManagerCompat.from(ctx).cancel(id)
    }
}
