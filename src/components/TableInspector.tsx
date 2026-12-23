import React, { useState } from 'react';
import {
  Check,
  Clock,
  Minus,
  Plus,
  RotateCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  DiningTable,
  DiningZone,
  TableShape,
  TableState,
  WaitlistEntry,
  WorkspaceMode,
} from '../types/host';
import { DINING_ZONES, SERVERS } from '../data/defaultLayout';
import {
  elapsedMinutes,
  formatElapsedClock,
  getTurnStatus,
} from '../utils/floor';

interface TableInspectorProps {
  table: DiningTable;
  nowMs: number;
  mode: WorkspaceMode;
  matchingWaitlist: WaitlistEntry[];
  onClose: () => void;
  onSetState: (tableId: string, state: TableState) => void;
  onAdjustSeatedAt: (tableId: string, deltaMinutes: number) => void;
  onResetTimer: (tableId: string) => void;
  onUpdateTable: (tableId: string, patch: Partial<DiningTable>) => void;
  onSeatPartyAtTable: (partyId: string, tableId: string) => void;
  onDeleteTable: (tableId: string) => void;
  canResizeOrRotate: (table: DiningTable, nextW: number, nextH: number) => boolean;
}

const SHAPE_OPTIONS: { value: TableShape; label: string }[] = [
  { value: 'round', label: 'Round' },
  { value: 'square', label: 'Square' },
  { value: 'rectangle', label: 'Rect' },
  { value: 'booth', label: 'Booth' },
  { value: 'bar', label: 'Bar' },
];

