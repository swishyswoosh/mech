# R2D2 Control for Android

R2D2 Control runs on Android 8 or newer. The standalone APK
works offline and connects directly to the droid over Bluetooth.

## Install and connect

Download the signed [R2D2 Control 0.1.0 APK](https://github.com/swishyswoosh/mech/releases/download/android-v0.1.0/mech-android-0.1.0.apk).

Open the APK on the phone, allow installation from your file manager when
Android asks, and complete the installation prompt. Stop any activity before
installing an update, since the app will restart.

Before connecting, disconnect the droid from any other controller. Open the app,
grant its Bluetooth permissions and choose **Find** on the discovery screen,
then select your droid. Next time, choose its entry under **Saved droids** to
reconnect. To change the displayed name after connecting, choose **Rename**,
enter a name and select **Save name**.

## Using the controller

Open **Cockpit** to drive. For quick
access to a sound, find and select it in **Sounds**, choose **1** under
**COCKPIT BUTTON** and select **Save to cockpit button 1**. You can then play
that sound from the first cockpit button while driving.

Open **Protocols → Open protocols** to build sequences of actions. To save a
lighting combination for later, open **Lights → Presets → New preset**, enter
a name and choose **Save preset**.

Switching to another app stops the current activity while keeping Bluetooth
connected. If a wheel stop fails, driving stays disabled until it succeeds;
the other controls remain available.

Change theme and input preferences in **Settings**, then choose **Save
preferences**. You can also enable **Depot** there to access diagnostics and
battery profiling.

For source builds, see [Android build instructions](../CONTRIBUTING.md#android-builds).

To include a local launch greeting in a source build, add
`-PstartupSound=/path/to/greeting.ogg` to the Gradle build command. Use a short
Ogg Opus or Vorbis clip. It plays once per fresh app launch through the phone at
50% of the current media volume, respects silent mode, and stops when the app is backgrounded.
Builds without this option have no launch sound.
