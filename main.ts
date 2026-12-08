// Striker Cup hand-in (Node 22, standard library only). The game lives in
// game/ beside this file as plain static files; this program copies game/
// and screenshots/ into the output directory and writes dossier.json, the
// summary the judge reads, using the vendored make.fun library.
//
// Try it locally with:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
  type DossierCaps,
} from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The scorer's own caps, mirrored here so a local run refuses the same way
// the grader would (at most 4 screenshots, each at most 256 KiB; game/ at
// most 993 files and 48 MiB in all; index.html at most 1 MiB).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function isPngOrJpeg(path: string): boolean {
  const head = readFileSync(path).subarray(0, 8);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  return head.equals(png) || (head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff);
}

// Every problem buildDossier would refuse, in plain words, so a local run
// names the file at fault instead of failing silently on the grader.
function listProblems(dir: string): string[] {
  const found: string[] = [];
  const gameDir = join(dir, 'game');
  if (!existsSync(gameDir) || !statSync(gameDir).isDirectory()) {
    found.push('dossier: game/ is missing (it holds index.html and the game files)');
  } else {
    let entries = 0;
    let bytes = 0;
    const stack: string[] = [''];
    let indexBytes = -1;
    while (stack.length > 0) {
      const rel = stack.pop()!;
      const abs = rel === '' ? gameDir : join(gameDir, rel);
      for (const e of readdirSync(abs, { withFileTypes: true })) {
        const child = rel === '' ? e.name : `${rel}/${e.name}`;
        if (Buffer.byteLength(child) > GAME_PATH_MAX_BYTES) {
          found.push(`dossier cap: game/${child} has a path over ${GAME_PATH_MAX_BYTES} bytes`);
        }
        entries++;
        const st = statSync(join(gameDir, child));
        if (st.isDirectory()) stack.push(child);
        else if (st.isFile()) {
          bytes += st.size;
          if (child === 'index.html') indexBytes = st.size;
        } else {
          found.push(`dossier: game/${child} is not a plain file`);
        }
      }
    }
    if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${entries} entries (max ${caps.game_max_files})`);
    if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ totals ${bytes} bytes (max ${caps.game_max_bytes})`);
    if (indexBytes === -1) found.push('dossier: game/index.html is missing');
    else if (indexBytes > INDEX_HTML_MAX_BYTES) found.push(`dossier cap: game/index.html is ${indexBytes} bytes (max ${INDEX_HTML_MAX_BYTES})`);
  }

  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir) || !statSync(shotsDir).isDirectory()) {
    found.push('dossier: screenshots/ is missing (it holds the 3 or 4 game screenshots)');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${shots.length} files (max 4)`);
    }
    const maxShot = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name} has a name outside letters, digits and . _ -`);
      }
      if (statSync(path).size > maxShot) found.push(`dossier cap: screenshots/${name} is over ${maxShot} bytes`);
      if (!isPngOrJpeg(path)) found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}

mkdirSync(outDir, { recursive: true });
cpSync(join(here, 'game'), join(outDir, 'game'), { recursive: true });
mkdirSync(join(outDir, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(outDir, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(outDir, 'dossier.json'), buildDossier(outDir, caps));
  console.log('dossier.json written to ' + outDir);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  const problems = listProblems(outDir);
  console.error('main.ts: no dossier.json written: buildDossier refuses this entry:');
  for (const line of problems) console.error('  ' + line);
  console.error('(buildDossier stopped at: ' + err.message + ')');
  process.exitCode = 1;
}
