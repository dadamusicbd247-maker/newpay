package online.bijliplay.sms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private val executor = Executors.newSingleThreadExecutor()
    private var busy = false

    private lateinit var txtHeaderBadge: TextView
    private lateinit var layoutSetup: LinearLayout
    private lateinit var txtSetupError: TextView
    private lateinit var edtEmail: EditText
    private lateinit var edtDeviceKey: EditText
    private lateinit var btnConnect: Button

    private lateinit var layoutVpn: LinearLayout
    private lateinit var txtVpnStatusPill: TextView
    private lateinit var vpnOuterRing: FrameLayout
    private lateinit var vpnInnerCircle: LinearLayout
    private lateinit var imgVpnPower: ImageView
    private lateinit var txtVpnAction: TextView
    private lateinit var txtVpnHeadline: TextView
    private lateinit var txtVpnSubtitle: TextView
    private lateinit var txtDeviceName: TextView
    private lateinit var txtSyncedCount: TextView
    private lateinit var btnBattery: Button

    private val stateReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            renderUi()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        txtHeaderBadge = findViewById(R.id.txtHeaderBadge)
        layoutSetup = findViewById(R.id.layoutSetup)
        txtSetupError = findViewById(R.id.txtSetupError)
        edtEmail = findViewById(R.id.edtEmail)
        edtDeviceKey = findViewById(R.id.edtDeviceKey)
        btnConnect = findViewById(R.id.btnConnect)

        layoutVpn = findViewById(R.id.layoutVpn)
        txtVpnStatusPill = findViewById(R.id.txtVpnStatusPill)
        vpnOuterRing = findViewById(R.id.vpnOuterRing)
        vpnInnerCircle = findViewById(R.id.vpnInnerCircle)
        imgVpnPower = findViewById(R.id.imgVpnPower)
        txtVpnAction = findViewById(R.id.txtVpnAction)
        txtVpnHeadline = findViewById(R.id.txtVpnHeadline)
        txtVpnSubtitle = findViewById(R.id.txtVpnSubtitle)
        txtDeviceName = findViewById(R.id.txtDeviceName)
        txtSyncedCount = findViewById(R.id.txtSyncedCount)
        btnBattery = findViewById(R.id.btnBattery)

        requestRequiredPermissions()
        renderUi()

        btnConnect.setOnClickListener {
            handleInitialConnect()
        }

        vpnOuterRing.setOnClickListener {
            handleVpnToggle()
        }

        btnBattery.setOnClickListener {
            openBatterySettings()
        }
    }

    override fun onResume() {
        super.onResume()
        val filter = IntentFilter(PrefsStore.ACTION_STATE_CHANGED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(stateReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(stateReceiver, filter)
        }
        renderUi()
        if (PrefsStore.isPaired(this) && !PrefsStore.isDeletedByAdmin(this)) {
            if (PrefsStore.isSyncEnabled(this)) {
                SmsSyncService.start(this)
            }
            syncServerStateQuietly()
        }
    }

    override fun onPause() {
        super.onPause()
        try { unregisterReceiver(stateReceiver) } catch (_: Exception) {}
    }

    private fun handleInitialConnect() {
        if (busy) return
        val email = edtEmail.text.toString().trim()
        val key = edtDeviceKey.text.toString().trim()
        if (email.isEmpty() || key.isEmpty()) {
            showSetupError("Please enter both Merchant Email and Device Key.")
            return
        }
        if (!hasSmsPermission()) {
            requestRequiredPermissions()
            Toast.makeText(this, "Please allow SMS permission to connect", Toast.LENGTH_LONG).show()
            return
        }

        busy = true
        btnConnect.isEnabled = false
        btnConnect.text = "Connecting..."
        txtSetupError.visibility = View.GONE

        executor.execute {
            val res = ApiClient.connectWithCredentials(this, email, key)
            runOnUiThread {
                busy = false
                btnConnect.isEnabled = true
                btnConnect.text = "Connect Device"
                if (res.ok) {
                    PrefsStore.savePairedDevice(this, email, key, res.deviceName)
                    SmsSyncService.start(this)
                    Toast.makeText(this, "Connected Successfully!", Toast.LENGTH_SHORT).show()
                    renderUi()
                } else {
                    showSetupError(res.message)
                }
            }
        }
    }

    private fun handleVpnToggle() {
        if (busy) return
        if (PrefsStore.isDeletedByAdmin(this)) {
            Toast.makeText(this, "Device was deleted by Admin.", Toast.LENGTH_LONG).show()
            return
        }

        val turningOn = !PrefsStore.isSyncEnabled(this)
        if (turningOn && !hasSmsPermission()) {
            requestRequiredPermissions()
            Toast.makeText(this, "Please grant SMS permission first", Toast.LENGTH_LONG).show()
            return
        }

        busy = true
        txtVpnAction.text = "..."
        executor.execute {
            val res = if (turningOn) {
                ApiClient.connectSaved(this)
            } else {
                ApiClient.disconnectSaved(this)
            }
            runOnUiThread {
                busy = false
                when {
                    res.code == "ADMIN_DISABLED" -> {
                        SmsSyncService.stop(this)
                        PrefsStore.unlockByAdminOff(this, "Device turned OFF by Admin. Re-enter Email & Device Key when enabled.")
                        Toast.makeText(this, "Turned OFF by Admin", Toast.LENGTH_LONG).show()
                    }
                    res.code == "DEVICE_DELETED" -> {
                        SmsSyncService.stop(this)
                        PrefsStore.markDeletedByAdmin(this, "Device deleted by Admin. App is permanently stopped.")
                        Toast.makeText(this, "Device deleted by Admin", Toast.LENGTH_LONG).show()
                    }
                    turningOn && res.ok -> {
                        PrefsStore.setSyncEnabled(this, true)
                        SmsSyncService.start(this)
                        Toast.makeText(this, "Connected!", Toast.LENGTH_SHORT).show()
                    }
                    !turningOn -> {
                        PrefsStore.setSyncEnabled(this, false)
                        SmsSyncService.stop(this)
                        Toast.makeText(this, "Disconnected", Toast.LENGTH_SHORT).show()
                    }
                    else -> {
                        Toast.makeText(this, res.message, Toast.LENGTH_LONG).show()
                    }
                }
                renderUi()
            }
        }
    }

    private fun syncServerStateQuietly() {
        val currentlyOn = PrefsStore.isSyncEnabled(this)
        executor.execute {
            val res = ApiClient.heartbeat(this, currentlyOn)
            runOnUiThread {
                if (res.code == "ADMIN_DISABLED") {
                    SmsSyncService.stop(this)
                    PrefsStore.unlockByAdminOff(this, "Device turned OFF by Admin. Re-enter Email & Device Key when enabled.")
                    renderUi()
                } else if (res.code == "DEVICE_DELETED") {
                    SmsSyncService.stop(this)
                    PrefsStore.markDeletedByAdmin(this, "Device deleted by Admin. App is permanently stopped.")
                    renderUi()
                }
            }
        }
    }

    private fun renderUi() {
        val paired = PrefsStore.isPaired(this)
        val deleted = PrefsStore.isDeletedByAdmin(this)
        val on = PrefsStore.isSyncEnabled(this)
        val notice = PrefsStore.getAdminNotice(this)

        if (!paired && !deleted) {
            layoutSetup.visibility = View.VISIBLE
            layoutVpn.visibility = View.GONE
            txtHeaderBadge.text = "SETUP"
            txtHeaderBadge.setBackgroundResource(R.drawable.bg_pill_slate)
            txtHeaderBadge.setTextColor(Color.parseColor("#475569"))

            if (notice.isNotBlank()) {
                showSetupError(notice)
            }
            return
        }

        layoutSetup.visibility = View.GONE
        layoutVpn.visibility = View.VISIBLE
        txtDeviceName.text = PrefsStore.getDeviceName(this)
        txtSyncedCount.text = PrefsStore.getSyncedCount(this).toString()

        if (deleted) {
            txtHeaderBadge.text = "DELETED"
            txtHeaderBadge.setBackgroundResource(R.drawable.bg_pill_red)
            txtHeaderBadge.setTextColor(Color.parseColor("#B91C1C"))

            txtVpnStatusPill.text = "✕ DELETED BY ADMIN"
            txtVpnStatusPill.setBackgroundResource(R.drawable.bg_pill_red)
            txtVpnStatusPill.setTextColor(Color.parseColor("#B91C1C"))

            vpnOuterRing.isEnabled = false
            vpnOuterRing.setBackgroundResource(R.drawable.bg_vpn_ring_off)
            vpnInnerCircle.setBackgroundResource(R.drawable.bg_vpn_circle_deleted)
            imgVpnPower.setImageResource(R.drawable.ic_power_slate)
            txtVpnAction.text = "LOCKED"
            txtVpnAction.setTextColor(Color.parseColor("#B91C1C"))
            txtVpnHeadline.text = "Device Disabled"
            txtVpnSubtitle.text = "This device was deleted by the Admin and can no longer connect."
            btnBattery.visibility = View.GONE
            return
        }

        vpnOuterRing.isEnabled = true
        if (on) {
            txtHeaderBadge.text = "ONLINE"
            txtHeaderBadge.setBackgroundResource(R.drawable.bg_pill_green)
            txtHeaderBadge.setTextColor(Color.parseColor("#047857"))

            txtVpnStatusPill.text = "● CONNECTED"
            txtVpnStatusPill.setBackgroundResource(R.drawable.bg_pill_green)
            txtVpnStatusPill.setTextColor(Color.parseColor("#047857"))

            vpnOuterRing.setBackgroundResource(R.drawable.bg_vpn_ring_on)
            vpnInnerCircle.setBackgroundResource(R.drawable.bg_vpn_circle_on)
            imgVpnPower.setImageResource(R.drawable.ic_power_white)
            txtVpnAction.text = "ON"
            txtVpnAction.setTextColor(Color.parseColor("#FFFFFF"))
            txtVpnHeadline.text = "Connected Successfully"
            txtVpnSubtitle.text = "Auto SMS forwarding is active. Tap button to disconnect."
        } else {
            txtHeaderBadge.text = "OFFLINE"
            txtHeaderBadge.setBackgroundResource(R.drawable.bg_pill_slate)
            txtHeaderBadge.setTextColor(Color.parseColor("#475569"))

            txtVpnStatusPill.text = "○ DISCONNECTED"
            txtVpnStatusPill.setBackgroundResource(R.drawable.bg_pill_slate)
            txtVpnStatusPill.setTextColor(Color.parseColor("#475569"))

            vpnOuterRing.setBackgroundResource(R.drawable.bg_vpn_ring_off)
            vpnInnerCircle.setBackgroundResource(R.drawable.bg_vpn_circle_off)
            imgVpnPower.setImageResource(R.drawable.ic_power_slate)
            txtVpnAction.text = "OFF"
            txtVpnAction.setTextColor(Color.parseColor("#475569"))
            txtVpnHeadline.text = "Disconnected"
            txtVpnSubtitle.text = "Tap the power button to reconnect SMS forwarding."
        }

        btnBattery.visibility = if (needsBatteryExemption()) View.VISIBLE else View.GONE
    }

    private fun showSetupError(msg: String) {
        txtSetupError.text = msg
        txtSetupError.visibility = View.VISIBLE
    }

    private fun needsBatteryExemption(): Boolean {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return false
        val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
        return !pm.isIgnoringBatteryOptimizations(packageName)
    }

    private fun openBatterySettings() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                    data = Uri.parse("package:$packageName")
                }
                startActivity(intent)
            }
        } catch (_: Exception) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
            }
        }
    }

    private fun hasSmsPermission(): Boolean {
        return ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.READ_SMS) == PackageManager.PERMISSION_GRANTED
    }

    private fun requestRequiredPermissions() {
        val perms = mutableListOf(
            Manifest.permission.RECEIVE_SMS,
            Manifest.permission.READ_SMS
        )
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = perms.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), 101)
        }
    }
}
