# Mech

Mech lets you drive Sphero R2-D2, play its built-in sounds, change its lights and
combine actions into sequences.

## Screenshots

Select an image to open the full-size desktop capture.

### Discover · Light mode

<a href="docs/screenshots/discover-light.png">
  <picture>
    <source media="(max-width: 767px), (max-width: 1023px) and (pointer: coarse)" srcset="https://raw.githubusercontent.com/swishyswoosh/mech/main/docs/screenshots/phone/discover-light.png">
    <img width="1040" src="docs/screenshots/discover-light.png" alt="Discover screen with radar and saved droids in light mode">
  </picture>
</a>

### Home · Dark mode

<a href="docs/screenshots/home-dark.png">
  <picture>
    <source media="(max-width: 767px), (max-width: 1023px) and (pointer: coarse)" srcset="https://raw.githubusercontent.com/swishyswoosh/mech/main/docs/screenshots/phone/home-dark.png">
    <img width="1040" src="docs/screenshots/home-dark.png" alt="Home screen in dark mode">
  </picture>
</a>

### Cockpit · Light mode

<a href="docs/screenshots/cockpit-light.png">
  <picture>
    <source media="(max-width: 767px), (max-width: 1023px) and (pointer: coarse)" srcset="https://raw.githubusercontent.com/swishyswoosh/mech/main/docs/screenshots/phone/cockpit-light.png">
    <img width="1040" src="docs/screenshots/cockpit-light.png" alt="Cockpit with joystick, dome dial and soundboard in light mode">
  </picture>
</a>

### Lights · Dark mode

<a href="docs/screenshots/lights-dark.png">
  <picture>
    <source media="(max-width: 767px), (max-width: 1023px) and (pointer: coarse)" srcset="https://raw.githubusercontent.com/swishyswoosh/mech/main/docs/screenshots/phone/lights-dark.png">
    <img width="1040" src="docs/screenshots/lights-dark.png" alt="Lights panel with color wheel and RGB sliders in dark mode">
  </picture>
</a>

### Dome · Light mode

<a href="docs/screenshots/dome-light.png">
  <picture>
    <source media="(max-width: 767px), (max-width: 1023px) and (pointer: coarse)" srcset="https://raw.githubusercontent.com/swishyswoosh/mech/main/docs/screenshots/phone/dome-light.png">
    <img width="1040" src="docs/screenshots/dome-light.png" alt="Dome controller with position slider and dome schematic in light mode">
  </picture>
</a>

## Install

- [Web controller](web/README.md): run locally in Chrome with Bluetooth.
- [Android APK download](https://github.com/swishyswoosh/mech/releases/download/android-v0.1.0/mech-android-0.1.0.apk):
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
