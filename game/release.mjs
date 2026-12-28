// node release.mjs stamp      put the version from test/version.json into the test page
// node release.mjs publish    copy the test version over the live one (only when Evan says "publish")
import fs from 'fs';
const [cmd] = process.argv.slice(2), info = JSON.parse(fs.readFileSync('test/version.json', 'utf8'));
if (!/^\d+\.\d+$/.test(info.version) || info.changes[0].version !== info.version) throw new Error('test/version.json: the first entry in changes must match version');
const page = fs.readFileSync('test/index.html', 'utf8').replace(/data-version="[\d.]+"/, `data-version="${info.version}"`).replace(/\?v=[\d.]+"/g, `?v=${info.version}"`);
fs.writeFileSync('test/index.html', page);
// The files load each other by version too. Otherwise a phone can mix a new file with an old one it still has saved, and the page won't start.
for (const f of fs.readdirSync('test').filter(f => f.endsWith('.js'))) {
  const js = fs.readFileSync(`test/${f}`, 'utf8'), out = js.replace(/(from '\.\/\w+\.js)(\?v=[\d.]+)?'/g, `$1?v=${info.version}'`);
  if (out !== js) fs.writeFileSync(`test/${f}`, out);
}
if (cmd === 'publish') {
  const live = fs.existsSync('version.json') ? JSON.parse(fs.readFileSync('version.json', 'utf8')).version : '';
  if (live === info.version) throw new Error(`${live} is already live. Raise the version in test/version.json first.`);
  const today = new Date().toLocaleDateString('en-CA');
  for (const c of info.changes) c.live ??= today;
  fs.writeFileSync('test/version.json', JSON.stringify(info, null, 2) + '\n');
  for (const f of fs.readdirSync('test')) fs.copyFileSync(`test/${f}`, f);
  console.log(`${info.version} is now live. Commit, push and tag it v${info.version}.`);
} else if (cmd !== 'stamp') throw new Error('Use: stamp or publish');
