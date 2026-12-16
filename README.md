# Mech

Mech lets you drive Sphero R2-D2, play its built-in sounds, change its lights and
combine actions into sequences.

## Screenshots

Scroll horizontally to browse. Select an image to open the full-size capture.

<pre><a href="docs/screenshots/discover-light.png"><img width="520" src="docs/screenshots/discover-light.png" alt="Discover screen with radar and saved droids in light mode"></a> <a href="docs/screenshots/home-dark.png"><img width="520" src="docs/screenshots/home-dark.png" alt="Home screen in dark mode"></a> <a href="docs/screenshots/cockpit-light.png"><img width="520" src="docs/screenshots/cockpit-light.png" alt="Cockpit with joystick, dome dial and soundboard in light mode"></a> <a href="docs/screenshots/lights-dark.png"><img width="520" src="docs/screenshots/lights-dark.png" alt="Lights panel with color wheel and RGB sliders in dark mode"></a> <a href="docs/screenshots/dome-light.png"><img width="520" src="docs/screenshots/dome-light.png" alt="Dome controller with position slider and dome schematic in light mode"></a></pre>

## Install

<a href="https://apps.obtainium.imranr.dev/redirect?r=obtainium://app/%7B%22id%22%3A%22app.droid.mech%22%2C%22url%22%3A%22https%3A%2F%2Fgithub.com%2Fswishyswoosh%2Fmech%22%2C%22author%22%3A%22swishyswoosh%22%2C%22name%22%3A%22R2D2%20Control%22%2C%22additionalSettings%22%3A%22%7B%5C%22filterReleaseTitlesByRegEx%5C%22%3A%5C%22%5ER2D2%20Control%20%5C%22%2C%5C%22apkFilterRegEx%5C%22%3A%5C%22%5Emech-android-.%2A%5C%5C%5C%5C.apk%24%5C%22%2C%5C%22installerMode%5C%22%3A%5C%22system%5C%22%2C%5C%22versionExtractionRegEx%5C%22%3A%5C%22%5Eandroid-v%28.%2B%29%24%5C%22%2C%5C%22matchGroupToUse%5C%22%3A%5C%221%5C%22%7D%22%7D"><img src="docs/badges/obtainium.png" alt="Add R2D2 Control to Obtainium" width="180"></a>

- [Web controller](web/README.md): run locally in Chrome with Bluetooth.
- [Android APK download](https://github.com/swishyswoosh/mech/releases/download/android-v0.1.2/mech-android-0.1.2.apk):
  install on Android 8 or newer; see [installation instructions](android/README.md).
- [Home Assistant](https://github.com/swishyswoosh/mech-hacs#installation): install from Marketplace.

To run the web controller from source, clone Mech:

```sh
git clone https://github.com/swishyswoosh/mech.git
cd mech
```

Platform options for the web controller:

- **macOS:** Chrome Bluetooth or the optional [Bluetooth bridge](desktop/README.md#macos-bluetooth-bridge).
- **Linux:** [Standalone service](service/README.md) for a dedicated host.
- **Windows:** Chrome Bluetooth; see [Windows setup](desktop/README.md#windows) (untested).

The Home Assistant panel includes driving and dome controls, while automations
and the standalone service are limited to sounds and lights. Use Web or Android
to run saved paths.

## Using Mech

After connecting, open **Cockpit** to drive or choose **Sounds** and
**Lights** from the home screen. To combine actions into a sequence, open
**Protocols → Open protocols**. Display options are in **Settings**, where you can
also enable **Depot** for diagnostics and battery profiling.

Before switching controllers, disconnect the droid in the app you were using
so the next controller can connect.

## Battery profiling

The Web and Android controllers can estimate remaining runtime by collecting
battery readings over several charge cycles.
In **Depot → Battery profiling**, choose **Start after next full charge** before
recharging, or **Start with a fully charged battery** immediately after a full
recharge. Keep Mech open and connected during normal use so it can collect
readings during quiet pauses.

Wait until Depot finishes recording the cycle before recharging. If the droid
shuts down first, confirm that in Depot straight away. Mech may ask for another
cycle if the readings are incomplete.

After at least three complete cycles from a full charge to low battery, review
the proposed profile and choose **Use this profile**. A percentage marked `~` estimates runtime
remaining under similar use. When an estimate is unavailable, Mech shows the
reported battery state and voltage. **Use reported battery state** restores
the original display.

Each browser or Android installation keeps its own history and selected profile
for each droid. As you collect more readings, review any new profile in Depot
and choose **Use this profile** when you want to replace the one in use. To
export your history, choose **Prepare battery data export**, then **Save battery
JSON**.

[Contributor guidance](CONTRIBUTING.md) covers source layout, builds and tests.

Copyright (c) 2026 swishyswoosh.

Mech is licensed under [GNU GPLv3 or any later version](LICENSE) (`GPL-3.0-or-later`); bundled assets and
dependencies are listed in [THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
