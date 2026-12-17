plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "online.bijliplay.sms"
    compileSdk = 34

    defaultConfig {
        applicationId = "online.bijliplay.sms"
        minSdk = 21
        targetSdk = 34
        versionCode = 2
        versionName = "2.0.1"
    }

    signingConfigs {
        create("release") {
            storeFile = file("bijlipay-release.jks")
            storePassword = "BijliPayKeystore2026!"
            keyAlias = "bijlipay"
            keyPassword = "BijliPayKeystore2026!"
            enableV1Signing = true
            enableV2Signing = true
            enableV3Signing = true
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            signingConfig = signingConfigs.getByName("release")
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
}
