package online.bijliplay.sms

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        if (intent.action == Intent.ACTION_BOOT_COMPLETED && PrefsStore.isSyncEnabled(context)) {
            PrefsStore.addLog(context, "Device rebooted -> restarting SMS Sync Service")
            SmsSyncService.start(context)
        }
    }
}
