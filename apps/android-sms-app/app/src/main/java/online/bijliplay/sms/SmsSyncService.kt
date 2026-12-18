package online.bijliplay.sms

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import androidx.core.app.NotificationCompat
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit

class SmsSyncService : Service() {

    private var scheduler: ScheduledExecutorService? = null

    companion object {
        private const val CHANNEL_ID = "bijlipay_sms_sync_channel"
        private const val NOTIF_ID = 1001

        fun start(ctx: Context) {
            val intent = Intent(ctx, SmsSyncService::class.java)
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                ctx.startForegroundService(intent)
            } else {
                ctx.startService(intent)
            }
        }

        fun stop(ctx: Context) {
            ctx.stopService(Intent(ctx, SmsSyncService::class.java))
        }
    }

    override fun onCreate() {
        super.onCreate()
        createNotificationChannel()
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        val notification = buildNotification()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC)
        } else {
            startForeground(NOTIF_ID, notification)
        }
        startHeartbeatLoop()
        return START_STICKY
    }

    private fun startHeartbeatLoop() {
        scheduler?.shutdownNow()
        scheduler = Executors.newSingleThreadScheduledExecutor()
        scheduler?.scheduleAtFixedRate({
            try {
                if (!PrefsStore.isPaired(this) || !PrefsStore.isSyncEnabled(this) || PrefsStore.isDeletedByAdmin(this)) {
                    stopSelf()
                    return@scheduleAtFixedRate
                }
                val res = ApiClient.heartbeat(this, true)
                when (res.code) {
                    "ADMIN_DISABLED" -> {
                        PrefsStore.unlockByAdminOff(this, "Turned OFF by Admin. Re-enter Email & Device Key when enabled.")
                        stopSelf()
                    }
                    "DEVICE_DELETED" -> {
                        PrefsStore.markDeletedByAdmin(this, "Device was deleted by Admin. App is disabled.")
                        stopSelf()
                    }
                }
            } catch (_: Exception) {}
        }, 5, 60, TimeUnit.SECONDS)
    }

    override fun onDestroy() {
        scheduler?.shutdownNow()
        scheduler = null
        super.onDestroy()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                CHANNEL_ID,
                "BijliPay SMS Sync",
                NotificationManager.IMPORTANCE_LOW
            ).apply {
                description = "Keeps automatic MFS payment SMS forwarding connected"
            }
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
    }

    private fun buildNotification(): Notification {
        val openIntent = Intent(this, MainActivity::class.java)
        val pending = PendingIntent.getActivity(
            this, 0, openIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        return NotificationCompat.Builder(this, CHANNEL_ID)
            .setContentTitle("BijliPay Connected")
            .setContentText("Auto SMS payment sync is active")
            .setSmallIcon(R.drawable.ic_launcher_bijli)
            .setOngoing(true)
            .setContentIntent(pending)
            .build()
    }
}
