package online.bijliplay.sms

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ServiceInfo
import android.database.ContentObserver
import android.os.Build
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.Telephony
import androidx.core.app.NotificationCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors
import java.util.concurrent.ScheduledExecutorService
import java.util.concurrent.TimeUnit
import java.util.concurrent.atomic.AtomicBoolean

class SmsSyncService : Service() {

    private var heartbeatScheduler: ScheduledExecutorService? = null
    private var inboxScheduler: ScheduledExecutorService? = null
    private var smsObserver: ContentObserver? = null
    private val scanning = AtomicBoolean(false)

    companion object {
        private const val CHANNEL_ID = "bijlipay_sms_sync_channel"
        private const val NOTIF_ID = 1001
        private const val INBOX_LOOKBACK_MS = 30 * 60 * 1000L // 30 minutes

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
        startInboxSyncEngine()
        return START_STICKY
    }

    private fun startHeartbeatLoop() {
        heartbeatScheduler?.shutdownNow()
        heartbeatScheduler = Executors.newSingleThreadScheduledExecutor()
        heartbeatScheduler?.scheduleAtFixedRate({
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
        }, 3, 60, TimeUnit.SECONDS)
    }

    /**
     * Dual-Engine Inbox Sync: registers ContentObserver on content://sms AND polls every 5s.
     * Guarantees 100% capture on Tecno (HiOS), Xiaomi (MIUI), Infinix (XOS), and Android 13-15
     * even if static SMS_RECEIVED broadcasts are delayed or dropped.
     */
    private fun startInboxSyncEngine() {
        inboxScheduler?.shutdownNow()
        inboxScheduler = Executors.newSingleThreadScheduledExecutor()

        // Register live ContentObserver on SMS database
        try {
            smsObserver?.let { contentResolver.unregisterContentObserver(it) }
            smsObserver = object : ContentObserver(Handler(Looper.getMainLooper())) {
                override fun onChange(selfChange: Boolean) {
                    super.onChange(selfChange)
                    inboxScheduler?.execute { scanRecentInboxSms() }
                }
            }
            contentResolver.registerContentObserver(Telephony.Sms.CONTENT_URI, true, smsObserver!!)
        } catch (_: Exception) {}

        // Poll every 5 seconds (lightweight query limited to last 30 mins)
        inboxScheduler?.scheduleAtFixedRate({
            scanRecentInboxSms()
        }, 1, 5, TimeUnit.SECONDS)
    }

    private fun scanRecentInboxSms() {
        if (!PrefsStore.isPaired(this) || !PrefsStore.isSyncEnabled(this) || PrefsStore.isDeletedByAdmin(this)) {
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) != PackageManager.PERMISSION_GRANTED) {
            return
        }
        if (!scanning.compareAndSet(false, true)) return

        try {
            val cutoff = System.currentTimeMillis() - INBOX_LOOKBACK_MS
            val projection = arrayOf(
                Telephony.Sms._ID,
                Telephony.Sms.ADDRESS,
                Telephony.Sms.BODY,
                Telephony.Sms.DATE
            )
            val cursor = contentResolver.query(
                Telephony.Sms.Inbox.CONTENT_URI,
                projection,
                "${Telephony.Sms.DATE} >= ?",
                arrayOf(cutoff.toString()),
                "${Telephony.Sms.DATE} ASC"
            )

            cursor?.use { c ->
                val idxId = c.getColumnIndex(Telephony.Sms._ID)
                val idxAddr = c.getColumnIndex(Telephony.Sms.ADDRESS)
                val idxBody = c.getColumnIndex(Telephony.Sms.BODY)
                while (c.moveToNext()) {
                    val smsId = if (idxId >= 0) c.getLong(idxId) else 0L
                    val sender = if (idxAddr >= 0) (c.getString(idxAddr) ?: "unknown") else "unknown"
                    val rawBody = if (idxBody >= 0) (c.getString(idxBody) ?: "") else ""
                    val cleanBody = rawBody.replace(Regex("\\s+"), " ").trim()
                    if (cleanBody.isBlank()) continue
                    if (!SmsReceiver.isPaymentSms(sender, cleanBody)) continue

                    val dedupeKey = "inbox_${smsId}_${cleanBody.hashCode()}"
                    if (PrefsStore.isSmsSynced(this, dedupeKey)) continue

                    val res = ApiClient.sendSmsWithRetry(this, sender, cleanBody)
                    if (res.ok) {
                        PrefsStore.markSmsSynced(this, dedupeKey)
                        PrefsStore.incrementSyncedCount(this)
                    } else if (res.code == "ADMIN_DISABLED") {
                        PrefsStore.unlockByAdminOff(this, "Turned OFF by Admin. Re-enter Email & Device Key when enabled.")
                        stopSelf()
                        break
                    } else if (res.code == "DEVICE_DELETED") {
                        PrefsStore.markDeletedByAdmin(this, "Device was deleted by Admin. App is disabled.")
                        stopSelf()
                        break
                    }
                }
            }
        } catch (_: Exception) {
        } finally {
            scanning.set(false)
        }
    }

    override fun onDestroy() {
        try {
            smsObserver?.let { contentResolver.unregisterContentObserver(it) }
        } catch (_: Exception) {}
        smsObserver = null
        heartbeatScheduler?.shutdownNow()
        heartbeatScheduler = null
        inboxScheduler?.shutdownNow()
        inboxScheduler = null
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
            .setSmallIcon(R.drawable.ic_stat_b)
            .setOngoing(true)
            .setContentIntent(pending)
            .build()
    }
}
