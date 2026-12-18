package online.bijliplay.sms

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class ApiResponse(
    val ok: Boolean,
    val status: String,
    val code: String,
    val message: String,
    val deviceName: String = "",
)

object ApiClient {
    private fun postJson(path: String, body: JSONObject): ApiResponse {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("${PrefsStore.SERVER_URL}$path")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12_000
                readTimeout = 15_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "BijliPay-SMS-Android/2.1")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(body.toString())
                writer.flush()
            }

            val httpCode = conn.responseCode
            val stream = if (httpCode in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.let { BufferedReader(InputStreamReader(it)).readText() } ?: ""

            val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            val status = json.optString("status", "")
            val code = json.optString("code", "")
            val msg = json.optString("message", if (raw.isNotBlank()) raw.take(120) else "HTTP $httpCode")
            val devName = json.optString("deviceName", "")
            val ok = httpCode in 200..299 && (status == "1" || status.equals("true", true))
            ApiResponse(ok, status, code, msg, devName)
        } catch (e: Exception) {
            ApiResponse(false, "0", "NETWORK_ERROR", e.message ?: "Network error")
        } finally {
            conn?.disconnect()
        }
    }

    fun connectWithCredentials(ctx: Context, email: String, deviceKey: String): ApiResponse {
        val payload = JSONObject().apply {
            put("user_email", email.trim())
            put("device_key", deviceKey.trim())
            put("device_ip", PrefsStore.getDeviceId(ctx))
        }
        return postJson("/api/device-connect", payload)
    }

    fun connectSaved(ctx: Context): ApiResponse {
        return connectWithCredentials(ctx, PrefsStore.getEmail(ctx), PrefsStore.getDeviceKey(ctx))
    }

    fun disconnectSaved(ctx: Context): ApiResponse {
        val payload = JSONObject().apply {
            put("user_email", PrefsStore.getEmail(ctx))
            put("device_key", PrefsStore.getDeviceKey(ctx))
        }
        return postJson("/api/device-disconnect", payload)
    }

    fun heartbeat(ctx: Context, isConnected: Boolean): ApiResponse {
        val payload = JSONObject().apply {
            put("user_email", PrefsStore.getEmail(ctx))
            put("device_key", PrefsStore.getDeviceKey(ctx))
            put("device_ip", PrefsStore.getDeviceId(ctx))
            put("is_connected", isConnected)
        }
        return postJson("/api/device-heartbeat", payload)
    }

    fun sendSmsWithRetry(ctx: Context, address: String, message: String): ApiResponse {
        val payload = JSONObject().apply {
            put("user_email", PrefsStore.getEmail(ctx))
            put("device_key", PrefsStore.getDeviceKey(ctx))
            put("device_ip", PrefsStore.getDeviceId(ctx))
            put("address", address)
            put("message", message)
        }

        var last = ApiResponse(false, "0", "NOT_SENT", "Not sent")
        for (attempt in 1..3) {
            last = postJson("/api/add-data", payload)
            if (last.ok ||
                last.code == "ADMIN_DISABLED" ||
                last.code == "DEVICE_DELETED" ||
                last.code == "UNOFFICIAL_SENDER" ||
                last.code == "NOT_INCOMING_CREDIT" ||
                last.code == "INVALID_MFS_SMS"
            ) return last
            if (attempt < 3) {
                try { Thread.sleep(attempt * 2000L) } catch (_: InterruptedException) {}
            }
        }
        return last
    }
}
