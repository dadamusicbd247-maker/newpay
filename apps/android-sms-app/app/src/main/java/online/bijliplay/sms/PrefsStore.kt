package online.bijliplay.sms

import android.content.Context
import android.content.Intent
import android.provider.Settings
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object PrefsStore {
    private const val PREF_NAME = "bijlipay_sms_prefs"
    const val ACTION_LOG_UPDATED = "online.bijliplay.sms.LOG_UPDATED"

    private const val KEY_SERVER_URL = "server_url"
    private const val KEY_EMAIL = "user_email"
    private const val KEY_DEVICE_KEY = "device_key"
    private const val KEY_SYNC_ENABLED = "sync_enabled"
    private const val KEY_FORWARD_ALL = "forward_all"
    private const val KEY_LOGS = "sync_logs"

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    fun getServerUrl(ctx: Context): String =
        prefs(ctx).getString(KEY_SERVER_URL, "https://api.bijliplay.online") ?: "https://api.bijliplay.online"

    fun getEmail(ctx: Context): String =
        prefs(ctx).getString(KEY_EMAIL, "demo@sorolpay.com") ?: ""

    fun getDeviceKey(ctx: Context): String =
        prefs(ctx).getString(KEY_DEVICE_KEY, "demo_device_key_123456") ?: ""

    fun isSyncEnabled(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_SYNC_ENABLED, false)

    fun isForwardAll(ctx: Context): Boolean =
        prefs(ctx).getBoolean(KEY_FORWARD_ALL, false)

    fun saveConfig(ctx: Context, serverUrl: String, email: String, deviceKey: String, forwardAll: Boolean) {
        prefs(ctx).edit()
            .putString(KEY_SERVER_URL, serverUrl.trim().trimEnd('/'))
            .putString(KEY_EMAIL, email.trim())
            .putString(KEY_DEVICE_KEY, deviceKey.trim())
            .putBoolean(KEY_FORWARD_ALL, forwardAll)
            .apply()
    }

    fun setSyncEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_SYNC_ENABLED, enabled).apply()
    }

    fun getDeviceId(ctx: Context): String {
        return Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ANDROID_ID) ?: "android-device"
    }

    fun addLog(ctx: Context, line: String) {
        val ts = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())
        val current = prefs(ctx).getString(KEY_LOGS, "") ?: ""
        val lines = mutableListOf("[$ts] $line")
        if (current.isNotBlank()) {
            lines.addAll(current.split("\n").take(39))
        }
        prefs(ctx).edit().putString(KEY_LOGS, lines.joinToString("\n")).apply()
        ctx.sendBroadcast(Intent(ACTION_LOG_UPDATED).setPackage(ctx.packageName))
    }

    fun getLogs(ctx: Context): String =
        prefs(ctx).getString(KEY_LOGS, "Ready. Configure Email & Device Key, then tap Connect.") ?: ""

    fun clearLogs(ctx: Context) {
        prefs(ctx).edit().putString(KEY_LOGS, "").apply()
        ctx.sendBroadcast(Intent(ACTION_LOG_UPDATED).setPackage(ctx.packageName))
    }
}
