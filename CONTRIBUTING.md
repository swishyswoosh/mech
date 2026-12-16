# Contributing to Mech

## Source layout

Web and Android share their interface in `app/` and command/session logic in
`core/`. Platform adapters live in `web/` and `android/`; `app/platform/` provides
their shared interfaces.
Browser-specific adapters stay in `web/`; shared code uses the platform interfaces.

`desktop/` contains the macOS bridge, `service/` the standalone controller, and
`service/systemd/` its systemd unit. Unit tests belong in `test/`.

Install Git LFS and run `git lfs pull` after cloning to download artwork and fonts. Binary assets of 500,000 bytes or more must use LFS. Run `git lfs track --filename <path>`, then stage both the asset and `.gitattributes`.

`npm run check:lfs` checks staged assets using Git LFS and the `file` utility (available on macOS and Linux). It also runs with `npm test`, `npm run verify`, and CI. An LFS rule alone is insufficient: the staged asset must be an LFS pointer.

## Build and test

Use Node.js 24 or newer and install dependencies in the root, `web/` and `android/`.
Java tests require JDK 17. From the Mech root:

```sh
npm ci
npm --prefix web ci
npm --prefix android ci
npm run verify
npm run typecheck:service
```

`verify` runs the unit suites, Android type checking, a web build and an Android
JavaScript bundle.

Run `npm run format` for TypeScript, JavaScript, CSS, Java, HTML, XML, JSON,
and workflow YAML. `npm run format:check` checks the same files.
Use `npm run format:python` for Python (requires uv) and `npm run format:kotlin`
for Kotlin; append `:check` to check without writing. On macOS, use
`xcrun swift-format format --configuration .swift-format --in-place desktop/BluetoothEngine.swift`
and `npm run format:swift:check` for Swift. CI checks each language.

`npm run typecheck:tests` checks the TypeScript fixtures as well as production
contracts. Production typechecks also reject unused declarations.

Android changes must remain compatible with Android 8 (API 26) and newer.

## Web builds

From the `web` directory:

```sh
npm ci
npm run build
npx vite preview
```

Open the local address printed by the preview server in Chrome. Both build and
preview use the [local port settings](web/README.md#choose-ports). Rebuild after
changing the bridge port. To host the controller elsewhere, serve the generated
`web/dist/` directory over HTTPS or localhost.

## Android builds

Install Node.js 24 or newer, JDK 21 or newer, a JDK 17 toolchain, and these
Android SDK packages:

- Platforms 37.0 and 37.2
- Build Tools 36.0.0 and 37.0.0, and Platform Tools
- NDK 27.1.12297006 and CMake 3.22.1

Set `JAVA_HOME` and `ANDROID_HOME` to your Java and Android SDK installations.
From the checkout's `android` directory, build an APK for local testing:

```sh
npm ci
./gradlew :app:assembleOffline --no-daemon --console=plain
```

The output is `app/build/outputs/apk/offline/app-offline.apk`, signed with a
development key. To install it over USB, enable USB debugging and authorize
the computer on the phone, then run:

```sh
adb devices
adb install -r app/build/outputs/apk/offline/app-offline.apk
adb shell am start -n app.droid.mech/.MainActivity
```

Use `adb -s SERIAL` to select a device when more than one is attached.

For an unsigned APK, run `./gradlew :app:assembleRelease --no-daemon --console=plain`.
The output is `app/build/outputs/apk/release/app-release-unsigned.apk`; follow
the [Android signing guide](https://developer.android.com/studio/publish/app-signing)
to sign it before installation.

## Home Assistant shared source

The [mech-hacs repository](https://github.com/swishyswoosh/mech-hacs) contains
the Home Assistant integration, panel, blueprints and release tooling. Shared
`app/`, `core/` and `web/` files are maintained here. Commit shared changes in
Mech, then run `npm run sync:shared` from the HACS checkout.
