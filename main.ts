// AURORA WAKE — a survey of the Veil Reach (Node 22, standard library only).
// The game is this directory's game/ folder: plain static files a desktop browser
// loads offline (game/index.html, style.css, game.js — no library, no network request).
// This program hands it in: it copies game/ and screenshots/ from beside this file
// to /output and writes /output/dossier.json, the summary the judge reads, using the
// vendored make.fun library.
//
// Play it locally with `node serve.ts`, then open http://localhost:8080.
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { closeSync, cpSync, existsSync, lstatSync, mkdirSync, openSync, readdirSync, readSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DossierError, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps for a game entry: only text_max_bytes shapes the bytes; the
// others refuse an entry the scorer would refuse (more than 4 screenshots or one over
// 256 KiB; more than 993 files in game/ or 48 MiB of game files in all, or a path
// under game/ over 1000 bytes — game/ counts beside /output's own 1000-entry cap,
// its screenshots/ and dossier.json).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};
try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  // buildDossier stops at its first refusal; print every one found, then exit 1.
  // The grader keeps a run's output from you, so a local run is where you read this.
  console.error(refusalReport(out, caps, err));
  process.exitCode = 1;
}

// ---- dossier refusals (compact check of the same rules buildDossier enforces) ----

/** Every refusal buildDossier would make of `dir` under `caps`, one line each. */
function dossierRefusals(dir: string, caps: DossierCaps): string[] {
  const found: string[] = [];
  const n = (v: number): string => v.toLocaleString('en-US');
  const walk = (d: string): { path: string; bytes: number; dir: boolean }[] => {
    const outList: { path: string; bytes: number; dir: boolean }[] = [];
    const stack = [''];
    while (stack.length > 0) {
      const rel = stack.pop()!;
      let entries;
      try {
        entries = readdirSync(rel === '' ? d : join(d, rel), { withFileTypes: true });
      } catch {
        found.push(`dossier: ${d}/${rel} cannot be read`);
        continue;
      }
      for (const e of entries) {
        const p = rel === '' ? e.name : `${rel}/${e.name}`;
        const st = lstatSync(join(d, p));
        outList.push({ path: p, bytes: st.size, dir: st.isDirectory() });
        if (st.isDirectory()) stack.push(p);
      }
    }
    return outList;
  };

  const gameDir = join(dir, 'game');
  const tree = walk(gameDir);
  const files = tree.filter((f) => !f.dir);
  if (!files.some((f) => f.path === 'index.html')) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
  else if (files.find((f) => f.path === 'index.html')!.bytes > 1024 * 1024) found.push('dossier cap: game/index.html is over 1 MiB');
  if (tree.length > (caps.game_max_files ?? Infinity)) found.push(`dossier cap: game/ has ${n(tree.length)} files and directories (max ${n(caps.game_max_files!)})`);
  const total = files.reduce((s, f) => s + f.bytes, 0);
  if (total > (caps.game_max_bytes ?? Infinity)) found.push(`dossier cap: game/'s files come to ${n(total)} bytes (max ${n(caps.game_max_bytes!)})`);

  const shotsDir = join(dir, 'screenshots');
  let shots: string[] = [];
  try {
    shots = readdirSync(shotsDir).filter((name) => !name.startsWith('.')).sort();
  } catch {
    found.push('dossier: screenshots/ is missing or not a directory');
  }
  const maxShots = caps.screenshots?.max ?? 8;
  if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
  if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${n(shots.length)} files (max ${n(maxShots)})`);
  const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const name of shots) {
    const p = join(shotsDir, name);
    const bytes = lstatSync(p).size;
    if (bytes > (caps.screenshots?.max_bytes ?? Infinity)) found.push(`dossier cap: screenshots/${name} is ${n(bytes)} bytes (max ${n(caps.screenshots!.max_bytes)})`);
    const head = Buffer.alloc(8);
    const fd = openSync(p, 'r');
    try {
      readSync(fd, head, 0, 8, 0);
    } finally {
      closeSync(fd);
    }
    if (!head.equals(png) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
      found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
    }
  }
  return found;
}

/** What main.ts prints on stderr when buildDossier refuses. */
function refusalReport(dir: string, caps: DossierCaps, err: Error): string {
  let found: string[] = [];
  try {
    found = dossierRefusals(dir, caps);
  } catch {
    // A file that went away mid-walk: buildDossier's own words below still name it.
  }
  if (found.length === 0) return `main.ts: no dossier.json written: ${err.message}`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length} reason${found.length === 1 ? '' : 's'}):`,
    ...found.map((line) => `  ${line}`),
    `(buildDossier stopped at the first it met: ${err.message})`,
  ].join('\n');
}
