# 10 Dice, the full game

## Making a change
1. Only edit files in `test/`. Files at the top level are the live game; never edit them by hand.
2. Raise `version` in `test/version.json` and add an entry at the top of `changes`, in plain words.
3. Run `node release.mjs stamp`, commit and push. The change is now on the test link only.
4. When the owner has tried it and says "publish", run `node release.mjs publish`, commit and push.

## Files
- `engine.js` rules and scoring, `net.js` everything that talks to Firebase, `app.js` screens.
- `table.js` and `dicegl.js` the table and 3D dice, `sound.js` sounds.
- `vendor/firebase-13.5.1/` Firebase web SDK.

This is public. Never commit invite keys, players' names, saved games, or the group's own names, artwork and clips: those load from the database.
Saved result codes (`pentagon`, `f93`, `twin`, `fill`, `bushed`) never change.

## New features (branch `features` only)
New features are built in `test/` on this branch, never on `main` before they're due for a release. `node preview.mjs <main checkout>/game/next` builds the preview that goes on its own link, with its own practice games.
