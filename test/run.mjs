// Runs every test/*.test.mjs in its own Node process; fails if any fails.
import { readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const dir = fileURLToPath(new URL('.', import.meta.url));
let failed = 0;
for (const f of readdirSync(dir).filter((n) => n.endsWith('.test.mjs')).sort()) {
  console.log(`\n# ${f}`);
  const r = spawnSync(process.execPath, ['--no-warnings', `${dir}${f}`], { stdio: 'inherit', timeout: 60000 });
  if (r.status !== 0) failed++;
}
console.log(failed ? `\n${failed} test file(s) failed` : '\nall test files passed');
process.exit(failed ? 1 : 0);
