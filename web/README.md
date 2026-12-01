# Web controller

Run Mech locally with Node.js 24 or newer, then open it in Chrome on a computer
with Bluetooth. On macOS, you can also use the optional
[bridge](../desktop/README.md), which appears as **DESKTOP BLUETOOTH** under
**Saved droids**.

## Install and run

After [cloning Mech](https://github.com/swishyswoosh/mech#install), run these
commands from its `web` directory:

```sh
npm ci
npm run dev
```

Open the local address printed in the terminal in Chrome and keep the terminal
running. If Mech is already running, use that instance.

### Choose ports

To change ports, copy [`controller.env.example`](controller.env.example) to `.env.local` in the
`web` directory and edit the values:

```dotenv
MECH_WEB_PORT=5173
MECH_PREVIEW_PORT=5174
MECH_BRIDGE_PORT=5180
```

Choose three different unused ports. The web controller and macOS bridge read
this same file, so the controller address and bridge connection stay in sync.
Without the file, the defaults above apply. Environment variables with these
names override the file.

Change ports while disconnected, then restart the web controller and bridge.
Open the new address printed by the server. A built copy must be rebuilt after
changing the bridge port.

## Connect and use

With Bluetooth turned on and the droid disconnected from other controllers,
choose **Find** on Mech's discovery screen. Select your droid in Chrome's device
chooser and allow access. To connect again later, choose it under **Saved droids**.
To change its displayed name, choose **Rename** after connecting, enter a name
and select **Save name**.

From the home screen, open **Sounds**, search for a sound and select **Play**.
In **Lights**, choose the part of the droid you want to change and adjust its
color or brightness. To keep a lighting combination, open **Presets**, choose
**New preset**, enter a name and choose **Save preset**. Build sequences in
**Protocols → Open protocols** when you want to combine actions.

Mech stops the current activity when you switch tabs or windows, keeping
Bluetooth connected so you can use the controls again when you return. Wait
for stopping to finish before starting another action. If a wheel stop fails,
driving stays disabled until it succeeds; the other controls remain available.
Reloading the page requires reconnecting to
the droid, so stop activity before reloading for an update.

## Host a built copy

Download the [Mech Web 0.1.0 ZIP](https://github.com/swishyswoosh/mech/releases/download/web-v0.1.0/mech-web-0.1.0.zip)
and extract it to your web server's directory. Serve it over HTTPS or localhost;
opening the HTML file directly is not supported.

Open the hosted controller in Chrome on a computer near the droid. The computer
running the browser provides the Bluetooth connection.

For source builds, see [Web builds](../CONTRIBUTING.md#web-builds).
