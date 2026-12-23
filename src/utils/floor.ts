import {
  DiningTable,
  DiningZone,
  HostState,
  PartySizeFilter,
  TableState,
  WaitlistEntry,
} from '../types/host';
import { createDefaultState, FLOOR_FIXTURES } from '../data/defaultLayout';

const STORAGE_KEY = 'hostline_state_v1';

export function formatElapsedClock(sinceMs: number | null, nowMs: number): string {
  if (!sinceMs) return '0:00';
  const totalSec = Math.max(0, Math.floor((nowMs - sinceMs) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) {
    return `${hrs}h ${String(mins).padStart(2, '0')}m`;
  }
  return `${mins}:${String(secs).padStart(2, '0')}`;
}

export function elapsedMinutes(sinceMs: number | null, nowMs: number): number {
  if (!sinceMs) return 0;
  return Math.max(0, Math.floor((nowMs - sinceMs) / 60_000));
}

export function getTurnStatus(
  table: DiningTable,
  nowMs: number
): 'normal' | 'warning' | 'overdue' {
  if (table.state !== 'seated' || !table.seatedAt) return 'normal';
  const mins = elapsedMinutes(table.seatedAt, nowMs);
  if (mins >= 100) return 'overdue';
  if (mins >= 70) return 'warning';
  return 'normal';
}

export function nextTableState(current: TableState): TableState {
  if (current === 'open') return 'seated';
  if (current === 'seated') return 'clearing';
  return 'open';
}

export function stateLabel(state: TableState): string {
  if (state === 'open') return 'Open';
  if (state === 'seated') return 'Seated';
  return 'Clearing';
}

export function matchesPartySizeFilter(
  partySize: number,
  filter: PartySizeFilter
): boolean {
  switch (filter) {
    case '1-2':
      return partySize >= 1 && partySize <= 2;
    case '3-4':
      return partySize >= 3 && partySize <= 4;
    case '5-6':
      return partySize >= 5 && partySize <= 6;
    case '7+':
      return partySize >= 7;
    case 'all':
    default:
      return true;
  }
}

export function rectsOverlap(
  a: { x: number; y: number; w: number; h: number },
  b: { x: number; y: number; w: number; h: number }
): boolean {
  return (
    a.x < b.x + b.w &&
    a.x + a.w > b.x &&
    a.y < b.y + b.h &&
    a.y + a.h > b.y
  );
}

export function isPlacementValid(
  candidate: { x: number; y: number; w: number; h: number },
  tables: DiningTable[],
  gridCols: number,
  gridRows: number,
  ignoreTableId?: string
): boolean {
  if (
    candidate.x < 0 ||
    candidate.y < 0 ||
    candidate.x + candidate.w > gridCols ||
    candidate.y + candidate.h > gridRows
  ) {
    return false;
  }

  // Block placement on hard architectural fixtures
  for (const fix of FLOOR_FIXTURES) {
    if (fix.kind === 'host' || fix.kind === 'kitchen') {
      if (rectsOverlap(candidate, fix)) return false;
    }
  }

  for (const tbl of tables) {
    if (tbl.id === ignoreTableId) continue;
    if (rectsOverlap(candidate, tbl)) return false;
  }

  return true;
}

export function findOpenSpot(
  w: number,
  h: number,
  tables: DiningTable[],
  gridCols: number,
  gridRows: number,
  preferredZone?: DiningZone
): { x: number; y: number } | null {
  const colOrder =
    preferredZone === 'Patio'
      ? Array.from({ length: gridCols }, (_, i) => gridCols - 1 - i)
      : Array.from({ length: gridCols }, (_, i) => i);

  for (let y = 1; y <= gridRows - h; y++) {
    for (const x of colOrder) {
      if (x + w > gridCols) continue;
      if (isPlacementValid({ x, y, w, h }, tables, gridCols, gridRows)) {
        return { x, y };
      }
    }
  }
  for (let y = 0; y <= gridRows - h; y++) {
    for (let x = 0; x <= gridCols - w; x++) {
      if (isPlacementValid({ x, y, w, h }, tables, gridCols, gridRows)) {
        return { x, y };
      }
    }
  }
  return null;
}

export function findBestMatchingTable(
  tables: DiningTable[],
  partySize: number,
  zonePref: 'Any' | DiningZone
): DiningTable | null {
  const candidates = tables.filter(
    (t) => t.state === 'open' && t.seats >= partySize
  );
  if (candidates.length === 0) return null;

  return candidates.sort((a, b) => {
    const aZoneMatch = zonePref === 'Any' || a.zone === zonePref ? 0 : 1;
    const bZoneMatch = zonePref === 'Any' || b.zone === zonePref ? 0 : 1;
    if (aZoneMatch !== bZoneMatch) return aZoneMatch - bZoneMatch;
    const seatWasteA = a.seats - partySize;
    const seatWasteB = b.seats - partySize;
    if (seatWasteA !== seatWasteB) return seatWasteA - seatWasteB;
    return a.label.localeCompare(b.label, undefined, { numeric: true });
  })[0];
}

export function estimateWaitMinutes(
  tables: DiningTable[],
  waitlist: WaitlistEntry[],
  partySize: number,
  zonePref: 'Any' | DiningZone
): number {
  const openMatch = findBestMatchingTable(tables, partySize, zonePref);
  const aheadSameOrLarger = waitlist.filter(
    (w) => Math.abs(w.partySize - partySize) <= 1 || w.partySize >= partySize
  ).length;

  if (openMatch && aheadSameOrLarger === 0) return 5;
  const clearingMatch = tables.some(
    (t) =>
      t.state === 'clearing' &&
      t.seats >= partySize &&
      (zonePref === 'Any' || t.zone === zonePref)
  );
  if (clearingMatch && aheadSameOrLarger <= 1) return 10;

  const base = partySize <= 2 ? 12 : partySize <= 4 ? 18 : partySize <= 6 ? 25 : 35;
  return Math.min(90, base + aheadSameOrLarger * 6);
}

export function loadHostState(): HostState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return createDefaultState();
    const parsed = JSON.parse(raw) as Partial<HostState>;
    if (!Array.isArray(parsed.tables) || !Array.isArray(parsed.waitlist)) {
      return createDefaultState();
    }
    return {
      tables: parsed.tables,
      waitlist: parsed.waitlist,
      seatedLog: Array.isArray(parsed.seatedLog) ? parsed.seatedLog : [],
      gridCols: typeof parsed.gridCols === 'number' ? parsed.gridCols : 18,
      gridRows: typeof parsed.gridRows === 'number' ? parsed.gridRows : 11,
      nextTableSeq: typeof parsed.nextTableSeq === 'number' ? parsed.nextTableSeq : 9,
      nextWaitlistSeq:
        typeof parsed.nextWaitlistSeq === 'number' ? parsed.nextWaitlistSeq : 106,
    };
  } catch {
    return createDefaultState();
  }
}

export function saveHostState(state: HostState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors silently in constrained browsing modes
  }
}

export function inferZoneFromPosition(x: number, y: number): DiningZone {
  if (x >= 12) return 'Patio';
  if (y >= 9 && x <= 8) return 'Bar';
  return 'Main Room';
}
