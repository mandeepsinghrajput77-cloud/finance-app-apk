# Finance Tracker – feature update

Replace these files in your repo (same paths):
- www/index.html        (all 7 features)
- www/privacy.html      (wording updated: IndexedDB, optional PIN)
- tailwind.config.js    (only if yours does not already define the `primary` and `expense` colours)

For Android backup/CSV saving (the plain <a download> trick does not work in the Android WebView):

    npm ls @capacitor/core                      # note the major version, e.g. 8.x
    npm install @capacitor/filesystem@8 @capacitor/share@8   # use YOUR major version
    npx cap sync android

Commit package.json + package-lock.json together.

Before publishing an update to a store: raise versionCode (and versionName) in android/app/build.gradle,
and sign with the SAME release-key.jks as before.
