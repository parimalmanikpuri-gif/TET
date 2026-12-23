/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutGrid,
  Plus,
  RotateCcw,
  Undo2,
  Users,
  X,
} from 'lucide-react';
import {
  DiningTable,
  DiningZone,
  HostState,
  TableState,
  TableTemplate,
  WaitlistEntry,
  WorkspaceMode,
  ZoneFilter,
} from './types/host';
import { createDefaultState, TABLE_TEMPLATES } from './data/defaultLayout';
import {
  findOpenSpot,
  isPlacementValid,
  loadHostState,
  nextTableState,
  saveHostState,
} from './utils/floor';
import { FloorGrid } from './components/FloorGrid';
import { TableInspector } from './components/TableInspector';
import { WaitlistPanel } from './components/WaitlistPanel';

interface ToastMessage {
  id: number;
  text: string;
  undo?: () => void;
}

const ZONE_NAV_ITEMS: { id: ZoneFilter; label: string }[] = [
  { id: 'All', label: 'All Zones' },
  { id: 'Main Room', label: 'Main Room' },
  { id: 'Patio', label: 'Patio' },
  { id: 'Bar', label: 'Bar' },
];

export default function App() {
  const [state, setState] = useState<HostState>(() => loadHostState());
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  const [mode, setMode] = useState<WorkspaceMode>('service');
  const [zoneFilter, setZoneFilter] = useState<ZoneFilter>('All');
  const [selectedTableId, setSelectedTableId] = useState<string | null>(null);
  const [activeTemplate, setActiveTemplate] = useState<TableTemplate | null>(null);
  const [seatingPartyId, setSeatingPartyId] = useState<string | null>(null);

  const [formOpen, setFormOpen] = useState(false);
  const [editingEntryId, setEditingEntryId] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'floor' | 'waitlist'>('floor');

  const [confirmReset, setConfirmReset] = useState(false);
  const [layoutHistory, setLayoutHistory] = useState<DiningTable[][]>([]);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  // Persist every committed state change to localStorage
  useEffect(() => {
    saveHostState(state);
  }, [state]);

  // Single shared 1-second clock driving all elapsed seating and wait timers
  useEffect(() => {
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, []);

  const showToast = useCallback((text: string, undo?: () => void) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    const id = Date.now();
    setToast({ id, text, undo });
    toastTimerRef.current = window.setTimeout(() => {
      setToast((prev) => (prev?.id === id ? null : prev));
    }, 5500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const selectedTable = useMemo(
    () => state.tables.find((t) => t.id === selectedTableId) ?? null,
    [state.tables, selectedTableId]
  );

  const seatingParty = useMemo(
    () => state.waitlist.find((w) => w.id === seatingPartyId) ?? null,
    [state.waitlist, seatingPartyId]
  );

  const counts = useMemo(() => {
    let open = 0;
    let seated = 0;
    let clearing = 0;
    let totalSeats = 0;
    let seatedCovers = 0;
    for (const t of state.tables) {
      if (zoneFilter !== 'All' && t.zone !== zoneFilter) continue;
      totalSeats += t.seats;
      if (t.state === 'open') open += 1;
      else if (t.state === 'seated') {
        seated += 1;
        seatedCovers += t.partySize > 0 ? t.partySize : t.seats;
      } else clearing += 1;
    }
    return { open, seated, clearing, totalSeats, seatedCovers };
  }, [state.tables, zoneFilter]);

  const matchingWaitlistForSelected = useMemo(() => {
    if (!selectedTable || selectedTable.state !== 'open') return [];
    return state.waitlist
      .filter((w) => w.partySize <= selectedTable.seats)
      .sort((a, b) => {
        const aZone = a.zonePref === 'Any' || a.zonePref === selectedTable.zone ? 0 : 1;
        const bZone = b.zonePref === 'Any' || b.zonePref === selectedTable.zone ? 0 : 1;
        if (aZone !== bZone) return aZone - bZone;
        return a.addedAt - b.addedAt;
      });
  }, [selectedTable, state.waitlist]);

  // --- Mode switching ---
  const handleSwitchMode = (nextMode: WorkspaceMode) => {
    setMode(nextMode);
    setActiveTemplate(null);
    setSeatingPartyId(null);
    setConfirmReset(false);
  };

  // --- Table service actions ---
  const handleSetTableState = useCallback(
    (tableId: string, nextState: TableState) => {
      const prevTable = state.tables.find((t) => t.id === tableId);
      if (!prevTable || prevTable.state === nextState) return;
      const now = Date.now();
      setState((prev) => ({
        ...prev,
        tables: prev.tables.map((t) => {
          if (t.id !== tableId) return t;
          if (nextState === 'seated') {
            return {
              ...t,
              state: 'seated',
              seatedAt: t.seatedAt ?? now,
              clearingAt: null,
              partySize: t.partySize > 0 ? t.partySize : t.seats,
            };
          }
          if (nextState === 'clearing') {
            return {
              ...t,
              state: 'clearing',
              seatedAt: null,
              clearingAt: now,
              guestName: '',
              partySize: 0,
            };
          }
          return {
            ...t,
            state: 'open',
            seatedAt: null,
            clearingAt: null,
            guestName: '',
            partySize: 0,
            notes: '',
          };
        }),
      }));

      const label =
        nextState === 'open'
          ? `Table ${prevTable.label} marked Open`
          : nextState === 'seated'
          ? `Table ${prevTable.label} marked Seated`
          : `Table ${prevTable.label} marked Clearing`;

      showToast(label, () => {
        setState((prev) => ({
          ...prev,
          tables: prev.tables.map((t) => (t.id === tableId ? prevTable : t)),
        }));
      });
    },
    [state.tables, showToast]
  );

  const handleQuickCycleTable = useCallback(
    (tableId: string) => {
      const target = state.tables.find((t) => t.id === tableId);
      if (!target) return;
      handleSetTableState(tableId, nextTableState(target.state));
    },
    [state.tables, handleSetTableState]
  );

  const handleAdjustSeatedAt = (tableId: string, deltaMinutes: number) => {
    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => {
        if (t.id !== tableId || !t.seatedAt) return t;
        // Subtracting elapsed minutes moves seatedAt forward; adding pushes seatedAt earlier
        const nextSeatedAt = Math.min(
          Date.now(),
          t.seatedAt - deltaMinutes * 60_000
        );
        return { ...t, seatedAt: nextSeatedAt };
      }),
    }));
  };

  const handleResetTimer = (tableId: string) => {
    const now = Date.now();
    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId ? { ...t, seatedAt: now } : t
      ),
    }));
  };

  const handleUpdateTable = (tableId: string, patch: Partial<DiningTable>) => {
    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) => (t.id === tableId ? { ...t, ...patch } : t)),
    }));
  };

  // --- Layout editing actions ---
  const pushLayoutSnapshot = (tables: DiningTable[]) => {
    setLayoutHistory((prev) => [...prev.slice(-14), tables]);
  };

  const handleMoveTable = (
    tableId: string,
    x: number,
    y: number,
    zone: DiningZone
  ) => {
    pushLayoutSnapshot(state.tables);
    setState((prev) => ({
      ...prev,
      tables: prev.tables.map((t) =>
        t.id === tableId ? { ...t, x, y, zone } : t
      ),
    }));
  };

  const handlePlaceTemplate = (
    template: TableTemplate,
    x: number,
    y: number
  ) => {
    if (
      !isPlacementValid(
        { x, y, w: template.w, h: template.h },
        state.tables,
        state.gridCols,
        state.gridRows
      )
    ) {
      return;
    }

    pushLayoutSnapshot(state.tables);
    const seq = state.nextTableSeq;
    const prefix = template.prefix;
    const label = `${prefix}${seq}`;
    const zone: DiningZone = x >= 12 ? 'Patio' : y >= 9 && x <= 8 ? 'Bar' : template.defaultZone;
    const newTable: DiningTable = {
      id: `t-custom-${Date.now()}`,
      label,
      x,
      y,
      w: template.w,
      h: template.h,
      seats: template.seats,
      shape: template.shape,
      zone,
      rotation: 0,
      state: 'open',
      seatedAt: null,
      clearingAt: null,
      guestName: '',
      partySize: 0,
      server: zone === 'Bar' ? 'Bar' : zone === 'Patio' ? 'Elena' : 'Maya',
      notes: '',
    };

    setState((prev) => ({
      ...prev,
      tables: [...prev.tables, newTable],
      nextTableSeq: prev.nextTableSeq + 1,
    }));
    setSelectedTableId(newTable.id);
    showToast(`Placed Table ${label}`);
  };

  const handleQuickAddTemplate = (template: TableTemplate) => {
    const spot = findOpenSpot(
      template.w,
      template.h,
      state.tables,
      state.gridCols,
      state.gridRows,
      zoneFilter === 'All' ? template.defaultZone : zoneFilter
    );
    if (!spot) {
      showToast('No open grid space fits that table size');
      return;
    }
    setActiveTemplate(template);
    setMobileView('floor');
  };

  const handleDeleteTable = (tableId: string) => {
    const target = state.tables.find((t) => t.id === tableId);
    if (!target) return;
    pushLayoutSnapshot(state.tables);
    setState((prev) => ({
      ...prev,
      tables: prev.tables.filter((t) => t.id !== tableId),
    }));
    if (selectedTableId === tableId) setSelectedTableId(null);
    showToast(`Removed Table ${target.label}`, () => {
      setState((prev) => ({
        ...prev,
        tables: [...prev.tables, target],
      }));
    });
  };

  const handleUndoLayout = () => {
    if (layoutHistory.length === 0) return;
    const previous = layoutHistory[layoutHistory.length - 1];
    setLayoutHistory((prev) => prev.slice(0, -1));
    setState((prev) => ({ ...prev, tables: previous }));
    showToast('Undid layout change');
  };

  const canResizeOrRotate = (table: DiningTable, nextW: number, nextH: number) =>
    isPlacementValid(
      { x: table.x, y: table.y, w: nextW, h: nextH },
      state.tables,
      state.gridCols,
      state.gridRows,
      table.id
    );

  const handleResetDefault = () => {
    const fresh = createDefaultState(Date.now());
    const previous = state;
    setState(fresh);
    setSelectedTableId(null);
    setSeatingPartyId(null);
    setActiveTemplate(null);
    setLayoutHistory([]);
    setConfirmReset(false);
    showToast('Restored default floor plan & shift', () => {
      setState(previous);
    });
  };

  // --- Waitlist actions ---
  const handleOpenAddForm = () => {
    setEditingEntryId(null);
    setSelectedTableId(null);
    setFormOpen(true);
    setMobileView('waitlist');
  };

  const handleStartEditEntry = (id: string) => {
    setEditingEntryId(id);
    setFormOpen(true);
  };

  const handleAddEntry = (entry: Omit<WaitlistEntry, 'id' | 'addedAt'>) => {
    const newEntry: WaitlistEntry = {
      ...entry,
      id: `w-${state.nextWaitlistSeq}`,
      addedAt: Date.now(),
    };
    setState((prev) => ({
      ...prev,
      waitlist: [...prev.waitlist, newEntry],
      nextWaitlistSeq: prev.nextWaitlistSeq + 1,
    }));
    showToast(`Added ${entry.name} (${entry.partySize}p) to waitlist`);
  };

  const handleUpdateEntry = (
    id: string,
    patch: Omit<WaitlistEntry, 'id' | 'addedAt'>
  ) => {
    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.map((w) => (w.id === id ? { ...w, ...patch } : w)),
    }));
    showToast(`Updated ${patch.name}`);
  };

  const handleRemoveEntry = (id: string) => {
    const target = state.waitlist.find((w) => w.id === id);
    if (!target) return;
    if (seatingPartyId === id) setSeatingPartyId(null);
    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.filter((w) => w.id !== id),
    }));
    showToast(`Removed ${target.name} from waitlist`, () => {
      setState((prev) => ({
        ...prev,
        waitlist: [...prev.waitlist, target],
      }));
    });
  };

  const handleStartSeatingParty = (id: string | null) => {
    setSeatingPartyId(id);
    if (id) {
      setMode('service');
      setActiveTemplate(null);
      setMobileView('floor');
    }
  };

  const handleSeatPartyAtTable = (partyId: string, tableId: string) => {
    const party = state.waitlist.find((w) => w.id === partyId);
    const table = state.tables.find((t) => t.id === tableId);
    if (!party || !table) return;
    const now = Date.now();
    const logEntry = {
      id: `log-${now}`,
      waitlistId: party.id,
      guestName: party.name,
      partySize: party.partySize,
      tableId: table.id,
      tableLabel: table.label,
      seatedAt: now,
      notes: party.notes,
      phone: party.phone,
      zonePref: party.zonePref,
      quotedMinutes: party.quotedMinutes,
      addedAt: party.addedAt,
    };

    setState((prev) => ({
      ...prev,
      waitlist: prev.waitlist.filter((w) => w.id !== partyId),
      seatedLog: [logEntry, ...prev.seatedLog].slice(0, 20),
      tables: prev.tables.map((t) =>
        t.id === tableId
          ? {
              ...t,
              state: 'seated',
              seatedAt: now,
              clearingAt: null,
              guestName: party.name,
              partySize: party.partySize,
              notes: party.notes,
            }
          : t
      ),
    }));
    setSeatingPartyId(null);
    setSelectedTableId(tableId);
    showToast(`Seated ${party.name} at Table ${table.label}`, () => {
      handleUndoSeatedLog(logEntry.id);
    });
  };

  const handleUndoSeatedLog = (logId: string) => {
    setState((prev) => {
      const entry = prev.seatedLog.find((l) => l.id === logId);
      if (!entry) return prev;
      const restoredWaitlist: WaitlistEntry = {
        id: entry.waitlistId,
        name: entry.guestName,
        partySize: entry.partySize,
        phone: entry.phone,
        zonePref: entry.zonePref,
        quotedMinutes: entry.quotedMinutes,
        notes: entry.notes,
        addedAt: entry.addedAt,
      };
      const alreadyWaiting = prev.waitlist.some((w) => w.id === restoredWaitlist.id);
      return {
        ...prev,
        seatedLog: prev.seatedLog.filter((l) => l.id !== logId),
        waitlist: alreadyWaiting
          ? prev.waitlist
          : [...prev.waitlist, restoredWaitlist],
        tables: prev.tables.map((t) =>
          t.id === entry.tableId && t.guestName === entry.guestName
            ? {
                ...t,
                state: 'open',
                seatedAt: null,
                clearingAt: null,
                guestName: '',
                partySize: 0,
                notes: '',
              }
            : t
        ),
      };
    });
  };

  return (
    <div className="flex h-dvh flex-col overflow-hidden bg-[#F5F6F3] text-[#181A17]">
      {/* Top Bar Contract: 3 zones separated by gap-8 */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-8 border-b border-[#DCE0D9] bg-white px-4 sm:px-6">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#top"
          onClick={(e) => {
            e.preventDefault();
            setZoneFilter('All');
            setMode('service');
            setSeatingPartyId(null);
            setActiveTemplate(null);
          }}
          className="whitespace-nowrap shrink-0 font-display text-lg font-bold tracking-tight text-[#181A17]"
        >
          Hostline
        </a>

        {/* Zone 2: Clean single-line zone navigation links */}
        <nav
          aria-label="Dining zones"
          className="hidden items-center gap-6 md:flex"
        >
          {ZONE_NAV_ITEMS.map((item) => {
            const active = zoneFilter === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setZoneFilter(item.id)}
                className={[
                  'relative whitespace-nowrap shrink-0 py-1 text-sm font-medium transition-colors',
                  active
                    ? 'text-[#181A17]'
                    : 'text-[#6B7068] hover:text-[#181A17]',
                ].join(' ')}
              >
                {item.label}
                {active && (
                  <span
                    aria-hidden="true"
                    className="absolute inset-x-0 -bottom-[17px] h-[2px] bg-[#181A17]"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex shrink-0 items-center">
          <button
            type="button"
            onClick={handleOpenAddForm}
            className="inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 rounded-lg bg-[#181A17] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#32352F] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A17] focus-visible:ring-offset-2"
          >
            <Plus className="h-3.5 w-3.5" />
            Add Walk-in
          </button>
        </div>
      </header>

      {/* Workspace Toolbar: Mode toggle, summary metrics, or edit palette */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[#DCE0D9] bg-[#FAFBF8] px-4 py-2.5 sm:px-6">
        <div className="flex flex-wrap items-center gap-4">
          <div
            role="tablist"
            aria-label="Workspace mode"
            className="flex items-center gap-1 rounded-lg bg-[#EBEDE8] p-1"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'service'}
              onClick={() => handleSwitchMode('service')}
              className={[
                'whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'service'
                  ? 'bg-white text-[#181A17] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                  : 'text-[#575B54] hover:text-[#181A17]',
              ].join(' ')}
            >
              Service
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={mode === 'edit'}
              onClick={() => handleSwitchMode('edit')}
              className={[
                'whitespace-nowrap shrink-0 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors',
                mode === 'edit'
                  ? 'bg-white text-[#181A17] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                  : 'text-[#575B54] hover:text-[#181A17]',
              ].join(' ')}
            >
              Edit Floor
            </button>
          </div>

          {mode === 'service' ? (
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-xs text-[#575B54]">
              <span className="font-mono font-medium text-[#15803D] tabular-nums">
                {counts.open} Open
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-[#1D4ED8] tabular-nums">
                {counts.seated} Seated
              </span>
              <span aria-hidden="true">·</span>
              <span className="font-mono font-medium text-[#B45309] tabular-nums">
                {counts.clearing} Clearing
              </span>
              <span aria-hidden="true" className="hidden sm:inline">·</span>
              <span className="hidden font-mono text-[#6B7068] tabular-nums sm:inline">
                {counts.seatedCovers}/{counts.totalSeats} seats
              </span>
            </div>
          ) : (
            <div className="thin-scroll flex items-center gap-1.5 overflow-x-auto pb-0.5 sm:pb-0">
              {TABLE_TEMPLATES.map((tpl) => {
                const isActive = activeTemplate?.id === tpl.id;
                return (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() =>
                      isActive
                        ? setActiveTemplate(null)
                        : handleQuickAddTemplate(tpl)
                    }
                    className={[
                      'whitespace-nowrap shrink-0 rounded-md border px-2.5 py-1.5 text-[11px] font-medium transition-colors',
                      isActive
                        ? 'border-[#181A17] bg-[#181A17] text-white'
                        : 'border-[#D4D8D1] bg-white text-[#3F433D] hover:border-[#181A17] hover:text-[#181A17]',
                    ].join(' ')}
                  >
                    + {tpl.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right toolbar controls */}
        <div className="flex shrink-0 items-center gap-2">
          {mode === 'edit' && (
            <button
              type="button"
              onClick={handleUndoLayout}
              disabled={layoutHistory.length === 0}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#181A17] transition-colors hover:bg-[#F1F2EE] disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Undo2 className="h-3.5 w-3.5" />
              Undo
            </button>
          )}

          {confirmReset ? (
            <div className="flex items-center gap-1.5">
              <span className="hidden text-xs text-[#575B54] sm:inline">
                Reset sample floor?
              </span>
              <button
                type="button"
                onClick={handleResetDefault}
                className="whitespace-nowrap rounded-md bg-[#B91C1C] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#991B1B]"
              >
                Reset
              </button>
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="whitespace-nowrap rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#575B54] hover:text-[#181A17]"
              >
                Cancel
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmReset(true)}
              className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#575B54] transition-colors hover:bg-[#F1F2EE] hover:text-[#181A17]"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset shift
            </button>
          )}
        </div>
      </div>

      {/* Mobile Zone Filter & View Switcher */}
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[#DCE0D9] bg-white px-4 py-2 lg:hidden">
        <div className="flex items-center gap-1 rounded-lg bg-[#EBEDE8] p-0.5">
          <button
            type="button"
            onClick={() => setMobileView('floor')}
            className={[
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold',
              mobileView === 'floor'
                ? 'bg-white text-[#181A17] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                : 'text-[#575B54]',
            ].join(' ')}
          >
            <LayoutGrid className="h-3.5 w-3.5" />
            Floor
          </button>
          <button
            type="button"
            onClick={() => setMobileView('waitlist')}
            className={[
              'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-semibold',
              mobileView === 'waitlist'
                ? 'bg-white text-[#181A17] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                : 'text-[#575B54]',
            ].join(' ')}
          >
            <Users className="h-3.5 w-3.5" />
            Waitlist ({state.waitlist.length})
          </button>
        </div>

        <select
          aria-label="Filter dining zone"
          value={zoneFilter}
          onChange={(e) => setZoneFilter(e.target.value as ZoneFilter)}
          className="rounded-md border border-[#D4D8D1] bg-[#FAFBF8] px-2.5 py-1.5 text-xs font-medium text-[#181A17]"
        >
          {ZONE_NAV_ITEMS.map((z) => (
            <option key={z.id} value={z.id}>
              {z.label}
            </option>
          ))}
        </select>
      </div>

      {/* Main Split Workspace */}
      <main className="flex min-h-0 flex-1 overflow-hidden">
        {/* Floor Map Canvas */}
        <section
          aria-label="Dining room floor map"
          className={[
            'min-h-0 min-w-0 flex-1 flex-col p-3 sm:p-4 lg:flex',
            mobileView === 'floor' ? 'flex' : 'hidden',
          ].join(' ')}
        >
          <FloorGrid
            tables={state.tables}
            gridCols={state.gridCols}
            gridRows={state.gridRows}
            nowMs={nowMs}
            mode={mode}
            zoneFilter={zoneFilter}
            selectedTableId={selectedTableId}
            activeTemplate={activeTemplate}
            seatingParty={seatingParty}
            onSelectTable={(id) => {
              setSelectedTableId(id);
              if (id && formOpen) {
                setFormOpen(false);
                setEditingEntryId(null);
              }
            }}
            onQuickCycleTable={handleQuickCycleTable}
            onMoveTable={handleMoveTable}
            onPlaceTemplate={handlePlaceTemplate}
            onCancelTemplate={() => setActiveTemplate(null)}
            onSeatPartyAtTable={handleSeatPartyAtTable}
            onCancelSeating={() => setSeatingPartyId(null)}
          />
        </section>

        {/* Operational Right Rail: Table Inspector + Walk-in Waitlist */}
        <aside
          aria-label="Table details and waitlist"
          className={[
            'min-h-0 w-full shrink-0 flex-col border-l border-[#DCE0D9] bg-white lg:flex lg:w-[376px] xl:w-[400px]',
            mobileView === 'waitlist' ? 'flex' : 'hidden',
          ].join(' ')}
        >
          {selectedTable && (
            <TableInspector
              table={selectedTable}
              nowMs={nowMs}
              mode={mode}
              matchingWaitlist={matchingWaitlistForSelected}
              onClose={() => setSelectedTableId(null)}
              onSetState={handleSetTableState}
              onAdjustSeatedAt={handleAdjustSeatedAt}
              onResetTimer={handleResetTimer}
              onUpdateTable={handleUpdateTable}
              onSeatPartyAtTable={handleSeatPartyAtTable}
              onDeleteTable={handleDeleteTable}
              canResizeOrRotate={canResizeOrRotate}
            />
          )}

          <WaitlistPanel
            waitlist={state.waitlist}
            tables={state.tables}
            seatedLog={state.seatedLog}
            nowMs={nowMs}
            formOpen={formOpen}
            editingEntryId={editingEntryId}
            seatingPartyId={seatingPartyId}
            onOpenAddForm={handleOpenAddForm}
            onCloseForm={() => {
              setFormOpen(false);
              setEditingEntryId(null);
            }}
            onStartEditEntry={handleStartEditEntry}
            onAddEntry={handleAddEntry}
            onUpdateEntry={handleUpdateEntry}
            onRemoveEntry={handleRemoveEntry}
            onStartSeatingParty={handleStartSeatingParty}
            onSeatPartyAtTable={handleSeatPartyAtTable}
            onUndoSeatedLog={handleUndoSeatedLog}
          />
        </aside>
      </main>

      {/* Non-blocking Action Toast with Undo */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 left-4 z-50 flex items-center gap-3 rounded-lg bg-[#181A17] px-4 py-2.5 text-xs font-medium text-white shadow-lg"
        >
          <span>{toast.text}</span>
          {toast.undo && (
            <button
              type="button"
              onClick={() => {
                toast.undo?.();
                setToast(null);
              }}
              className="rounded border border-white/25 px-2 py-0.5 text-[11px] font-semibold text-white hover:bg-white/15"
            >
              Undo
            </button>
          )}
          <button
            type="button"
            aria-label="Dismiss message"
            onClick={() => setToast(null)}
            className="text-white/60 hover:text-white"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
}
