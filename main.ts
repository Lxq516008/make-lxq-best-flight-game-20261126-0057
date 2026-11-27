// Tern Isles, the entry's hand-in program (Node 22, standard library only).
//
// The game itself lives in game/: static files a desktop browser opens offline (index.html, the ES
// modules under game/src and three.js vendored as game/vendor/three.module.min.js). Nothing here
// builds anything. This program stages the hand-in in /output: game/ and screenshots/ are copied
// in as they are, then dossier.json (the summary the judge reads) is written with the vendored
// make.fun library.
//
// Play it locally: `node serve.ts`, then open http://localhost:8080.
// Outside the grader, MAKEFUN_OUTPUT_DIR replaces /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';

const root = fileURLToPath(new URL('.', import.meta.url));
const target = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

/** Copy one folder from beside this file into the output, creating it even when the source is missing. */
function stage(folder: string): void {
  const from = join(root, folder);
  const to = join(target, folder);
  mkdirSync(to, { recursive: true });
  if (existsSync(from)) cpSync(from, to, { recursive: true });
}

mkdirSync(target, { recursive: true });
stage('game');
stage('screenshots');

// Caps the scorer applies (reference/gate.json). Only text_max_bytes changes what is written; the rest
// make the build fail here exactly where the scorer would refuse the entry: over 4 screenshots, one
// over 256 KiB, over 993 game files or 48 MiB of them, or a game path over 1000 bytes.
const dossier = buildDossier(target, {
  text_max_bytes: 160 * 1024,
  screenshots: { max: 4, max_bytes: 256 * 1024 },
  game_max_files: 993,
  game_max_bytes: 48 * 1024 * 1024,
  game_path_max_bytes: 1000,
});
writeFileSync(join(target, 'dossier.json'), dossier);
console.log(`Tern Isles staged in ${target}: game/, screenshots/ and dossier.json (${dossier.byteLength} bytes)`);
