#!/usr/bin/env node
/**
 * Bump framework version in major.minor.patch format:
 *   major -> 2.00.000
 *   minor -> 1.01.000
 *   patch -> 1.00.001
 * Usage: node scripts/bump-version.mjs patch|minor|major [--dry-run]
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const VERSION_RE = /^(\d+)\.(\d{2})\.(\d{3})$/;

function fail(message) {
  console.error(message);
  process.exit(1);
}

const bumpType = process.argv[2];
if (!bumpType || !['patch', 'minor', 'major'].includes(bumpType)) {
  fail('Usage: node scripts/bump-version.mjs patch|minor|major [--dry-run]');
}
const dryRun = process.argv.includes('--dry-run');

const versionPath = resolve(ROOT, 'VERSION');
const packagePath = resolve(ROOT, 'package.json');
const versionTsPath = resolve(ROOT, 'src/version.ts');
const current = readFileSync(versionPath, 'utf8').trim();
const match = VERSION_RE.exec(current);
if (!match) fail(`VERSION "${current}" does not match major.minor.patch (e.g. 1.00.000)`);

let major = Number(match[1]);
let minor = Number(match[2]);
let patch = Number(match[3]);
if (bumpType === 'major') {
  major += 1;
  minor = 0;
  patch = 0;
} else if (bumpType === 'minor') {
  minor += 1;
  patch = 0;
} else {
  patch += 1;
}
if (minor > 99) fail('minor exceeds 99');
if (patch > 999) fail('patch exceeds 999');
const next = `${major}.${String(minor).padStart(2, '0')}.${String(patch).padStart(3, '0')}`;

const pkg = JSON.parse(readFileSync(packagePath, 'utf8'));
pkg.version = next;
const versionTs = readFileSync(versionTsPath, 'utf8');
const updatedTs = versionTs.replace(/FRAMEWORK_VERSION = '[^']+'/, `FRAMEWORK_VERSION = '${next}'`);
if (updatedTs === versionTs) fail('Failed to update FRAMEWORK_VERSION in src/version.ts');

if (dryRun) {
  console.log(`${current} -> ${next} (dry run)`);
  process.exit(0);
}
writeFileSync(versionPath, `${next}\n`, 'utf8');
writeFileSync(packagePath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
writeFileSync(versionTsPath, updatedTs, 'utf8');
console.log(`Version bumped: ${current} -> ${next}`);
