// Builds lib/: TypeScript sources compiled to ES modules with type
// declarations; the hand-written JS client and its types are copied as is.
import { execFileSync } from 'node:child_process';
import { copyFileSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
rmSync(`${root}/lib`, { recursive: true, force: true });
execFileSync(process.execPath, [`${root}/node_modules/typescript/bin/tsc`, '-p', `${root}/tsconfig.build.json`], { stdio: 'inherit' });
for (const f of ['grow-headless.js', 'grow-headless.d.ts']) copyFileSync(`${root}/src/${f}`, `${root}/lib/${f}`);
console.log('lib/ built');
