// Plans a release from CHANGELOG.md's "Unreleased" section.
//
//   node scripts/release.mjs            write the new version into CHANGELOG.md
//   node scripts/release.mjs --dry-run  only print what would be released
//
// Prints the new version, or nothing when "Unreleased" has no entries. In
// GitHub Actions it also sets the step output `version` (empty: no release).
//
// The next version comes from the headings that have entries:
//   - "Removed" or a line marked BREAKING: major (minor before 1.0.0)
//   - "Added", "Changed" or "Deprecated": minor
//   - anything else ("Fixed", "Security"): patch
import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const UNRELEASED = '## [Unreleased]';

/** The "Unreleased" body: from its heading to the next release heading. */
function unreleasedBody(changelog) {
  const start = changelog.indexOf(UNRELEASED);
  if (start < 0) throw new Error(`CHANGELOG.md has no "${UNRELEASED}" heading`);
  const bodyStart = start + UNRELEASED.length;
  const next = changelog.slice(bodyStart).search(/^## \[/m);
  const bodyEnd = next < 0 ? changelog.length : bodyStart + next;
  return { start, bodyStart, bodyEnd, body: changelog.slice(bodyStart, bodyEnd) };
}

/** Headings of "Unreleased" that have at least one entry. */
export function sectionsWithEntries(body) {
  const out = new Set();
  let heading = null;
  for (const line of body.split('\n')) {
    const h = /^### (.+?)\s*$/.exec(line);
    if (h) heading = h[1];
    else if (heading && /^\s*[-*] \S/.test(line)) out.add(heading);
  }
  return out;
}

/** 'major' | 'minor' | 'patch' | null (nothing to release). */
export function bumpFor(body) {
  const sections = sectionsWithEntries(body);
  if (sections.size === 0) return null;
  if (sections.has('Removed') || /\bBREAKING\b/.test(body)) return 'major';
  if (['Added', 'Changed', 'Deprecated'].some((s) => sections.has(s))) return 'minor';
  return 'patch';
}

export function nextVersion(current, bump) {
  const m = /^(\d+)\.(\d+)\.(\d+)/.exec(current);
  if (!m) throw new Error(`Not a version: ${current}`);
  let [major, minor, patch] = m.slice(1).map(Number);
  // Before 1.0.0 a breaking change bumps the minor version.
  if (bump === 'major' && major === 0) bump = 'minor';
  if (bump === 'major') return `${major + 1}.0.0`;
  if (bump === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

/**
 * Returns { version, changelog } with "Unreleased" moved under the new
 * version, or null when there is nothing to release.
 */
export function planRelease(changelog, current, date) {
  const { bodyStart, bodyEnd, body } = unreleasedBody(changelog);
  const bump = bumpFor(body);
  if (!bump) return null;
  const version = nextVersion(current, bump);

  let out =
    changelog.slice(0, bodyStart) +
    `\n\n## [${version}] - ${date}\n` +
    `\n${body.trim()}\n\n` +
    changelog.slice(bodyEnd);

  // Compare links at the bottom, if the file has them.
  const link = /^\[Unreleased\]: (\S+)\/compare\/(\S+)\.\.\.HEAD$/m.exec(out);
  if (link) {
    const [line, repo, prev] = link;
    out = out.replace(
      line,
      `[Unreleased]: ${repo}/compare/v${version}...HEAD\n` +
        `[${version}]: ${repo}/compare/${prev}...v${version}`,
    );
  }
  return { version, changelog: out };
}

// ---------- command line ----------

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = new URL('..', import.meta.url);
  const file = new URL('CHANGELOG.md', root);
  const pkg = JSON.parse(readFileSync(new URL('package.json', root), 'utf8'));
  const dry = process.argv.includes('--dry-run');
  const date = new Date().toISOString().slice(0, 10);

  const plan = planRelease(readFileSync(file, 'utf8'), pkg.version, date);
  if (plan && !dry) writeFileSync(file, plan.changelog);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `version=${plan?.version ?? ''}\n`);
  }
  console.log(
    plan
      ? `${dry ? 'Would release' : 'Releasing'} ${pkg.version} -> ${plan.version}`
      : 'Nothing under "Unreleased": no release',
  );
}