export const TableInspector: React.FC<TableInspectorProps> = ({
  table,
  nowMs,
  mode,
  matchingWaitlist,
  onClose,
  onSetState,
  onAdjustSeatedAt,
  onResetTimer,
  onUpdateTable,
  onSeatPartyAtTable,
  onDeleteTable,
  canResizeOrRotate,
}) => {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const turnStatus = getTurnStatus(table, nowMs);
  const seatedClock = formatElapsedClock(table.seatedAt, nowMs);
  const clearingClock = formatElapsedClock(table.clearingAt, nowMs);
  const waitTurnLabel =
    turnStatus === 'overdue'
      ? 'Overdue turn'
      : turnStatus === 'warning'
      ? 'Turning soon'
      : 'On pace';

  const handleRotate = () => {
    const nextRotation: 0 | 90 = table.rotation === 0 ? 90 : 0;
    const swappedW = table.h;
    const swappedH = table.w;
    if (swappedW !== swappedH && canResizeOrRotate(table, swappedW, swappedH)) {
      onUpdateTable(table.id, {
        rotation: nextRotation,
        w: swappedW,
        h: swappedH,
      });
    } else {
      onUpdateTable(table.id, { rotation: nextRotation });
    }
  };

  const handleResize = (dw: number, dh: number) => {
    const nextW = Math.max(1, Math.min(6, table.w + dw));
    const nextH = Math.max(1, Math.min(4, table.h + dh));
    if (nextW === table.w && nextH === table.h) return;
    if (canResizeOrRotate(table, nextW, nextH)) {
      onUpdateTable(table.id, { w: nextW, h: nextH });
    }
  };

  return (
    <div className="border-b border-[#DCE0D9] bg-white px-4 py-3.5">
      {/* Header row */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <h2 className="font-display text-base font-semibold tracking-tight text-[#181A17]">
              Table {table.label}
            </h2>
            <span className="font-mono text-xs text-[#6B7068] tabular-nums">
              {table.seats} {table.seats === 1 ? 'seat' : 'seats'} · {table.zone}
            </span>
          </div>
          {mode === 'service' && (
            <p className="mt-0.5 text-xs text-[#575B54]">
              {table.state === 'seated'
                ? `${waitTurnLabel} · Server ${table.server}`
                : table.state === 'clearing'
                ? `Clearing for ${clearingClock} · Server ${table.server}`
                : `Ready to seat · Server ${table.server}`}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close table details"
          className="rounded-md p-1.5 text-[#6B7068] transition-colors hover:bg-[#F2F3EF] hover:text-[#181A17]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {mode === 'service' ? (
        <div className="mt-3 space-y-3">
          {/* Interactive State Switcher */}
          <div
            role="group"
            aria-label="Table state"
            className="grid grid-cols-3 gap-1 rounded-lg bg-[#F1F2EE] p-1"
          >
            {(['open', 'seated', 'clearing'] as TableState[]).map((st) => {
              const active = table.state === st;
              const activeClass =
                st === 'open'
                  ? 'bg-white text-[#15803D] ring-1 ring-[#86EFAC]'
                  : st === 'seated'
                  ? 'bg-white text-[#1D4ED8] ring-1 ring-[#93C5FD]'
                  : 'bg-white text-[#B45309] ring-1 ring-[#FCD34D]';
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onSetState(table.id, st)}
                  className={[
                    'whitespace-nowrap rounded-md px-2 py-2 text-xs font-semibold capitalize transition-colors',
                    active
                      ? activeClass
                      : 'text-[#575B54] hover:text-[#181A17]',
                  ].join(' ')}
                >
                  {st}
                </button>
              );
            })}
          </div>

          {table.state === 'seated' && (
            <>
              {/* Elapsed clock & quick time adjustment */}
              <div className="flex items-center justify-between gap-2 rounded-lg border border-[#E5E8E2] bg-[#FAFBF8] px-3 py-2">
                <div className="flex items-center gap-2">
                  <Clock
                    className={`h-4 w-4 shrink-0 ${
                      turnStatus === 'overdue'
                        ? 'text-[#DC2626]'
                        : turnStatus === 'warning'
                        ? 'text-[#D97706]'
                        : 'text-[#1D4ED8]'
                    }`}
                  />
                  <div>
                    <div
                      className={`font-mono text-sm font-semibold leading-none tabular-nums ${
                        turnStatus === 'overdue'
                          ? 'text-[#991B1B]'
                          : turnStatus === 'warning'
                          ? 'text-[#9A3412]'
                          : 'text-[#1E3A8A]'
                      }`}
                    >
                      {seatedClock}
                    </div>
                    <div className="mt-0.5 text-[10px] text-[#6B7068]">
                      Elapsed seating time
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => onAdjustSeatedAt(table.id, -5)}
                    className="rounded border border-[#D4D8D1] bg-white px-2 py-1 font-mono text-[10px] font-medium text-[#181A17] hover:bg-[#F2F3EF]"
                    title="Subtract 5 minutes"
                  >
                    -5m
                  </button>
                  <button
                    type="button"
                    onClick={() => onAdjustSeatedAt(table.id, 5)}
                    className="rounded border border-[#D4D8D1] bg-white px-2 py-1 font-mono text-[10px] font-medium text-[#181A17] hover:bg-[#F2F3EF]"
                    title="Add 5 minutes"
                  >
                    +5m
                  </button>
                  <button
                    type="button"
                    onClick={() => onResetTimer(table.id)}
                    className="rounded border border-[#D4D8D1] bg-white px-2 py-1 text-[10px] font-medium text-[#575B54] hover:bg-[#F2F3EF] hover:text-[#181A17]"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {/* Guest details */}
              <div className="grid grid-cols-2 gap-2">
                <label className="col-span-2 block">
                  <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                    Party name
                  </span>
                  <input
                    type="text"
                    value={table.guestName}
                    onChange={(e) =>
                      onUpdateTable(table.id, { guestName: e.target.value })
                    }
                    placeholder="Walk-in"
                    className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-sm text-[#181A17] placeholder:text-[#9CA198] focus:border-[#181A17] focus:outline-none"
                  />
                </label>

                <div>
                  <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                    Party size
                  </span>
                  <div className="flex items-center justify-between rounded-md border border-[#D4D8D1] bg-white px-1 py-0.5">
                    <button
                      type="button"
                      aria-label="Decrease party size"
                      onClick={() =>
                        onUpdateTable(table.id, {
                          partySize: Math.max(1, (table.partySize || 1) - 1),
                        })
                      }
                      className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF] hover:text-[#181A17]"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="font-mono text-sm font-medium tabular-nums">
                      {table.partySize || table.seats}
                    </span>
                    <button
                      type="button"
                      aria-label="Increase party size"
                      onClick={() =>
                        onUpdateTable(table.id, {
                          partySize: Math.min(16, (table.partySize || 0) + 1),
                        })
                      }
                      className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF] hover:text-[#181A17]"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                    Server
                  </span>
                  <select
                    value={table.server}
                    onChange={(e) =>
                      onUpdateTable(table.id, { server: e.target.value })
                    }
                    className="w-full rounded-md border border-[#D4D8D1] bg-white px-2 py-1.5 text-sm text-[#181A17] focus:border-[#181A17] focus:outline-none"
                  >
                    {SERVERS.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="col-span-2 block">
                  <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                    Notes
                  </span>
                  <input
                    type="text"
                    value={table.notes}
                    onChange={(e) =>
                      onUpdateTable(table.id, { notes: e.target.value })
                    }
                    placeholder="Allergy, celebration, check status..."
                    className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-xs text-[#181A17] placeholder:text-[#9CA198] focus:border-[#181A17] focus:outline-none"
                  />
                </label>
              </div>
            </>
          )}

          {table.state === 'clearing' && (
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#FCD34D] bg-[#FFFBEB] px-3 py-2.5">
              <div className="text-xs text-[#78350F]">
                <span className="font-semibold">Being reset</span>
                <span aria-hidden="true" className="mx-1.5">·</span>
                <span className="font-mono tabular-nums">{clearingClock}</span>
              </div>
              <button
                type="button"
                onClick={() => onSetState(table.id, 'open')}
                className="inline-flex items-center gap-1 whitespace-nowrap rounded-md bg-[#181A17] px-3 py-1.5 text-xs font-medium text-white transition-colors hover:bg-[#32352F]"
              >
                <Check className="h-3.5 w-3.5" />
                Mark Open
              </button>
            </div>
          )}

          {table.state === 'open' && matchingWaitlist.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-medium text-[#575B54]">
                Matching parties waiting
              </div>
              <div className="divide-y divide-[#ECEEE9] rounded-lg border border-[#E5E8E2]">
                {matchingWaitlist.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="flex items-center justify-between gap-2 px-3 py-2"
                  >
                    <div className="min-w-0">
                      <div className="truncate text-xs font-semibold text-[#181A17]">
                        {entry.name}
                      </div>
                      <div className="font-mono text-[10px] text-[#6B7068] tabular-nums">
                        {entry.partySize}p · {elapsedMinutes(entry.addedAt, nowMs)}m wait
                        {entry.zonePref !== 'Any' ? ` · ${entry.zonePref}` : ''}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => onSeatPartyAtTable(entry.id, table.id)}
                      className="shrink-0 whitespace-nowrap rounded-md bg-[#15803D] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:bg-[#166534]"
                    >
                      Seat
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {table.state === 'open' && matchingWaitlist.length === 0 && (
            <div className="rounded-lg border border-dashed border-[#D4D8D1] bg-[#FAFBF8] px-3 py-2.5 text-xs text-[#575B54]">
              No waitlist parties currently fit up to {table.seats} seats. Click{' '}
              <span className="font-medium text-[#181A17]">Seated</span> to seat a walk-in directly.
            </div>
          )}
        </div>
      ) : (
        /* Edit Floor Inspector */
        <div className="mt-3 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Label
              </span>
              <input
                type="text"
                maxLength={8}
                value={table.label}
                onChange={(e) =>
                  onUpdateTable(table.id, { label: e.target.value })
                }
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 font-mono text-sm text-[#181A17] focus:border-[#181A17] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Zone
              </span>
              <select
                value={table.zone}
                onChange={(e) =>
                  onUpdateTable(table.id, { zone: e.target.value as DiningZone })
                }
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2 py-1.5 text-sm text-[#181A17] focus:border-[#181A17] focus:outline-none"
              >
                {DINING_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div>
            <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
              Shape
            </span>
            <div className="grid grid-cols-5 gap-1 rounded-lg bg-[#F1F2EE] p-1">
              {SHAPE_OPTIONS.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => onUpdateTable(table.id, { shape: opt.value })}
                  className={[
                    'rounded-md py-1.5 text-[11px] font-medium transition-colors',
                    table.shape === opt.value
                      ? 'bg-white text-[#181A17] ring-1 ring-[#D4D8D1]'
                      : 'text-[#575B54] hover:text-[#181A17]',
                  ].join(' ')}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Seats
              </span>
              <div className="flex items-center justify-between rounded-md border border-[#D4D8D1] bg-white px-1 py-0.5">
                <button
                  type="button"
                  aria-label="Decrease seats"
                  onClick={() =>
                    onUpdateTable(table.id, { seats: Math.max(1, table.seats - 1) })
                  }
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-xs font-medium tabular-nums">
                  {table.seats}
                </span>
                <button
                  type="button"
                  aria-label="Increase seats"
                  onClick={() =>
                    onUpdateTable(table.id, { seats: Math.min(12, table.seats + 1) })
                  }
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Width
              </span>
              <div className="flex items-center justify-between rounded-md border border-[#D4D8D1] bg-white px-1 py-0.5">
                <button
                  type="button"
                  aria-label="Narrower"
                  onClick={() => handleResize(-1, 0)}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-xs font-medium tabular-nums">
                  {table.w}
                </span>
                <button
                  type="button"
                  aria-label="Wider"
                  onClick={() => handleResize(1, 0)}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>

            <div>
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Height
              </span>
              <div className="flex items-center justify-between rounded-md border border-[#D4D8D1] bg-white px-1 py-0.5">
                <button
                  type="button"
                  aria-label="Shorter"
                  onClick={() => handleResize(0, -1)}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Minus className="h-3 w-3" />
                </button>
                <span className="font-mono text-xs font-medium tabular-nums">
                  {table.h}
                </span>
                <button
                  type="button"
                  aria-label="Taller"
                  onClick={() => handleResize(0, 1)}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Plus className="h-3 w-3" />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleRotate}
              className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#D4D8D1] bg-white px-3 py-1.5 text-xs font-medium text-[#181A17] transition-colors hover:bg-[#F2F3EF]"
            >
              <RotateCw className="h-3.5 w-3.5" />
              Rotate ({table.rotation}°)
            </button>

            {confirmDelete ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-md px-2 py-1.5 text-xs text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteTable(table.id);
                    setConfirmDelete(false);
                  }}
                  className="rounded-md bg-[#DC2626] px-2.5 py-1.5 text-xs font-medium text-white hover:bg-[#B91C1C]"
                >
                  Delete
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-[#FECACA] bg-[#FEF2F2] px-3 py-1.5 text-xs font-medium text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Remove
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
