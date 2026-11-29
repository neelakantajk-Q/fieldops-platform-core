package com.fieldops.mobile

import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import androidx.core.content.ContextCompat
import kotlin.concurrent.thread

class SessionKeepAliveService : Service() {
    companion object {
        private const val ACTION_STOP = "com.fieldops.mobile.SESSION_STOP"

        fun start(ctx: Context) {
            if (!Prefs.loggedIn) return
            try {
                ContextCompat.startForegroundService(ctx, Intent(ctx, SessionKeepAliveService::class.java))
            } catch (_: Exception) { }
        }

        fun stop(ctx: Context) {
            try {
                ctx.stopService(Intent(ctx, SessionKeepAliveService::class.java))
            } catch (_: Exception) { }
        }
    }

    private val main = Handler(Looper.getMainLooper())
    private val beat = object : Runnable {
        override fun run() {
            if (Prefs.loggedIn) {
                thread {
                    try { Api().heartbeat() } catch (_: Exception) { }
                }
            }
            main.postDelayed(this, 5 * 60 * 1000L)
        }
    }

    override fun onBind(intent: Intent?) = null

    override fun onCreate() {
        super.onCreate()
        startForeground(
            Notify.ID_SESSION,
            Notify.service(this, Notify.ID_SESSION, "Session keep-alive", "Keeping FieldOps signed in")
        )
        main.post(beat)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            stopSelf()
            return START_NOT_STICKY
        }
        if (!Prefs.loggedIn) stopSelf()
        return START_STICKY
    }

    override fun onDestroy() {
        main.removeCallbacksAndMessages(null)
        super.onDestroy()
    }
}
