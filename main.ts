// Emberfall Isle — the hand-in program (Node 22, standard library only).
// It copies game/ and screenshots/ from beside this file into /output and writes
// /output/dossier.json with the vendored make.fun library, exactly as the kit asks.
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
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
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's caps for a game entry: at most 993 files and 48 MiB under game/,
// at most 4 screenshots of 256 KiB, and a dossier text of 160 KiB.
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
  console.log('dossier.json written');
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error('main.ts: no dossier.json written:');
  for (const line of listRefusals(out)) console.error(`  ${line}`);
  console.error(`(buildDossier stopped at: ${err.message})`);
  process.exitCode = 1;
}

// ---- local pre-flight: every refusal buildDossier could make, one line each ----
// This walks the same trees buildDossier reads and names each file over a cap,
// so a local run shows the whole list instead of stopping at the first refusal.
function listRefusals(dir: string): string[] {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString('en-US');
  const gameDir = join(dir, 'game');
  let entries = 0;
  let bytes = 0;
  const walk = (path: string, rel: string) => {
    for (const e of readdirSync(path, { withFileTypes: true })) {
      const child = join(path, e.name);
      const relChild = rel === '' ? e.name : `${rel}/${e.name}`;
      entries += 1;
      if (Buffer.byteLength(relChild) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: game/${relChild} is a path of ${fmt(Buffer.byteLength(relChild))} bytes (max ${fmt(GAME_PATH_MAX_BYTES)})`);
      }
      const st = lstatSync(child);
      if (st.isDirectory()) walk(child, relChild);
      else if (st.isFile()) {
        bytes += st.size;
        if (relChild === 'index.html' && st.size > INDEX_HTML_MAX_BYTES) {
          found.push(`dossier cap: game/index.html is ${fmt(st.size)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
        }
      } else {
        found.push(`dossier: game/${relChild} is a symbolic link or special file`);
      }
    }
  };
  if (!existsSync(gameDir)) found.push('dossier: game/ is missing');
  else walk(gameDir, '');
  if (entries > caps.game_max_files) found.push(`dossier cap: game/ has ${fmt(entries)} files and directories (max ${fmt(caps.game_max_files)})`);
  if (bytes > caps.game_max_bytes) found.push(`dossier cap: game/ files total ${fmt(bytes)} bytes (max ${fmt(caps.game_max_bytes)})`);
  const shotsDir = join(dir, 'screenshots');
  if (!existsSync(shotsDir)) {
    found.push('dossier: screenshots/ is missing');
  } else {
    const shots = readdirSync(shotsDir, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image');
    if (shots.length > Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)) {
      found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${Math.min(caps.screenshots.max, DOSSIER_MAX_IMAGES)})`);
    }
    for (const name of shots) {
      const size = lstatSync(join(shotsDir, name)).size;
      if (size > Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES)) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(size)} bytes (max ${fmt(Math.min(caps.screenshots.max_bytes, DOSSIER_MAX_BYTES))})`);
      }
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: bad name (letters, digits and . _ -, not starting with . or -)`);
      }
    }
  }
  return found;
}
