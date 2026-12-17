package online.bijliplay.sms

import android.Manifest
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.PowerManager
import android.provider.Settings
import android.widget.Button
import android.widget.CheckBox
import android.widget.EditText
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.app.ActivityCompat
import androidx.core.content.ContextCompat
import java.util.concurrent.Executors

class MainActivity : AppCompatActivity() {

    private val executor = Executors.newSingleThreadExecutor()

    private lateinit var txtStatus: TextView
    private lateinit var edtServerUrl: EditText
    private lateinit var edtEmail: EditText
    private lateinit var edtDeviceKey: EditText
    private lateinit var chkForwardAll: CheckBox
    private lateinit var btnConnect: Button
    private lateinit var btnToggleSync: Button
    private lateinit var btnTestSms: Button
    private lateinit var btnBattery: Button
    private lateinit var btnClearLogs: Button
    private lateinit var txtLogs: TextView

    private val logReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context?, intent: Intent?) {
            txtLogs.text = PrefsStore.getLogs(this@MainActivity)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_main)

        txtStatus = findViewById(R.id.txtStatus)
        edtServerUrl = findViewById(R.id.edtServerUrl)
        edtEmail = findViewById(R.id.edtEmail)
        edtDeviceKey = findViewById(R.id.edtDeviceKey)
        chkForwardAll = findViewById(R.id.chkForwardAll)
        btnConnect = findViewById(R.id.btnConnect)
        btnToggleSync = findViewById(R.id.btnToggleSync)
        btnTestSms = findViewById(R.id.btnTestSms)
        btnBattery = findViewById(R.id.btnBattery)
        btnClearLogs = findViewById(R.id.btnClearLogs)
        txtLogs = findViewById(R.id.txtLogs)

        edtServerUrl.setText(PrefsStore.getServerUrl(this))
        edtEmail.setText(PrefsStore.getEmail(this))
        edtDeviceKey.setText(PrefsStore.getDeviceKey(this))
        chkForwardAll.isChecked = PrefsStore.isForwardAll(this)
        txtLogs.text = PrefsStore.getLogs(this)

        requestRequiredPermissions()
        refreshSyncUi()

        btnConnect.setOnClickListener {
            saveInputs()
            PrefsStore.addLog(this, "Connecting to ${PrefsStore.getServerUrl(this)}...")
            btnConnect.isEnabled = false
            executor.execute {
                val res = ApiClient.connectDevice(this)
                runOnUiThread {
                    btnConnect.isEnabled = true
                    if (res.ok) {
                        PrefsStore.addLog(this, "CONNECTED! Device verified (UID: ${res.message})")
                        Toast.makeText(this, "Connected to BijliPay Server!", Toast.LENGTH_SHORT).show()
                    } else {
                        PrefsStore.addLog(this, "CONNECT FAILED: ${res.message}")
                        Toast.makeText(this, "Failed: ${res.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }

        btnToggleSync.setOnClickListener {
            saveInputs()
            val enable = !PrefsStore.isSyncEnabled(this)
            if (enable && !hasSmsPermission()) {
                requestRequiredPermissions()
                Toast.makeText(this, "Please grant SMS permission first", Toast.LENGTH_LONG).show()
                return@setOnClickListener
            }
            PrefsStore.setSyncEnabled(this, enable)
            if (enable) {
                SmsSyncService.start(this)
                PrefsStore.addLog(this, "Auto SMS Sync STARTED")
            } else {
                SmsSyncService.stop(this)
                PrefsStore.addLog(this, "Auto SMS Sync STOPPED")
            }
            refreshSyncUi()
        }

        btnTestSms.setOnClickListener {
            saveInputs()
            val sampleTrx = "TST" + (System.currentTimeMillis() % 1_000_000)
            val sampleMsg = "You have received Tk 100.00 from 01711000000. TrxID $sampleTrx."
            PrefsStore.addLog(this, "Sending test bKash SMS ($sampleTrx)...")
            btnTestSms.isEnabled = false
            executor.execute {
                val res = ApiClient.sendSmsWithRetry(this, "bKash", sampleMsg)
                runOnUiThread {
                    btnTestSms.isEnabled = true
                    if (res.ok) {
                        PrefsStore.addLog(this, "TEST SMS SENT: ${res.message}")
                        Toast.makeText(this, "Test SMS synced!", Toast.LENGTH_SHORT).show()
                    } else {
                        PrefsStore.addLog(this, "TEST FAILED: ${res.message}")
                        Toast.makeText(this, "Error: ${res.message}", Toast.LENGTH_LONG).show()
                    }
                }
            }
        }

        btnBattery.setOnClickListener {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
                    if (!pm.isIgnoringBatteryOptimizations(packageName)) {
                        val intent = Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                            data = Uri.parse("package:$packageName")
                        }
                        startActivity(intent)
                    } else {
                        Toast.makeText(this, "Background running is already unrestricted!", Toast.LENGTH_SHORT).show()
                    }
                } else {
                    Toast.makeText(this, "Background running is enabled on this Android version!", Toast.LENGTH_SHORT).show()
                }
            } catch (_: Exception) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS))
                }
            }
        }

        btnClearLogs.setOnClickListener {
            PrefsStore.clearLogs(this)
        }
    }

    override fun onResume() {
        super.onResume()
        val filter = IntentFilter(PrefsStore.ACTION_LOG_UPDATED)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            registerReceiver(logReceiver, filter, RECEIVER_NOT_EXPORTED)
        } else {
            @Suppress("DEPRECATION")
            registerReceiver(logReceiver, filter)
        }
        txtLogs.text = PrefsStore.getLogs(this)
    }

    override fun onPause() {
        super.onPause()
        try { unregisterReceiver(logReceiver) } catch (_: Exception) {}
    }

    private fun saveInputs() {
        PrefsStore.saveConfig(
            this,
            edtServerUrl.text.toString(),
            edtEmail.text.toString(),
            edtDeviceKey.text.toString(),
            chkForwardAll.isChecked
        )
    }

    private fun refreshSyncUi() {
        val running = PrefsStore.isSyncEnabled(this)
        if (running) {
            txtStatus.text = "Status: ACTIVE — Listening for Payment SMS"
            txtStatus.setTextColor(0xFF34D399.toInt())
            btnToggleSync.text = "Stop Sync"
            btnToggleSync.backgroundTintList = android.content.res.ColorStateList.valueOf(0xFFEF4444.toInt())
        } else {
            txtStatus.text = "Status: STOPPED"
            txtStatus.setTextColor(0xFF94A3B8.toInt())
            btnToggleSync.text = "Start Sync"
            btnToggleSync.backgroundTintList = android.content.res.ColorStateList.valueOf(0xFF10B981.toInt())
        }
    }

    private fun hasSmsPermission(): Boolean =
        ContextCompat.checkSelfPermission(this, Manifest.permission.RECEIVE_SMS) == PackageManager.PERMISSION_GRANTED

    private fun requestRequiredPermissions() {
        val perms = mutableListOf(Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            perms.add(Manifest.permission.POST_NOTIFICATIONS)
        }
        val missing = perms.filter {
            ContextCompat.checkSelfPermission(this, it) != PackageManager.PERMISSION_GRANTED
        }
        if (missing.isNotEmpty()) {
            ActivityCompat.requestPermissions(this, missing.toTypedArray(), 2001)
        }
    }
}
