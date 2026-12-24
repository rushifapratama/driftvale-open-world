// SPDX-License-Identifier: MIT
// DRIFTVALE — hand-in program for the make.fun open-world bounty.
//
// The game itself is plain static files under game/ (open game/index.html
// in a desktop browser; no network, no build step). This program copies
// game/ and screenshots/ into the output directory and writes
// dossier.json there with the kit's vendored buildDossier, so the judge
// reads exactly the screenshots and source outline the kit prescribes.
//
//   MAKEFUN_OUTPUT_DIR=out node main.ts            hand the game in
//   MAKEFUN_OUTPUT_DIR=out node main.ts --check    verify a previous hand-in
//   MAKEFUN_OUTPUT_DIR=out node main.ts --summary  print sizes, write nothing
//
// In the grader MAKEFUN_OUTPUT_DIR is unset and /output is the target.
// The program only ever writes inside that directory, never deletes
// anything outside it, and two runs write byte-identical output.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier, DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const args = process.argv.slice(2);

// The scorer's caps, mirrored so a local run refuses what the gate would.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function treeStats(dir: string): { files: number; bytes: number } {
  let files = 0;
  let bytes = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      const sub = treeStats(full);
      files += sub.files;
      bytes += sub.bytes;
    } else if (entry.isFile()) {
      files += 1;
      bytes += statSync(full).size;
    }
  }
  return { files, bytes };
}

function handIn(target: string): Uint8Array {
  mkdirSync(target, { recursive: true });
  cpSync(join(here, 'game'), join(target, 'game'), { recursive: true });
  mkdirSync(join(target, 'screenshots'), { recursive: true });
  if (existsSync(join(here, 'screenshots'))) {
    cpSync(join(here, 'screenshots'), join(target, 'screenshots'), { recursive: true });
  }
  const dossier = buildDossier(target, caps);
  writeFileSync(join(target, 'dossier.json'), dossier);
  return dossier;
}

if (args.includes('--summary')) {
  const game = treeStats(join(here, 'game'));
  const shots = readdirSync(join(here, 'screenshots')).filter((n) => !n.startsWith('.'));
  console.log(`DRIFTVALE: game/ ${game.files} files, ${game.bytes} bytes`);
  console.log(`DRIFTVALE: screenshots/ ${shots.length} images (${shots.sort().join(', ')})`);
  console.log('DRIFTVALE: summary only, nothing written');
} else if (args.includes('--check')) {
  // Rebuild the dossier from what is already in the output directory and
  // compare byte for byte with the dossier.json found there.
  const existing = readFileSync(join(outDir, 'dossier.json'));
  const rebuilt = buildDossier(outDir, caps);
  const same = existing.length === rebuilt.length && existing.every((b, i) => b === rebuilt[i]);
  if (!same) {
    console.error('DRIFTVALE check: dossier.json does not match a fresh buildDossier run');
    process.exitCode = 1;
  } else {
    console.log(`DRIFTVALE check: OK (dossier.json ${existing.length} bytes, matches buildDossier)`);
  }
} else {
  try {
    const dossier = handIn(outDir);
    const game = treeStats(join(outDir, 'game'));
    console.log(`DRIFTVALE: handed in game/ (${game.files} files, ${game.bytes} bytes) + screenshots/ + dossier.json (${dossier.length} bytes) to ${outDir}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`DRIFTVALE: buildDossier refused this entry: ${err.message}`);
      process.exitCode = 1;
    } else {
      throw err;
    }
  }
}
