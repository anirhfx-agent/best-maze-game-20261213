/**
 * Ember Labyrinth — hand-in builder.
 *
 * Running `node main.ts` writes the complete entry hand-in into
 * MAKEFUN_OUTPUT_DIR (falling back to ./out next to this file):
 *
 *   game/index.html, game/style.css, game/game.js   the playable game
 *   screenshots/                                     captures of it running
 *   dossier.md                                       what it is, how it plays
 *   dossier.json                                     machine-readable summary
 *   manifest.json                                    output files and byte sizes
 *
 * The repository itself is never written to (the grader mounts it
 * read-only), and the output is deterministic: the same repository always
 * produces byte-identical files.
 */
import {
  copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync,
  statSync, writeFileSync
} from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT: string = dirname(fileURLToPath(import.meta.url));
const OUT: string = resolve(process.env.MAKEFUN_OUTPUT_DIR || join(ROOT, 'out'));

interface ManifestEntry { path: string; bytes: number }

const copied: ManifestEntry[] = [];

function requireFile(rel: string): string {
  const abs = join(ROOT, rel);
  if (!existsSync(abs) || !statSync(abs).isFile()) {
    throw new Error('missing required file: ' + rel);
  }
  return abs;
}

function copyOne(rel: string): void {
  const src = requireFile(rel);
  const dst = join(OUT, rel);
  mkdirSync(dirname(dst), { recursive: true });
  copyFileSync(src, dst);
  copied.push({ path: rel, bytes: statSync(dst).size });
}

function copyTree(relDir: string): void {
  const absDir = join(ROOT, relDir);
  if (!existsSync(absDir) || !statSync(absDir).isDirectory()) {
    throw new Error('missing required directory: ' + relDir);
  }
  const names = readdirSync(absDir).sort();
  if (names.length === 0) throw new Error('required directory is empty: ' + relDir);
  for (const name of names) {
    const abs = join(absDir, name);
    if (statSync(abs).isFile()) copyOne(join(relDir, name));
  }
}

function writeJson(rel: string, value: unknown): void {
  const dst = join(OUT, rel);
  mkdirSync(dirname(dst), { recursive: true });
  writeFileSync(dst, JSON.stringify(value, null, 2) + '\n', 'utf8');
  copied.push({ path: rel, bytes: statSync(dst).size });
}

function main(): void {
  mkdirSync(OUT, { recursive: true });

  copyTree('game');
  copyTree('screenshots');
  copyOne('dossier.md');

  const screenshots = copied
    .filter((e) => e.path.startsWith('screenshots/'))
    .map((e) => e.path.slice('screenshots/'.length))
    .sort();
  if (screenshots.length < 3) {
    throw new Error('need at least 3 screenshots, found ' + screenshots.length);
  }
  for (const rel of ['game/index.html', 'game/style.css', 'game/game.js']) {
    if (!copied.some((e) => e.path === rel)) throw new Error('missing required file: ' + rel);
  }

  const dossier = {
    title: 'Ember Labyrinth',
    genre: 'maze adventure',
    summary:
      'Ten procedurally generated labyrinths guard the Ember Crown. In each one the player ' +
      'finds the ember key, gathers gems, dodges wardens that hunt by shortest path, and ' +
      'escapes through the gate before the fog closes in.',
    how_to_play: [
      'Move with WASD or the arrow keys, click/tap a corridor to walk there, or swipe on touch.',
      'Claim the ember key to unlock the green gate, then reach the gate to escape.',
      'Gems score 100, the key 250, escaping 500 plus time and heart bonuses.',
      'Wardens chase or patrol by BFS shortest path; being caught costs a heart.',
      'Power-ups: starlight (untouchable, banishes wardens), frost (stills wardens), ' +
        'lantern (pushes back the fog), heart (restores health).',
      'Three stars per level: escape, gather most gems, finish under par time.'
    ],
    controls: {
      move: 'WASD / arrow keys / click-to-walk / touch swipe / on-screen d-pad',
      pause: 'P or Esc',
      restart: 'R',
      help: 'H',
      sound: 'M'
    },
    features: [
      'Procedural mazes (recursive backtracker + braiding) from fixed level seeds',
      '10 themed campaign levels of growing size, then endless depths',
      'Fog of war with explored-memory minimap',
      'Pathfinding warden AI (chasers and patrollers)',
      'Keys and locked gates, gems, four power-ups, hearts, timer, par times, star ratings',
      'Level select with persistent unlocks, stars and best score (localStorage)',
      'Canvas rendering with torch glow, particles and WebAudio sound effects; no external assets'
    ],
    entry_point: 'game/index.html',
    screenshots,
    dossier: 'dossier.md'
  };
  writeJson('dossier.json', dossier);

  copied.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  /* The manifest lists itself too; iterate to a fixed point so its own
     byte size in the list matches the file actually written. */
  const manifestEntry: ManifestEntry = { path: 'manifest.json', bytes: 0 };
  const all = [...copied, manifestEntry].sort(
    (a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  let manifestText = '';
  for (let i = 0; i < 6; i++) {
    manifestText = JSON.stringify({
      title: 'Ember Labyrinth',
      files: all,
      total_bytes: all.reduce((sum, e) => sum + e.bytes, 0)
    }, null, 2) + '\n';
    const size = Buffer.byteLength(manifestText, 'utf8');
    if (size === manifestEntry.bytes) break;
    manifestEntry.bytes = size;
  }
  writeFileSync(join(OUT, 'manifest.json'), manifestText, 'utf8');
  copied.push(manifestEntry);

  const total = copied.reduce((sum, e) => sum + e.bytes, 0);
  console.log(
    'ember labyrinth: ' + copied.length + ' files, ' + total +
    ' bytes, ' + screenshots.length + ' screenshots, output in ' + OUT
  );
}

main();
