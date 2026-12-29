TECH VUE MOCHI - setup
======================

WHAT IT IS
Desktop widget (Electron + React + three.js, fully offline UI) with 8 pages:
HOME (3D print animation + clock) -> H2D -> X1C -> FORM 4 -> AMS (slot
colors/types) -> TIMERS (P1/P2 resin, default 0h30m) -> WEATHER -> TRAIN
(16306, tracks after 5:30 PM, notifies on reaching Shoranur Jn).
Fireworks + ding on print finish, shake + red flash on errors, tray icon.

INSTALL (one time)
1. Install Node.js LTS from nodejs.org
2. Extract this zip to C:\mochi\techvue-mochi  (keep the vendor folder!)
3. Command Prompt:
     cd C:\mochi\techvue-mochi
     npm install
     npm start
4. Formlabs (Form 4B): download PreFormServer from Formlabs'
   "API downloads and release notes" support page, extract so the exe is at:
     C:\mochi\PreFormServer\PreFormServer.exe
   (the widget auto-starts and auto-stops it)

CONFIG (top of main.js)
- Bambu IPs / serials / access codes  (access code changes if LAN mode is
  re-toggled on the printer - update here if a printer shows offline)
- WEATHER_LAT / WEATHER_LON  -> set to your shop's coordinates
- TRAIN_NUMBER / TRAIN_START -> train tracking window
- PREFORM_SERVER_PATH        -> if you put PreFormServer elsewhere

AUTOSTART ON BOOT (run once in Command Prompt)
(
echo Set WshShell = CreateObject("WScript.Shell"^)
echo WshShell.CurrentDirectory = "C:\mochi\techvue-mochi"
echo WshShell.Run "cmd /c npm start", 0, False
) > "%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup\techvue-mochi.vbs"

DAILY USE
- Drag by the header. "-" hides to tray; tray click brings it back.
- Arrows < > switch pages; auto-cycles every 7 s.
- Timers: set h/min with arrows, START. Survives restarts.
- Quit: right-click tray icon -> Quit (needed before editing main.js).
