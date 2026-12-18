package online.bijliplay.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import java.util.concurrent.Executors

class SmsReceiver : BroadcastReceiver() {

    companion object {
        private val executor = Executors.newSingleThreadExecutor()

        private val MFS_SENDERS = listOf(
            "bkash", "nagad", "rocket", "16216", "upay", "cellfin", "ibbl",
            "tap", "okwallet", "surecash", "mcash", "mycash", "ipay", "dbbl"
        )

        private val MFS_KEYWORDS = listOf(
            "trxid", "txnid", "txid", "received tk", "cash in", "payment",
            "bdt", "bkash", "nagad", "rocket", "upay"
        )

        fun isPaymentSms(address: String, body: String): Boolean {
            val addr = address.lowercase()
            val text = body.lowercase()
            return MFS_SENDERS.any { addr.contains(it) } ||
                MFS_KEYWORDS.any { text.contains(it) }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!PrefsStore.isPaired(context) || !PrefsStore.isSyncEnabled(context) || PrefsStore.isDeletedByAdmin(context)) {
            return
        }

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        val grouped = LinkedHashMap<String, StringBuilder>()
        for (msg in messages) {
            val sender = msg.displayOriginatingAddress ?: msg.originatingAddress ?: "unknown"
            val body = msg.displayMessageBody ?: msg.messageBody ?: ""
            grouped.getOrPut(sender) { StringBuilder() }.append(body)
        }

        val pendingResult = goAsync()
        val appCtx = context.applicationContext

        executor.execute {
            try {
                for ((sender, sb) in grouped) {
                    val fullBody = sb.toString().replace(Regex("\\s+"), " ").trim()
                    if (fullBody.isBlank()) continue
                    if (!isPaymentSms(sender, fullBody)) continue

                    val dedupeKey = "bcast_${sender.lowercase()}_${fullBody.hashCode()}"
                    if (PrefsStore.isSmsSynced(appCtx, dedupeKey)) continue

                    val res = ApiClient.sendSmsWithRetry(appCtx, sender, fullBody)
                    if (res.ok) {
                        PrefsStore.markSmsSynced(appCtx, dedupeKey)
                        PrefsStore.incrementSyncedCount(appCtx)
                    } else if (res.code == "ADMIN_DISABLED") {
                        PrefsStore.unlockByAdminOff(appCtx, "Turned OFF by Admin. Re-enter Email & Device Key when enabled.")
                        SmsSyncService.stop(appCtx)
                        break
                    } else if (res.code == "DEVICE_DELETED") {
                        PrefsStore.markDeletedByAdmin(appCtx, "Device was deleted by Admin. App is disabled.")
                        SmsSyncService.stop(appCtx)
                        break
                    }
                }
            } finally {
                pendingResult.finish()
            }
        }
    }
}
