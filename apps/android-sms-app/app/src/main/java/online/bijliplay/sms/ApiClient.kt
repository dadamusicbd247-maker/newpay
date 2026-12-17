package online.bijliplay.sms

import android.content.Context
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL

data class ApiResponse(val ok: Boolean, val status: String, val message: String, val raw: String)

object ApiClient {
    private fun postJson(urlStr: String, body: JSONObject): ApiResponse {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL(urlStr)
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 12_000
                readTimeout = 15_000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=UTF-8")
                setRequestProperty("Accept", "application/json")
                setRequestProperty("User-Agent", "BijliPay-SMS-Android/2.0")
            }

            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { writer ->
                writer.write(body.toString())
                writer.flush()
            }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val raw = stream?.let { BufferedReader(InputStreamReader(it)).readText() } ?: ""

            val json = try { JSONObject(raw) } catch (_: Exception) { JSONObject() }
            val status = json.optString("status", "")
            val msg = json.optString("message", if (raw.isNotBlank()) raw.take(120) else "HTTP $code")
            val ok = code in 200..299 && (status == "1" || status.equals("true", true))
            ApiResponse(ok, status, msg, raw)
        } catch (e: Exception) {
            ApiResponse(false, "0", e.message ?: "Network error", "")
        } finally {
            conn?.disconnect()
        }
    }

    fun connectDevice(ctx: Context): ApiResponse {
        val baseUrl = PrefsStore.getServerUrl(ctx)
        val payload = JSONObject().apply {
            put("user_email", PrefsStore.getEmail(ctx))
            put("device_key", PrefsStore.getDeviceKey(ctx))
            put("device_ip", PrefsStore.getDeviceId(ctx))
        }
        return postJson("$baseUrl/api/device-connect", payload)
    }

    fun sendSmsWithRetry(ctx: Context, address: String, message: String): ApiResponse {
        val baseUrl = PrefsStore.getServerUrl(ctx)
        val payload = JSONObject().apply {
            put("user_email", PrefsStore.getEmail(ctx))
            put("device_key", PrefsStore.getDeviceKey(ctx))
            put("device_ip", PrefsStore.getDeviceId(ctx))
            put("address", address)
            put("message", message)
        }

        var last = ApiResponse(false, "0", "Not sent", "")
        for (attempt in 1..3) {
            last = postJson("$baseUrl/api/add-data", payload)
            if (last.ok) return last
            if (attempt < 3) {
                try { Thread.sleep(attempt * 2000L) } catch (_: InterruptedException) {}
            }
        }
        return last
    }
}
