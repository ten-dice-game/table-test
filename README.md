# 10 Dice table test

A bare multiplayer table for checking that 5 to 10 people stay in sync. It is not the real game and has no stats.

- `firebase-config.js`: which Firebase project to use. Safe to be public; the rules do the protecting.
- `database.rules.json`: paste into Firebase, Realtime Database, Rules, then Publish.
- `net.js`: everything that talks to Firebase. `engine.js`: turn rules. `app.js`: the page.
- `vendor/`: Firebase web SDK 13.5.1, unmodified apart from local import paths.

Test shortcuts: ties on the opening roll go to whoever sat down first, and there are no zero roll-offs or tie-breaks.

## report/
The page where friends send bugs and ideas. It saves through a Google script whose address goes in `report/config.js`. The key is only in the private link; never commit it, or anyone's reports.
