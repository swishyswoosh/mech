# Contributing to Mech

## Source layout

Web and Android share their interface in `app/` and command/session logic in
`core/`. Platform adapters live in `web/` and `android/`; `app/platform/` provides
their shared interfaces.
Browser-specific adapters stay in `web/`; shared code uses the platform interfaces.

`desktop/` contains the macOS bridge, `service/` the standalone controller, and
`service/systemd/` its systemd unit. Unit tests belong in `test/`.

## Build and test

Use Node.js 24 or newer and install dependencies in `web/` and `android/`.
Java tests require JDK 17. From the Mech root:

```sh
npm --prefix web ci
npm --prefix android ci
npm run verify
npm run typecheck:service
```

`verify` runs the unit suites, Android type checking, a web build and an Android
JavaScript bundle. It does not install an APK or connect to hardware. APK build
instructions are in the [Android README](android/README.md).

Android changes must remain compatible with Android 8 (API 26) and newer.

## Home Assistant shared source

The [mech-hacs repository](https://github.com/swishyswoosh/mech-hacs) contains
the Home Assistant integration, panel, blueprints and release tooling. Shared
`app/`, `core/` and `web/` files are maintained here. Commit shared changes in
Mech, then run `npm run sync:shared` from the HACS checkout. The sync records
the Mech commit and checks for conflicting edits before copying files.
