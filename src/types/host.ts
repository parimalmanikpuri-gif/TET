export type TableState = 'open' | 'seated' | 'clearing';

export type TableShape = 'round' | 'square' | 'rectangle' | 'booth' | 'bar';

export type DiningZone = 'Main Room' | 'Patio' | 'Bar';

export type ZoneFilter = 'All' | DiningZone;

export type WorkspaceMode = 'service' | 'edit';

export type PartySizeFilter = 'all' | '1-2' | '3-4' | '5-6' | '7+';

export interface DiningTable {
  id: string;
  label: string;
  x: number; // grid column (0-based)
  y: number; // grid row (0-based)
  w: number; // width in grid cells
  h: number; // height in grid cells
  seats: number;
  shape: TableShape;
  zone: DiningZone;
  rotation: 0 | 90;
  state: TableState;
  seatedAt: number | null; // epoch ms when seated
  clearingAt: number | null; // epoch ms when marked clearing
  guestName: string;
  partySize: number;
  server: string;
  notes: string;
}

export interface WaitlistEntry {
  id: string;
  name: string;
  partySize: number;
  phone: string;
  zonePref: 'Any' | DiningZone;
  quotedMinutes: number;
  notes: string;
  addedAt: number; // epoch ms
}

export interface SeatedLogEntry {
  id: string;
  waitlistId: string;
  guestName: string;
  partySize: number;
  tableId: string;
  tableLabel: string;
  seatedAt: number;
  notes: string;
  phone: string;
  zonePref: 'Any' | DiningZone;
  quotedMinutes: number;
  addedAt: number;
}

export interface FloorFixture {
  id: string;
  label: string;
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'host' | 'kitchen' | 'bar-counter' | 'window' | 'door';
}

export interface TableTemplate {
  id: string;
  label: string;
  seats: number;
  shape: TableShape;
  w: number;
  h: number;
  defaultZone: DiningZone;
  prefix: string;
}

export interface HostState {
  tables: DiningTable[];
  waitlist: WaitlistEntry[];
  seatedLog: SeatedLogEntry[];
  gridCols: number;
  gridRows: number;
  nextTableSeq: number;
  nextWaitlistSeq: number;
}
