/**
 * Save slots. Each character gets its own slot in localStorage, plus a small
 * index so the Load game screen can list them without parsing every save.
 */
import { ensureBusiness, ensureCrypto, ensureInsider, ensureJobs, ensureKitKoin, ensureLifestyle, ensureMining, ensureSocial, netWorth, type GameState } from './engine';

const INDEX_KEY = 'open-outcry.saves.v2';
const SLOT_PREFIX = 'open-outcry.save.';
/** The single save from before there were characters and slots. */
const LEGACY_KEY = 'open-outcry.save.v1';

export interface SaveMeta {
  id: string;
  name: string;
  handle: string;
  day: number;
  netWorth: number;
  /** ISO time of the last save. */
  savedAt: string;
}

/** Storage can be missing or blocked (private mode, sandboxed frames). */
export function read(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function write(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Storage full or blocked. The game keeps running; it just won't remember.
  }
}

function remove(key: string): void {
  try {
    localStorage.removeItem(key);
  } catch {
    // Nothing to do.
  }
}

function writeIndex(list: SaveMeta[]): void {
  write(INDEX_KEY, JSON.stringify(list));
}

/** Saves newest first. Moves a pre-slots save into a slot the first time. */
export function listSaves(): SaveMeta[] {
  let list: SaveMeta[] = [];
  try {
    list = JSON.parse(read(INDEX_KEY) ?? '[]') as SaveMeta[];
  } catch {
    list = [];
  }
  const legacy = read(LEGACY_KEY);
  if (legacy) {
    const s = parse(legacy);
    if (s) {
      s.player ??= { name: 'Trader', handle: '@trader' };
      const id = newId();
      write(SLOT_PREFIX + id, JSON.stringify(s));
      list.push(meta(id, s));
      writeIndex(list);
    }
    remove(LEGACY_KEY);
  }
  return [...list].sort((a, b) => b.savedAt.localeCompare(a.savedAt));
}

function parse(raw: string): GameState | null {
  try {
    const s = JSON.parse(raw) as GameState;
    if (s.version !== 1) return null;
    ensureCrypto(s);
    ensureBusiness(s);
    ensureJobs(s);
    ensureKitKoin(s);
    ensureInsider(s);
    ensureLifestyle(s);
    ensureMining(s);
    ensureSocial(s);
    return s;
  } catch {
    return null;
  }
}

function meta(id: string, s: GameState): SaveMeta {
  return {
    id,
    name: s.player?.name ?? 'Trader',
    handle: s.player?.handle ?? '',
    day: s.day,
    netWorth: netWorth(s),
    savedAt: new Date().toISOString(),
  };
}

export function newId(): string {
  return Date.now().toString(36) + Math.floor(Math.random() * 1e6).toString(36);
}

export function loadSlot(id: string): GameState | null {
  const raw = read(SLOT_PREFIX + id);
  return raw ? parse(raw) : null;
}

export function saveSlot(id: string, s: GameState): void {
  write(SLOT_PREFIX + id, JSON.stringify(s));
  const list = listSaves().filter((m) => m.id !== id);
  writeIndex([meta(id, s), ...list]);
}

export function deleteSlot(id: string): void {
  remove(SLOT_PREFIX + id);
  writeIndex(listSaves().filter((m) => m.id !== id));
}

/** Turn whatever someone types into a handle: one leading @, no spaces. */
export function cleanHandle(raw: string): string {
  const body = raw.trim().replace(/^@+/, '').replace(/\s+/g, '_').replace(/[^A-Za-z0-9_.]/g, '');
  return body ? '@' + body.slice(0, 20) : '';
}
