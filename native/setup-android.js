// Run from repo root after `npx cap add android` and before the Gradle build
const fs = require('fs'), path = require('path');
// ================= अपना असली AdMob ID यहाँ डालें =================
// अभी Google के official TEST IDs हैं। Publish से पहले दोनों बदलें।
const ADMOB_APP_ID = 'ca-app-pub-3940256099942544~3347511713';          // App ID (इसमें ~ होता है)
const REWARDED_AD_UNIT_ID = 'ca-app-pub-3940256099942544/5224354917';   // Rewarded Ad Unit ID (इसमें / होता है)
// ==================================================================

const { execSync } = require('child_process');
// plugin का major version आपके Capacitor के major से मेल खाना चाहिए
const major = require(path.resolve('node_modules/@capacitor/core/package.json')).version.split('.')[0];
fs.writeFileSync('www/ads-config.js', `window.REWARDED_AD_UNIT_ID = '${REWARDED_AD_UNIT_ID}';\n`);
execSync(`npm install @capacitor-community/admob@${major}`, { stdio: 'inherit' });
execSync('npx cap sync android', { stdio: 'inherit' });

const dir = 'android/app/src/main/java/com/mandeep/financetracker';
fs.mkdirSync(dir, { recursive: true });
for (const f of ['Parser.java', 'PayListener.java', 'AutoTrackPlugin.java'])
  fs.copyFileSync(path.join(__dirname, f), path.join(dir, f));
fs.writeFileSync(dir + '/MainActivity.java', `package com.mandeep.financetracker;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
    registerPlugin(AutoTrackPlugin.class);
    }
}
`);
const mf = 'android/app/src/main/AndroidManifest.xml';
let x = fs.readFileSync(mf, 'utf8');
if (!x.includes('.PayListener')) {
  x = x.replace('</application>', `    <service android:name=".PayListener" android:exported="true"
            android:permission="android.permission.BIND_NOTIFICATION_LISTENER_SERVICE">
            <intent-filter><action android:name="android.service.notification.NotificationListenerService" /></intent-filter>
        </service>
    </application>`)
    .replace('</manifest>', '    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />\n</manifest>');
  fs.writeFileSync(mf, x);
}
x = fs.readFileSync(mf, 'utf8')
  .replace(/\s*<meta-data android:name="com\.google\.android\.gms\.ads\.APPLICATION_ID"[^>]*\/>/, '')
  .replace('</application>', `    <meta-data android:name="com.google.android.gms.ads.APPLICATION_ID" android:value="${ADMOB_APP_ID}" />
    </application>`);
if (!x.includes('android.permission.INTERNET'))
  x = x.replace('</manifest>', '    <uses-permission android:name="android.permission.INTERNET" />\n</manifest>');
fs.writeFileSync(mf, x);
// R8 (minify) fix: WorkDatabase_Impl (AdMob की WorkManager) का constructor न हटे, वरना ऐप खुलते ही crash होता है
fs.writeFileSync('android/app/autotrack-rules.pro', `-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keep class androidx.work.impl.** { *; }
-keep class com.mandeep.financetracker.** { *; }
`);
const gradle = 'android/app/build.gradle';
if (!fs.readFileSync(gradle, 'utf8').includes('autotrack-rules.pro'))
  fs.appendFileSync(gradle, "\nandroid { buildTypes { release { proguardFile 'autotrack-rules.pro' } } }\n");
console.log('AutoTrack + AdMob installed (keep rules added)');
