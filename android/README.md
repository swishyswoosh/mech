# Android controller

Mech runs on Android 8 or newer, including the Galaxy S9. The standalone APK
works offline and connects directly to the droid over Bluetooth.

## Install and connect

Download the signed [Mech 0.1.1 APK](https://github.com/swishyswoosh/mech/releases/download/android-v0.1.1/mech-android-0.1.1.apk)
from the [Android release](https://github.com/swishyswoosh/mech/releases/tag/android-v0.1.1).
The release includes a SHA-256 checksum for verifying the download.

The next version uses package ID `app.droid.mech`. Android installs it separately
from version 0.1.1, so saved settings from the old app do not carry over.

Open the APK on the phone, allow installation from your file manager when
Android asks, and complete the installation prompt. If you are upgrading,
stop any current activity first; installing an update restarts Mech and
interrupts its Bluetooth connection.

This is the first GitHub APK signed with Mech's release key. If an existing
development or F-Droid build uses a different signing key, Android cannot
install this APK over it. Uninstalling the old app removes its locally saved
settings, presets and battery history. Later GitHub releases signed with the
same release key can update this APK in place.

Before connecting, disconnect the droid from any other controller. Open Mech,
grant its Bluetooth permissions and choose **Find** on the discovery screen,
then select your droid. Next time, choose its entry under **Saved droids** to
reconnect. To change the displayed name after connecting, choose **Rename**,
enter a name and select **Save name**.

## Using the controller

Open **Drive** from the home screen to use the landscape cockpit. For quick
access to a sound, find and select it in **Sounds**, choose **1** under
**COCKPIT BUTTON** and select **Save to cockpit button 1**. You can then play
that sound from the first cockpit button while driving.

Open **Experiences → Protocols** to build sequences of actions. To save a
lighting combination for later, open **Lights → Presets → New preset**, enter
a name and choose **Save preset**.

If you switch to another app, Mech stops the activity and keeps Bluetooth
connected. When you return, wait for stopping to finish before using the
controls again. If a wheel stop fails, Mech displays an error and blocks driving
until the stop succeeds. Other controls remain available.

Change theme and input preferences in **Settings**, then choose **Save
preferences**. You can also enable **Depot** there to access diagnostics and
battery profiling.

## Build an APK

To build the app yourself, install:

- Node.js 24 or newer, JDK 21 or newer, and a JDK 17 toolchain.
- Android SDK Platforms 37.0 and 37.2, Build Tools 36.0.0 and 37.0.0,
  Platform Tools, NDK 27.1.12297006 and CMake 3.22.1.

Set `JAVA_HOME` and `ANDROID_HOME` to your Java and Android SDK installations.

After [cloning Mech](https://github.com/swishyswoosh/mech#install), run these
commands from its `android` directory:

```sh
npm ci
./gradlew :app:assembleOffline --no-daemon --console=plain
```

The APK is written to `app/build/outputs/apk/offline/app-offline.apk`. This build
uses a development signing key. See [contributor guidance](../CONTRIBUTING.md)
for compatibility requirements and tests.

To install your build over USB, enable USB debugging and authorize the computer
on the phone, then run:

```sh
adb devices
adb install -r app/build/outputs/apk/offline/app-offline.apk
adb shell am start -n app.droid.mech/.MainActivity
```

Use `adb -s SERIAL` to select a device if more than one is attached.

## Unsigned release

For a release without a development signature, run from `android`:

```sh
npm ci
./gradlew :app:assembleRelease --no-daemon --console=plain
```

The output is `app/build/outputs/apk/release/app-release-unsigned.apk`. It includes
the controller bundle and license notices, disables debugging and requires no
Internet permission. Release assembly also runs Android lint.

The unsigned APK must be signed before installation. F-Droid builds from source
and applies its own signing key. An F-Droid build cannot replace an installed
APK signed with a different key.

The [F-Droid build recipe](fdroid/metadata/app.droid.mech.yml) and
[store listing](../fastlane/metadata/android/en-US/) accompany the source. Mech
is not yet listed on F-Droid.
