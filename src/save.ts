import type { Mark, RelicKey } from './data';
import { Game, migrateGame } from './game';
import type { Tower } from './tower';
import type { Journey } from './journey';

const SAVE = 'underdeck-save-v1';
const STATS = 'underdeck-stats-v1';
const MOTION = 'underdeck-motion-v1';
export type MotionSetting = 'auto' | 'reduced';

export function loadMotion(): MotionSetting {
  return read<unknown>(MOTION) === 'reduced' ? 'reduced' : 'auto';
}
export const saveMotion = (mode: MotionSetting) => write(MOTION, mode);

export interface Stats { runs: number; wins: number; best: { depth: number; fi: number; glory: number; seed: string } | null }

function read<T>(key: string): T | null {
  try { const s = localStorage.getItem(key); return s ? (JSON.parse(s) as T) : null; } catch { return null; }
}
function write(key: string, v: unknown) {
  try { localStorage.setItem(key, JSON.stringify(v)); } catch { /* storage unavailable: play on without saving */ }
}

export const loadGame = () => {
  const g = read<Game>(SAVE);
  if (!g || g.version !== 1 || g.screen === 'dead' || g.screen === 'victory') return null;
  try { return migrateGame(g); } catch { return null; } // A damaged legacy save should not prevent a new run.
};
export const saveGame = (G: Game) => write(SAVE, G);
export const clearSave = () => { try { localStorage.removeItem(SAVE); } catch { /* ignore */ } };

export const loadStats = (): Stats => read<Stats>(STATS) ?? { runs: 0, wins: 0, best: null };

/** Record a finished run. Returns true if it set a new best. */
export function recordRun(G: Game): boolean {
  const s = loadStats();
  s.runs++;
  if (G.screen === 'victory') s.wins++;
  const rank = (d: number, fi: number) => d * 3 + fi;
  const b = s.best;
  const better = !b || rank(G.depth, G.fi) > rank(b.depth, b.fi) || (rank(G.depth, G.fi) === rank(b.depth, b.fi) && G.totalGlory > b.glory);
  if (better) s.best = { depth: G.depth, fi: G.fi, glory: G.totalGlory, seed: G.seed };
  write(STATS, s);
  return better;
}

/* ---------- codex: what this player has found across runs ---------- */
const CODEX = 'underdeck-codex-v1';
export interface Codex { relics: RelicKey[]; marks: Mark[] }
export const loadCodex = (): Codex => {
  const c = read<Partial<Codex>>(CODEX);
  return { relics: Array.isArray(c?.relics) ? c!.relics! : [], marks: Array.isArray(c?.marks) ? c!.marks! : [] };
};
/** Note relics and marks seen in a run. Returns true if anything was new. */
export function recordFound(relics: readonly RelicKey[], marks: readonly Mark[]): boolean {
  const c = loadCodex();
  const before = c.relics.length + c.marks.length;
  for (const k of relics) if (!c.relics.includes(k)) c.relics.push(k);
  for (const m of marks) if (!c.marks.includes(m)) c.marks.push(m);
  if (c.relics.length + c.marks.length === before) return false;
  write(CODEX, c);
  return true;
}

/* ---------- first-run hints ---------- */
const HINTS = 'underdeck-hints-v1';
export interface HintState { seen: string[]; off: boolean }
export const loadHints = (): HintState => {
  const h = read<Partial<HintState>>(HINTS);
  return { seen: Array.isArray(h?.seen) ? h!.seen! : [], off: h?.off === true };
};
export const saveHints = (h: HintState) => write(HINTS, h);

/* ---------- sound: off until the player turns it on ---------- */
const SOUND = 'underdeck-sound-v1';
export const loadSound = (): boolean => read<unknown>(SOUND) === 'on';
export const saveSound = (on: boolean) => write(SOUND, on ? 'on' : 'off');

/* ---------- Overdeck: the tower mode keeps its own save, so a climb never disturbs a dungeon run ---------- */
const TOWER = 'overdeck-save-v2';
export const loadTower = (): Tower | null => {
  const t = read<Tower>(TOWER);
  if (!t || t.version !== 2 || !['climb', 'camp', 'banner'].includes(t.screen) || !Array.isArray(t.hand) || !Array.isArray(t.deck)) return null;
  return t;
};
export const saveTower = (T: Tower) => write(TOWER, T);
export const clearTower = () => { try { localStorage.removeItem(TOWER); } catch { /* ignore */ } };

/** The roll of honour: what carries between climbs. A record only; it never makes the company stronger. */
export interface TowerRoll { windows: string[]; best: number; climbs: number; summits: number }
const ROLL = 'overdeck-roll-v1';
export const loadRoll = (): TowerRoll => {
  const r = read<Partial<TowerRoll>>(ROLL);
  return { windows: Array.isArray(r?.windows) ? r!.windows.filter(x => typeof x === 'string') : [], best: Number(r?.best) || 0, climbs: Number(r?.climbs) || 0, summits: Number(r?.summits) || 0 };
};
export const saveRoll = (r: TowerRoll) => write(ROLL, r);

/* ---------- Fulldeck: a journey holds its own dungeon and tower, so it never touches their saves ---------- */
const JOURNEY = 'fulldeck-save-v1';
export const loadJourney = (): Journey | null => {
  const j = read<Journey>(JOURNEY);
  if (!j || j.version !== 1 || !Array.isArray(j.deck) || j.place === 'won' || j.place === 'over') return null;
  return j;
};
export const saveJourney = (J: Journey) => write(JOURNEY, J);
export const clearJourney = () => { try { localStorage.removeItem(JOURNEY); } catch { /* ignore */ } };
export interface JourneyRoll { journeys: number; wins: number; best: number }
const JROLL = 'fulldeck-roll-v1';
export const loadJourneyRoll = (): JourneyRoll => {
  const r = read<Partial<JourneyRoll>>(JROLL);
  return { journeys: Number(r?.journeys) || 0, wins: Number(r?.wins) || 0, best: Number(r?.best) || 0 };
};
export const saveJourneyRoll = (r: JourneyRoll) => write(JROLL, r);
