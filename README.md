# The Ascension of Doom

Race rival climbers up a mountain of floating isles before the storm catches you. Win purses and embers, then spend them in the Gear Workshop: six pieces of kit with five levels and two paths each, set bonuses, and relics with abilities. Eight races up the Doom Circuit, ending with the Warden. There are also solo climbs: a normal climb, a hard climb with no camps, and an endless climb.

Play it in a browser. Keyboard: A/D run, Space jump, hold the mouse or E on a ring to swing, W/S reel, Q or Shift to use your relic. Fall short of an isle and lean toward its edge (or hold W) to grab the lip and climb up; push away or press S to let go. Gusts of wind come and go in every zone, so wait for a lull or lean into it. Gamepad works too (Y uses the relic, B goes back in menus). If holding the line is hard, Settings can switch it to tap on, tap off. Settings also has volume, the composed music (off at first) and a reset.

On a phone or tablet, turn it sideways and touch the screen: thumb buttons appear for running, jumping, the line, reeling and your relic, and touching a ring and holding swings from it. The circuit and the workshop have a Back button in the top corner, and the pause button sits at the top right.

No build step: plain JavaScript modules and a few images. The rivals are not scripted: each one plays the same simulation as you in a world of its own and picks its line by trying the next jump before doing it.

## Checks

Two quick checks run the real simulation in Node (18 or newer), no browser or packages needed:

- `node tools/checks/races.mjs` runs all eight circuit races to the end and makes sure the rivals finish.
- `node tools/checks/courses.mjs` has a bot climb the solo course, the eight race courses and two long endless climbs.
