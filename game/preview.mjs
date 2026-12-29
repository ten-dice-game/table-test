// node preview.mjs <folder>    build the preview of new features from test/ into <folder>, normally game/next in a checkout of main
// Only used on the "features" branch. Raise the version in preview.json first, or phones keep the old files.
import fs from 'fs';
import path from 'path';
const out = process.argv[2]; if (!out || path.basename(out) !== 'next') throw new Error('Give a folder called next: the game picks its practice data by that name.');
const info = JSON.parse(fs.readFileSync('preview.json', 'utf8')); if (info.changes[0].version !== info.version) throw new Error('preview.json: the first entry in changes must match version');
fs.rmSync(out, { recursive: true, force: true }); fs.mkdirSync(out, { recursive: true });
for (const f of fs.readdirSync('test')) {
  if (!/\.(js|css|html|webmanifest)$/.test(f)) { if (f !== 'version.json') fs.copyFileSync(`test/${f}`, `${out}/${f}`); continue; }
  let s = fs.readFileSync(`test/${f}`, 'utf8').replace(/\?v=[\d.]+(?=['"])/g, `?v=${info.version}`).replace(/data-version="[\d.]+"/, `data-version="${info.version}"`);
  if (f === 'config.js') s = s.replace(/alertsUrl = '[^']*'/, "alertsUrl = ''"); // no table alerts from the preview
  if (f === 'index.html') s = s.replace('Test version. Games here', 'New features preview. Games here').replace('<title>10 Dice</title>', '<title>10 Dice Next</title>').replace('app-title" content="10 Dice"', 'app-title" content="Dice Next"');
  if (f === 'manifest.webmanifest') s = s.replace('"name": "10 Dice"', '"name": "10 Dice Next"').replace('"short_name": "10 Dice"', '"short_name": "Dice Next"');
  fs.writeFileSync(`${out}/${f}`, s);
}
fs.writeFileSync(`${out}/version.json`, JSON.stringify(info, null, 2) + '\n');
console.log(`Preview ${info.version} is in ${out}`);
