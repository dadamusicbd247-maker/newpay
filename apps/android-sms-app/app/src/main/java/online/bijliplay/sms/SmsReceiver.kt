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

        fun isPaymentSms(address: String, body: String, forwardAll: Boolean): Boolean {
            if (forwardAll) return true
            val addr = address.lowercase()
            val text = body.lowercase()
            return MFS_SENDERS.any { addr.contains(it) } ||
                MFS_KEYWORDS.any { text.contains(it) }
        }
    }

    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action != Telephony.Sms.Intents.SMS_RECEIVED_ACTION) return
        if (!PrefsStore.isSyncEnabled(context)) return

        val messages = Telephony.Sms.Intents.getMessagesFromIntent(intent)
        if (messages.isNullOrEmpty()) return

        // Reassemble multi-part SMS per sender
        val grouped = LinkedHashMap<String, StringBuilder>()
        for (msg in messages) {
            val sender = msg.displayOriginatingAddress ?: msg.originatingAddress ?: "unknown"
            val body = msg.displayMessageBody ?: msg.messageBody ?: ""
            grouped.getOrPut(sender) { StringBuilder() }.append(body)
        }

        val pendingResult = goAsync()
        val appCtx = context.applicationContext
        val forwardAll = PrefsStore.isForwardAll(appCtx)

        executor.execute {
            try {
                for ((sender, sb) in grouped) {
                    val fullBody = sb.toString().replace(Regex("\\s+"), " ").trim()
                    if (fullBody.isBlank()) continue

                    if (!isPaymentSms(sender, fullBody, forwardAll)) {
                        continue
                    }

                    PrefsStore.addLog(appCtx, "SMS from $sender -> syncing...")
                    val res = ApiClient.sendSmsWithRetry(appCtx, sender, fullBody)
                    if (res.ok) {
                        PrefsStore.addLog(appCtx, "SYNCED ($sender): ${res.message}")
                    } else {
                        PrefsStore.addLog(appCtx, "FAILED ($sender): ${res.message}")
                    }
                }
            } finally {
                pendingResult.finish()
            }
        }
    }
}
