# BijliPay SMS — Native Android Auto-Sync App

Native Kotlin Android app that listens for incoming Bangladeshi MFS SMS (bKash, Nagad, Rocket, Upay, CellFin, Tap, OK Wallet, SureCash) and automatically forwards them to your BijliPay NestJS + Redis BullMQ server.

## Features
- Editable **Server API URL** (pre-filled with `https://api.bijliplay.online`)
- **Connect & Verify** (`POST /api/device-connect`)
- Persistent **Foreground Service** (`dataSync`) so Android OS keeps it alive in the background
- Auto-restarts after phone reboot (`BOOT_COMPLETED`)
- Reassembles multi-part long SMS messages cleanly
- 3x automatic retry on temporary network drops
- Built-in **Send Test SMS** button & **Live Sync Log** viewer

## Setup on Android Phone
1. Copy `bijlipay-sms.apk` to your Android phone and install it (allow "Install from unknown sources").
2. Open **BijliPay SMS** and grant **SMS** & **Notification** permissions.
3. Log in to `https://bijliplay.online/dashboard` → **Devices & SMS** → register a new device and copy its `deviceKey`.
4. Paste your **Merchant Email** & **Device Key** in the app, tap **Connect**, tap **Allow Background**, and tap **Start Sync**.
