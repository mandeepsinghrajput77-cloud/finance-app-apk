// Run from repo root after `npx cap add android` and before the Gradle build
const fs = require('fs'), path = require('path');
const { execSync } = require('child_process');

// ================= Start.io (StartApp) settings =================
const STARTIO_APP_ID = '211911785';   // Start.io portal App ID
// true = Start.io TEST ads (safe for development). Publish karne se pehle false kar dein.
const STARTIO_TEST_MODE = false;
// ================================================================

fs.writeFileSync('www/ads-config.js', `window.STARTIO_TEST = ${STARTIO_TEST_MODE};\n`);
// purana AdMob plugin hata do (agar install ho)
if (fs.existsSync('node_modules/@capacitor-community/admob'))
  execSync('npm uninstall @capacitor-community/admob', { stdio: 'inherit' });
execSync('npx cap sync android', { stdio: 'inherit' });

const dir = 'android/app/src/main/java/com/mandeep/financetracker';
fs.mkdirSync(dir, { recursive: true });
for (const f of ['Parser.java', 'PayListener.java', 'AutoTrackPlugin.java', 'StartIoPlugin.java'])
  fs.copyFileSync(path.join(__dirname, f), path.join(dir, f));
fs.writeFileSync(dir + '/MainActivity.java', `package com.mandeep.financetracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(AutoTrackPlugin.class);
        registerPlugin(StartIoPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
`);

// notification icon (launcher icon as small icon can fail) + keep it from resource shrinking
const res = 'android/app/src/main/res';
fs.mkdirSync(res + '/drawable', { recursive: true });
fs.mkdirSync(res + '/raw', { recursive: true });
fs.writeFileSync(res + '/drawable/ic_stat_finance.xml', `<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp" android:height="24dp" android:viewportWidth="24" android:viewportHeight="24">
    <path android:fillColor="#FFFFFFFF" android:pathData="M21,18v1c0,1.1 -0.9,2 -2,2H5c-1.11,0 -2,-0.9 -2,-2V5c0,-1.1 0.89,-2 2,-2h14c1.1,0 2,0.9 2,2v1h-9c-1.11,0 -2,0.9 -2,2v8c0,1.1 0.89,2 2,2h9zM12,16h10V8H12v8zM16,13.5c-0.83,0 -1.5,-0.67 -1.5,-1.5s0.67,-1.5 1.5,-1.5 1.5,0.67 1.5,1.5 -0.67,1.5 -1.5,1.5z"/>
</vector>
`);
fs.writeFileSync(res + '/raw/keep_autotrack.xml', `<?xml version="1.0" encoding="utf-8"?>
<resources xmlns:tools="http://schemas.android.com/tools" tools:keep="@drawable/ic_stat_finance" />
`);

// manifest
const mf = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(mf, 'utf8');
if (!x.includes('.PayListener'))
  x = x.replace('</application>', `    <service android:name=".PayListener" android:exported="true"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
        </service>
    </application>`);
// purana AdMob / Start.io meta-data hatao, phir naya likho
x = x.replace(/\s*<meta-data android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*\/>/g, '')
     .replace(/\s*<meta-data android:name="com\.startapp\.sdk\.[A-Z_]+"[^>]*\/>/g, '')
     .replace('</application>', `    <meta-data android:name="com.startapp.sdk.APPLICATION_ID" android:value="${STARTIO_APP_ID}" />
        <meta-data android:name="com.startapp.sdk.RETURN_ADS_ENABLED" android:value="false" />
        <meta-data android:name="com.startapp.sdk.SPLASH_ENABLED" android:value="false" />
    </application>`);
for (const perm of ['android.permission.INTERNET', 'android.permission.POST_NOTIFICATIONS', 'com.google.android.gms.permission.AD_ID'])
  if (!x.includes(perm)) x = x.replace('</manifest>', `    <uses-permission android:name="${perm}" />\n</manifest>`);
fs.writeFileSync(mf, x);

// R8 keep rules (WorkManager constructor + Start.io)
fs.writeFileSync('android/app/autotrack-rules.pro', `-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.** { *; }
-keep class com.mandeep.financetracker.** { *; }
-keep class com.startapp.** { *; }
-keep class com.truenet.** { *; }
-keepattributes Exceptions, InnerClasses, Signature, Deprecated, SourceFile, LineNumberTable, *Annotation*, EnclosingMethod
-dontwarn android.webkit.JavascriptInterface
-dontwarn com.startapp.**
-dontwarn org.jetbrains.annotations.**
`);
const gradle = 'android/app/build.gradle';
let g = fs.readFileSync(gradle, 'utf8');
if (!g.includes('autotrack-rules.pro'))
  g += "\nandroid { buildTypes { release { proguardFile 'autotrack-rules.pro' } } }\n";
if (!g.includes('com.startapp:inapp-sdk'))
  g += "\ndependencies { implementation 'com.startapp:inapp-sdk:5.+' }\n";
fs.writeFileSync(gradle, g);
console.log('AutoTrack + Start.io installed');
