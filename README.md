# The Ascension of Doom

Race rival climbers up a mountain of floating isles before the storm catches you. Win purses and embers, then spend them in the Gear Workshop: six pieces of kit with five levels and two paths each, set bonuses, and relics with abilities. Eight races up the Doom Circuit, ending with the Warden. There are also solo climbs: a normal climb, a hard climb with no camps, and an endless climb.

Play it in a browser. Keyboard: A/D run, Space jump, hold the mouse or E on a ring to swing, W/S reel, Q or Shift to use your relic. Fall short of an isle and lean toward its edge (or hold W) to grab the lip and climb up; push away or press S to let go. Gusts of wind come and go in every zone, so wait for a lull or lean into it. Gamepad works too (Y uses the relic, B goes back in menus). If holding the line is hard, Settings can switch it to tap on, tap off. Settings also has volume, the composed music (off at first) and a reset.

On a phone or tablet, turn it sideways and touch the screen: thumb buttons appear for running, jumping, the line, reeling and your relic, and touching a ring and holding swings from it. The circuit and the workshop have a Back button in the top corner, and the pause button sits at the top right.

No build step: plain JavaScript modules and a few images. The rivals are not scripted: each one plays the same simulation as you in a world of its own and picks its line by trying the next jump before doing it.

## Checks

Two quick checks run the real simulation in Node (18 or newer), no browser or packages needed:

- `node tools/checks/races.mjs` runs all eight circuit races to the end and makes sure the rivals finish.
- `node tools/checks/courses.mjs` has a bot climb the solo course, the eight race courses and two long endless climbs.
## Sky courier edition

Run python -m http.server 8147 --bind 127.0.0.1 in this folder and open http://localhost:8147/.

Choose Supply races for the eight helicopter parts. Finish in the top two and complete the vault to unlock the next race. Enter or click to leave a briefing. Select a rig while detached with 1 (Lance, 24% more reach), 2 (Winch, 55% faster reeling) or 3 (Anchor, 82% less crosswind force while tethered). The left bumper cycles rigs on a controller.

Take water, copper and seed packs on the climb. Every three packs grant 15 extra health. At the summit, hold E for an automatic grapple or hold the left mouse button on any of six rings. Release to coast and grapple again to switch. Use A/D to swing and hold F to fire homing bolts while suspended. For a 30-damage strike, swing quickly near the Keeper and press Space when its core turns blue. Dodge lightning columns and blade volleys, and stay above the electrified floor. Controller equivalents are X, left stick, Y and A. Esc pauses the summit fight. Enter opens the netted shipment after victory. Delivery pays 20 embers plus two per pack. Race timing ends on arrival. Circuit races have no checkpoints. The same storm eliminates you and your rivals. Losing a boss fight means rerunning the race. Solo climbs retain summit retries. Endless mode has no summit. Practice at http://localhost:8147/?keeper&duel .
Before practice, use the on-screen arrows, arrow keys or controller D-pad to choose the solo Keeper or one of eight circuit bosses. Direct practice links run from ?keeper=1 through ?keeper=8. Press P or Start to pause a fight. In practice, Esc or B returns to the title. The tap-to-toggle line setting also works in boss fights. Tap once to grapple and again to release.

The title shows race wins and installed parts. Win all eight races to earn the Circuit Champion crown. Solo climbs shows your best normal and hard times and your endless height record.

Recover the airframe, landing skids, main rotor, turbine engine, gearbox, tail rotor, navigation unit and power cell. Install the final part and press Enter to leave the isles. Preview the departure without changing progress at http://localhost:8147/?flight .

## Assets

The large painted images are WebP (about 6 MB loaded in a full session, down from about 18 MB as PNG). The original PNGs, and five painted backdrops no code loads (aether, stratos, sky, docks, deck), are kept in ../game-assets-src. To change the art, edit the PNG there and re-encode it to WebP at the same name (quality about 0.82 for opaque backdrops, 0.96 for images with transparency).

Press F3 or the backquote key in the game to show the frame rate and the slowest frames.
