#!/usr/bin/env bash
# Installs the release APK on the emulator, opens it, and keeps the crash log.
set -x
OUT=/tmp/smoke; mkdir -p $OUT
APK=android/app/build/outputs/apk/release/app-release.apk
PKG=$(node -p "require('./app.json').expo.android.package")
adb logcat -c
adb install -r "$APK" > $OUT/install.txt 2>&1
adb shell monkey -p "$PKG" -c android.intent.category.LAUNCHER 1
sleep 40
adb shell pidof "$PKG" > $OUT/pid.txt 2>&1 || echo "NOT RUNNING" > $OUT/pid.txt
adb exec-out screencap -p > $OUT/screen.png
adb logcat -d > $OUT/logcat-full.txt
grep -E "AndroidRuntime|FATAL|ReactNativeJS|ReactNative|hermes|Hermes|libc  |DEBUG   |Exception|Error" $OUT/logcat-full.txt | head -400 > $OUT/logcat-errors.txt
exit 0
