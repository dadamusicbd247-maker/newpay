package online.bijliplay.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.provider.Telephony
import java.util.concurrent.Executors

class SmsReceiver : BroadcastReceiver() {

    companion object {
        private val executor = Executors.newSingleThreadExecutor()

        /** Exact normalized allowlist of official Bangladeshi MFS Sender IDs (blocks all 017/018/+880 numbers!) */
        private val OFFICIAL_SENDERS = setOf(
            "bkash", "nagad", "rocket", "16216", "dbbl", "dbblrocket",
            "upay", "cellfin", "ibbl", "tap", "trustaxiatapay", "okwallet", "surecash"
        )

        private val OUTGOING_REGEXES = listOf(
            Regex("\\byou have sent\\b", RegexOption.IGNORE_CASE),
            Regex("\\bsend money\\s+(?:of\\s+)?(?:tk\\.?|bdt)\\s*[0-9,]+(?:\\.[0-9]{1,2})?\\s+to\\b", RegexOption.IGNORE_CASE),
            Regex("\\bsend money\\s+successful\\b", RegexOption.IGNORE_CASE),
            Regex("\\bcash[\\s-]?out\\s+(?:of\\s+)?(?:tk\\.?|bdt)\\s*[0-9,]+(?:\\.[0-9]{1,2})?\\s+to\\b", RegexOption.IGNORE_CASE),
            Regex("\\byou have paid\\b", RegexOption.IGNORE_CASE),
            Regex("\\bpayment\\s+(?:of\\s+)?(?:tk\\.?|bdt)\\s*[0-9,]+(?:\\.[0-9]{1,2})?\\s+to\\b", RegexOption.IGNORE_CASE),
            Regex("\\bmobile\\s*recharge\\b", RegexOption.IGNORE_CASE),
            Regex("\\bbill\\s*pay\\b", RegexOption.IGNORE_CASE),
            Regex("\\bpay\\s*bill\\b", RegexOption.IGNORE_CASE),
            Regex("\\bdebited\\b", RegexOption.IGNORE_CASE),
            Regex("\\botp\\b", RegexOption.IGNORE_CASE),
            Regex("\\bverification code\\b", RegexOption.IGNORE_CASE),
            Regex("\\bdo not share\\b", RegexOption.IGNORE_CASE)
        )

        private val INCOMING_REGEXES = listOf(
            Regex("\\byou have received\\b", RegexOption.IGNORE_CASE),
            Regex("\\bmoney received\\b", RegexOption.IGNORE_CASE),
            Regex("\\bpayment received\\b", RegexOption.IGNORE_CASE),
            Regex("\\bcash[\\s-]?in\\b", RegexOption.IGNORE_CASE),
            Regex("\\bcash[\\s-]?out\\b[\\s\\S]{0,45}\\b(?:from|received)\\b", RegexOption.IGNORE_CASE),
            Regex("\\breceived\\s+(?:payment\\s+)?(?:of\\s+)?(?:tk\\.?|bdt)", RegexOption.IGNORE_CASE),
            Regex("(?:tk\\.?|bdt)\\s*[0-9,]+(?:\\.[0-9]{1,2})?\\s*received\\s+from\\b", RegexOption.IGNORE_CASE),
            Regex("\\bpayment\\b[\\s\\S]{0,45}\\bfrom\\s*(?:a/c\\s*[:#-]?\\s*)?(?:\\+?88)?01[3-9]\\d{8}", RegexOption.IGNORE_CASE),
            Regex("\\bcredited\\b", RegexOption.IGNORE_CASE)
        )

        private val TRX_REGEX = Regex(
            "(?:TrxID|TxnId|TxnID|TxID|Trx\\s*ID|Txn\\s*ID|Transaction\\s*ID|Trans\\s*ID)\\s*[:#-]?\\s*([A-Z0-9]{6,20})\\b",
            RegexOption.IGNORE_CASE
        )

        fun isOfficialMfsSender(address: String): Boolean {
            val raw = address.trim()
            if (raw.isEmpty()) return false
            val digitsOnly = raw.replace(Regex("[\\s\\-()+]"), "")
            if (Regex("^\\d{7,}$").matches(digitsOnly) || Regex("^(?:\\+?88)?01\\d{9}$").matches(digitsOnly)) {
                return false
            }
            val normalized = raw.lowercase().replace(Regex("[^a-z0-9]"), "")
            return OFFICIAL_SENDERS.contains(normalized)
        }

        fun isPaymentSms(address: String, body: String): Boolean {
            if (!isOfficialMfsSender(address)) return false
            val clean = body.replace(Regex("\\s+"), " ").trim()
            if (clean.isEmpty()) return false
            if (OUTGOING_REGEXES.any { it.containsMatchIn(clean) }) return false
            if (!INCOMING_REGEXES.any { it.containsMatchIn(clean) }) return false
            return TRX_REGEX.containsMatchIn(clean)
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
