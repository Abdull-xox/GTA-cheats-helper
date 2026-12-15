# GTA Cheats Helper

A small Windows tray app for the GTA cheat codes website. When you click **Apply to game** on the site, the helper types that cheat into your **single-player** GTA game.

## What it does
- Checks every 3 seconds whether GTA III, Vice City, San Andreas or GTA V is running.
- Listens for messages from your website on this PC only (`127.0.0.1`, never the network).
- Types a typed cheat (like `HESOYAM`) with real key presses, but only while the game window is in front.
- Shows its status in the tray (bottom-right of the screen).

## What it does NOT do
- It does not connect to the internet, collect data, or run any telemetry. The only network use is the optional update check on GitHub Releases (turn it off with `"autoUpdate": false`).
- It does not read or change game files or game memory.
- It does not type in GTA Online. If BattlEye or EasyAntiCheat is running, it refuses.
- Version 1 does not do phone-number cheats (GTA IV / V phone) or console button combinations.
- Windows only.

## Security in plain words
1. Only your website's address (set in `allowedOrigins`) may connect.
2. The first time, the helper shows a 6-digit pairing code. You type it on the website once. After that the browser holds a secret token.
3. Every message is checked. Cheat codes must be letters and digits only, 30 characters max.

## Run it while building (beginner steps)
1. Install **Node.js 20** from nodejs.org.
2. Open a terminal in this folder and run: `npm install`
3. Run the automatic tests: `npm test` (no game needed).
4. Open `config.default.json` and your site address is already set to `https://gtakeyz.web.app` (and `https://gtakeyz.firebaseapp.com`). If you ever use another address, add it to `allowedOrigins`.
5. Start the helper: `npm start`. An amber square appears in the tray. The first-run notice shows your pairing code.
6. Settings are saved in `%APPDATA%\gta-cheats-helper\config.json`. Use the tray item **Open settings folder**. Edit that copy later, not the default one.

## Test with Notepad first (no game needed)
1. In `%APPDATA%\gta-cheats-helper\config.json`, change `"sa"` to `"processes": ["notepad.exe"]`. Restart the helper.
2. Open Notepad. Open your site (locally or deployed) on the San Andreas page. The status chip should say "Helper found". Type the pairing code and press Pair.
3. Open Notepad again. The chip should say "Helper connected: San Andreas".
4. Click **Apply to game** on `HESOYAM`. The site says "Switch to San Andreas now". Click inside Notepad. After half a second `HESOYAM` is typed.
5. Change the config back to `"gta_sa.exe"` when done.

## Test in one real game
1. Start **single-player** San Andreas (Vice City or GTA III also work). Load a save and unpause.
2. Check the chip: "Helper connected: San Andreas".
3. Click Apply on `HESOYAM`, then click or alt-tab into the game within 10 seconds.
4. Your health, armor and money should change. If nothing happens, see the checklist below.

## Build the installer and publish it
1. Create a GitHub repository named `gta-cheats-helper`, and put this folder in it.
2. In `package.json`, set `YOUR_GITHUB_USERNAME`. In the website's `index.html`, set `HELPER_URL` to your releases page.
3. Run `npm install` once and commit the `package-lock.json` file it creates.
4. Make a release: `git tag v1.0.0` then `git push --tags`. The workflow in `.github/workflows/release.yml` builds `GTA Cheats Helper Setup 1.0.0.exe` and attaches it to a GitHub Release. The tag must match the `version` in `package.json`.
5. To test the installer yourself first: `npm run dist` (the file appears in `dist/`).
6. The installer is unsigned, so Windows SmartScreen shows "Unknown publisher". Click **More info, Run anyway**. A code-signing certificate removes this. Say so on your download page.

## Test checklist
- [ ] `npm test` passes.
- [ ] Tray icon appears, and the menu shows status, pairing, Start with Windows (off by default), Quit.
- [ ] Wrong site address cannot connect (the chip stays "not running").
- [ ] Wrong pairing code is refused. The right one pairs.
- [ ] Closing and reopening the browser keeps it paired.
- [ ] Apply is disabled when no game runs, when a different game runs, and for phone/console cheats.
- [ ] Apply waits for the game to be in front, then types. Nothing is typed into other windows.
- [ ] With BattlEye running, the chip shows blocked and nothing is typed.
- [ ] Quit from the tray stops the helper, and the site goes back to "Helper not running".

## Known limits
- The browser must allow a page on `https` to talk to `ws://127.0.0.1`. Chrome, Edge and Firefox do. Chrome may ask once for permission to connect to devices on the local network: click Allow. Safari blocks it.
- If the game runs as administrator, run the helper as administrator too, or Windows blocks the keys.
- Clicking Apply in the browser puts the browser in front, so you must switch to the game. The helper waits up to 10 seconds (`applyWaitMs`).
- Keys use physical scan codes. Some modded or Definitive Edition builds use other process names. Add them to `processes` in config.
- GTA V cheats open the console with the `~` key. If you changed that key, it will not work. GTA V cheat availability depends on your version.
- The helper can only see anti-cheat that runs as a process. It cannot be sure you are offline. You are responsible for using single-player only.
- Not tested on a real Windows PC by me: the tray, the installer and the key sending need your first run to confirm.
