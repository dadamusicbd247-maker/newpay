package online.bijliplay.sms

import android.content.Context
import android.content.Intent
import android.provider.Settings

object PrefsStore {
    private const val PREF_NAME = "bijlipay_sms_prefs_v2"
    const val SERVER_URL = "https://api.bijliplay.online"
    const val ACTION_STATE_CHANGED = "online.bijliplay.sms.STATE_CHANGED"

    private const val KEY_EMAIL = "user_email"
    private const val KEY_DEVICE_KEY = "device_key"
    private const val KEY_DEVICE_NAME = "device_name"
    private const val KEY_PAIRED = "is_paired"
    private const val KEY_SYNC_ENABLED = "sync_enabled"
    private const val KEY_DELETED_BY_ADMIN = "deleted_by_admin"
    private const val KEY_ADMIN_NOTICE = "admin_notice"
    private const val KEY_SYNCED_COUNT = "synced_count"
    private const val KEY_SYNCED_IDS = "synced_sms_ids"

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREF_NAME, Context.MODE_PRIVATE)

    fun getEmail(ctx: Context): String = prefs(ctx).getString(KEY_EMAIL, "") ?: ""
    fun getDeviceKey(ctx: Context): String = prefs(ctx).getString(KEY_DEVICE_KEY, "") ?: ""
    fun getDeviceName(ctx: Context): String = prefs(ctx).getString(KEY_DEVICE_NAME, "Paired Phone") ?: "Paired Phone"
    fun isPaired(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_PAIRED, false)
    fun isSyncEnabled(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_SYNC_ENABLED, false)
    fun isDeletedByAdmin(ctx: Context): Boolean = prefs(ctx).getBoolean(KEY_DELETED_BY_ADMIN, false)
    fun getAdminNotice(ctx: Context): String = prefs(ctx).getString(KEY_ADMIN_NOTICE, "") ?: ""
    fun getSyncedCount(ctx: Context): Int = prefs(ctx).getInt(KEY_SYNCED_COUNT, 0)

    fun savePairedDevice(ctx: Context, email: String, deviceKey: String, deviceName: String) {
        prefs(ctx).edit()
            .putString(KEY_EMAIL, email.trim())
            .putString(KEY_DEVICE_KEY, deviceKey.trim())
            .putString(KEY_DEVICE_NAME, deviceName.ifBlank { "Paired Phone" })
            .putBoolean(KEY_PAIRED, true)
            .putBoolean(KEY_SYNC_ENABLED, true)
            .putBoolean(KEY_DELETED_BY_ADMIN, false)
            .putString(KEY_ADMIN_NOTICE, "")
            .apply()
        notifyStateChanged(ctx)
    }

    fun setSyncEnabled(ctx: Context, enabled: Boolean) {
        prefs(ctx).edit().putBoolean(KEY_SYNC_ENABLED, enabled).apply()
        notifyStateChanged(ctx)
    }

    /** Called when Admin turns OFF the device -> unlocks app back to 2-field setup screen */
    fun unlockByAdminOff(ctx: Context, message: String) {
        prefs(ctx).edit()
            .putBoolean(KEY_PAIRED, false)
            .putBoolean(KEY_SYNC_ENABLED, false)
            .putBoolean(KEY_DELETED_BY_ADMIN, false)
            .putString(KEY_ADMIN_NOTICE, message)
            .apply()
        notifyStateChanged(ctx)
    }

    /** Called when Admin permanently DELETES the device -> app stops working */
    fun markDeletedByAdmin(ctx: Context, message: String) {
        prefs(ctx).edit()
            .putBoolean(KEY_SYNC_ENABLED, false)
            .putBoolean(KEY_DELETED_BY_ADMIN, true)
            .putString(KEY_ADMIN_NOTICE, message)
            .apply()
        notifyStateChanged(ctx)
    }

    fun incrementSyncedCount(ctx: Context) {
        val next = getSyncedCount(ctx) + 1
        prefs(ctx).edit().putInt(KEY_SYNCED_COUNT, next).apply()
        notifyStateChanged(ctx)
    }

    @Synchronized
    fun isSmsSynced(ctx: Context, smsKey: String): Boolean {
        val set = prefs(ctx).getStringSet(KEY_SYNCED_IDS, emptySet()) ?: emptySet()
        return set.contains(smsKey)
    }

    @Synchronized
    fun markSmsSynced(ctx: Context, smsKey: String) {
        val current = prefs(ctx).getStringSet(KEY_SYNCED_IDS, emptySet())?.toMutableSet() ?: mutableSetOf()
        current.add(smsKey)
        // Keep last 200 entries so SharedPreferences stays tiny
        val trimmed = if (current.size > 200) current.toList().takeLast(200).toSet() else current
        prefs(ctx).edit().putStringSet(KEY_SYNCED_IDS, trimmed).apply()
    }

    fun getDeviceId(ctx: Context): String {
        return Settings.Secure.getString(ctx.contentResolver, Settings.Secure.ANDROID_ID) ?: "android-device"
    }

    private fun notifyStateChanged(ctx: Context) {
        ctx.sendBroadcast(Intent(ACTION_STATE_CHANGED).setPackage(ctx.packageName))
    }
}
