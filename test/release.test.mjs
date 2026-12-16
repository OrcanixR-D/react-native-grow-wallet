// The automatic release plan read from CHANGELOG.md. node test/run.mjs
const { planRelease, bumpFor, nextVersion } = await import(
  new URL('../scripts/release.mjs', import.meta.url).href
);
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };

const repo = 'https://github.com/o/r';
const log = (unreleased) => `# Changelog

Intro.

## [Unreleased]
${unreleased}
## [0.1.1] - 2026-12-16

### Changed

- Old entry.

[Unreleased]: ${repo}/compare/v0.1.1...HEAD
[0.1.1]: ${repo}/compare/v0.1.0...v0.1.1
`;

// 1. Nothing to release.
ok(planRelease(log('\n'), '0.1.1', '2026-12-17') === null, 'empty Unreleased: no release');
ok(planRelease(log('\n### Added\n\n### Fixed\n\n'), '0.1.1', '2026-12-17') === null,
  'headings without entries: no release');

// 2. Which part of the version moves.
ok(bumpFor('\n### Fixed\n\n- A fix.\n') === 'patch', 'Fixed only: patch');
ok(bumpFor('\n### Security\n\n- Patched.\n') === 'patch', 'Security only: patch');
ok(bumpFor('\n### Added\n\n- New.\n### Fixed\n\n- Fix.\n') === 'minor', 'Added: minor');
ok(bumpFor('\n### Changed\n\n- Different.\n') === 'minor', 'Changed: minor');
ok(bumpFor('\n### Removed\n\n- Gone.\n') === 'major', 'Removed: major');
ok(bumpFor('\n### Changed\n\n- **BREAKING:** renamed.\n') === 'major', 'BREAKING: major');
ok(nextVersion('0.1.1', 'major') === '0.2.0', 'breaking before 1.0: minor');
ok(nextVersion('1.4.2', 'major') === '2.0.0', 'breaking after 1.0: major');
ok(nextVersion('1.4.2', 'minor') === '1.5.0', 'minor resets patch');
ok(nextVersion('1.4.2', 'patch') === '1.4.3', 'patch');

// 3. The changelog after the release.
{
  const plan = planRelease(log('\n### Added\n\n- New thing.\n\n'), '0.1.1', '2026-12-17');
  ok(plan?.version === '0.2.0', 'Added on 0.1.1 releases 0.2.0');
  const c = plan.changelog;
  ok(c.includes('## [Unreleased]\n\n## [0.2.0] - 2026-12-17\n\n### Added\n\n- New thing.\n\n## [0.1.1]'),
    'entries move under the new version, Unreleased left empty');
  ok(c.includes(`[Unreleased]: ${repo}/compare/v0.2.0...HEAD\n[0.2.0]: ${repo}/compare/v0.1.1...v0.2.0\n[0.1.1]:`),
    'compare links updated');
  ok(planRelease(c, '0.2.0', '2026-12-18') === null, 'released changelog has nothing left to release');
}

// 4. The real changelog parses.
{
  const { readFileSync } = await import('node:fs');
  const real = readFileSync(new URL('../CHANGELOG.md', import.meta.url), 'utf8');
  let threw = false;
  try { planRelease(real, '0.1.1', '2026-12-17'); } catch { threw = true; }
  ok(!threw, 'CHANGELOG.md has an Unreleased section the script can read');
}
