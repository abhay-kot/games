/* Runs every smokeN.js in tests/ as a child process; exits non-zero on any failure. */
const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');
const suites = fs.readdirSync(__dirname)
  .filter(f => /^smoke\d+\.js$/.test(f))
  .sort((a, b) => parseInt(a.slice(5)) - parseInt(b.slice(5)));
let failed = 0;
for (const s of suites) {
  const r = spawnSync(process.execPath, [path.join(__dirname, s)], { encoding: 'utf8' });
  if (r.status === 0) console.log('PASS ' + s);
  else { failed++; console.log('FAIL ' + s + '\n' + (r.stdout || '') + (r.stderr || '')); }
}
if (failed) process.exit(1);
console.log('All suites passed.');
