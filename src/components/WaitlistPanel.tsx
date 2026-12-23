import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  Minus,
  Pencil,
  Plus,
  Search,
  Trash2,
  Undo2,
  X,
} from 'lucide-react';
import {
  DiningTable,
  DiningZone,
  PartySizeFilter,
  SeatedLogEntry,
  WaitlistEntry,
} from '../types/host';
import { DINING_ZONES } from '../data/defaultLayout';
import {
  elapsedMinutes,
  estimateWaitMinutes,
  findBestMatchingTable,
  matchesPartySizeFilter,
} from '../utils/floor';

interface WaitlistPanelProps {
  waitlist: WaitlistEntry[];
  tables: DiningTable[];
  seatedLog: SeatedLogEntry[];
  nowMs: number;
  formOpen: boolean;
  editingEntryId: string | null;
  seatingPartyId: string | null;
  onOpenAddForm: () => void;
  onCloseForm: () => void;
  onStartEditEntry: (id: string) => void;
  onAddEntry: (entry: Omit<WaitlistEntry, 'id' | 'addedAt'>) => void;
  onUpdateEntry: (id: string, patch: Omit<WaitlistEntry, 'id' | 'addedAt'>) => void;
  onRemoveEntry: (id: string) => void;
  onStartSeatingParty: (id: string | null) => void;
  onSeatPartyAtTable: (partyId: string, tableId: string) => void;
  onUndoSeatedLog: (logId: string) => void;
}

const SIZE_FILTERS: { id: PartySizeFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: '1-2', label: '1–2' },
  { id: '3-4', label: '3–4' },
  { id: '5-6', label: '5–6' },
  { id: '7+', label: '7+' },
];

export const WaitlistPanel: React.FC<WaitlistPanelProps> = ({
  waitlist,
  tables,
  seatedLog,
  nowMs,
  formOpen,
  editingEntryId,
  seatingPartyId,
  onOpenAddForm,
  onCloseForm,
  onStartEditEntry,
  onAddEntry,
  onUpdateEntry,
  onRemoveEntry,
  onStartSeatingParty,
  onSeatPartyAtTable,
  onUndoSeatedLog,
}) => {
  const [sizeFilter, setSizeFilter] = useState<PartySizeFilter>('all');
  const [sortBy, setSortBy] = useState<'wait' | 'size'>('wait');
  const [query, setQuery] = useState('');
  const [showLog, setShowLog] = useState(false);

  // Form fields
  const [name, setName] = useState('');
  const [partySize, setPartySize] = useState(2);
  const [zonePref, setZonePref] = useState<'Any' | DiningZone>('Any');
  const [quotedMinutes, setQuotedMinutes] = useState(15);
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');
  const [quoteTouched, setQuoteTouched] = useState(false);
  const [formError, setFormError] = useState('');

  const editingEntry = useMemo(
    () => waitlist.find((w) => w.id === editingEntryId) ?? null,
    [waitlist, editingEntryId]
  );

  // Sync form fields when opening add or edit mode
  useEffect(() => {
    if (!formOpen) return;
    setFormError('');
    if (editingEntry) {
      setName(editingEntry.name);
      setPartySize(editingEntry.partySize);
      setZonePref(editingEntry.zonePref);
      setQuotedMinutes(editingEntry.quotedMinutes);
      setPhone(editingEntry.phone);
      setNotes(editingEntry.notes);
      setQuoteTouched(true);
    } else {
      setName('');
      setPartySize(2);
      setZonePref('Any');
      setPhone('');
      setNotes('');
      setQuoteTouched(false);
      setQuotedMinutes(estimateWaitMinutes(tables, waitlist, 2, 'Any'));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formOpen, editingEntryId]);

  // Auto-recompute smart quote while adding a new walk-in
  useEffect(() => {
    if (!formOpen || editingEntry || quoteTouched) return;
    setQuotedMinutes(estimateWaitMinutes(tables, waitlist, partySize, zonePref));
  }, [formOpen, editingEntry, quoteTouched, partySize, zonePref, tables, waitlist]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError('Enter a guest or party name.');
      return;
    }
    const payload = {
      name: trimmed,
      partySize: Math.max(1, Math.min(16, partySize)),
      zonePref,
      quotedMinutes: Math.max(0, Math.min(180, quotedMinutes)),
      phone: phone.trim(),
      notes: notes.trim(),
    };
    if (editingEntry) {
      onUpdateEntry(editingEntry.id, payload);
    } else {
      onAddEntry(payload);
    }
    onCloseForm();
  };

  const totalCovers = waitlist.reduce((sum, w) => sum + w.partySize, 0);

  const filteredList = useMemo(() => {
    const q = query.trim().toLowerCase();
    return waitlist
      .filter((entry) => matchesPartySizeFilter(entry.partySize, sizeFilter))
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.name.toLowerCase().includes(q) ||
          entry.phone.toLowerCase().includes(q) ||
          entry.notes.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'size') {
          if (b.partySize !== a.partySize) return b.partySize - a.partySize;
          return a.addedAt - b.addedAt;
        }
        return a.addedAt - b.addedAt;
      });
  }, [waitlist, sizeFilter, query, sortBy]);

  return (
    <div className="flex min-h-0 flex-1 flex-col bg-white">
      {/* Waitlist Header */}
      <div className="flex items-center justify-between gap-2 border-b border-[#ECEEE9] px-4 py-3">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#181A17]">
            Walk-in Waitlist
          </h2>
          <p className="mt-0.5 font-mono text-[11px] text-[#6B7068] tabular-nums">
            {waitlist.length} {waitlist.length === 1 ? 'party' : 'parties'} · {totalCovers}{' '}
            {totalCovers === 1 ? 'cover' : 'covers'}
          </p>
        </div>
        <button
          type="button"
          onClick={formOpen && !editingEntry ? onCloseForm : onOpenAddForm}
          className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border border-[#D4D8D1] bg-[#FAFBF8] px-2.5 py-1.5 text-xs font-medium text-[#181A17] transition-colors hover:bg-[#ECEEE9]"
        >
          {formOpen && !editingEntry ? (
            <>
              <X className="h-3.5 w-3.5" />
              Close
            </>
          ) : (
            <>
              <Plus className="h-3.5 w-3.5" />
              Add party
            </>
          )}
        </button>
      </div>

      {/* Slide-down Add/Edit Walk-in Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          className="space-y-2.5 border-b border-[#DCE0D9] bg-[#F7F8F5] px-4 py-3.5"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#181A17]">
              {editingEntry ? `Edit ${editingEntry.name}` : 'New walk-in party'}
            </span>
            <button
              type="button"
              onClick={onCloseForm}
              className="text-xs text-[#6B7068] hover:text-[#181A17]"
            >
              Cancel
            </button>
          </div>

          <label className="block">
            <span className="sr-only">Guest name</span>
            <input
              type="text"
              autoFocus
              value={name}
              onChange={(e) => {
                setName(e.target.value);
                if (formError) setFormError('');
              }}
              placeholder="Guest name *"
              className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-2 text-sm text-[#181A17] placeholder:text-[#8E938B] focus:border-[#181A17] focus:outline-none"
            />
            {formError && (
              <span className="mt-1 block text-[11px] font-medium text-[#B91C1C]">
                {formError}
              </span>
            )}
          </label>

          {/* Party size stepper + quick picks */}
          <div>
            <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
              Party size
            </span>
            <div className="flex items-center gap-1.5">
              <div className="flex items-center justify-between rounded-md border border-[#D4D8D1] bg-white px-1 py-0.5">
                <button
                  type="button"
                  aria-label="Decrease party size"
                  onClick={() => setPartySize((s) => Math.max(1, s - 1))}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-7 text-center font-mono text-sm font-semibold tabular-nums">
                  {partySize}
                </span>
                <button
                  type="button"
                  aria-label="Increase party size"
                  onClick={() => setPartySize((s) => Math.min(16, s + 1))}
                  className="rounded p-1 text-[#575B54] hover:bg-[#F2F3EF]"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>
              {[2, 4, 6].map((quick) => (
                <button
                  key={quick}
                  type="button"
                  onClick={() => setPartySize(quick)}
                  className={[
                    'rounded-md border px-2.5 py-1.5 font-mono text-xs font-medium tabular-nums transition-colors',
                    partySize === quick
                      ? 'border-[#181A17] bg-[#181A17] text-white'
                      : 'border-[#D4D8D1] bg-white text-[#575B54] hover:text-[#181A17]',
                  ].join(' ')}
                >
                  {quick}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Zone preference
              </span>
              <select
                value={zonePref}
                onChange={(e) =>
                  setZonePref(e.target.value as 'Any' | DiningZone)
                }
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2 py-1.5 text-xs text-[#181A17] focus:border-[#181A17] focus:outline-none"
              >
                <option value="Any">Any zone</option>
                {DINING_ZONES.map((z) => (
                  <option key={z} value={z}>
                    {z}
                  </option>
                ))}
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Quoted wait (min)
              </span>
              <input
                type="number"
                min={0}
                max={180}
                step={5}
                value={quotedMinutes}
                onChange={(e) => {
                  setQuoteTouched(true);
                  setQuotedMinutes(Number(e.target.value) || 0);
                }}
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#181A17] tabular-nums focus:border-[#181A17] focus:outline-none"
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Phone (optional)
              </span>
              <input
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="555-0100"
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 font-mono text-xs text-[#181A17] placeholder:text-[#9CA198] focus:border-[#181A17] focus:outline-none"
              />
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium text-[#575B54]">
                Notes (optional)
              </span>
              <input
                type="text"
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="High chair, booth..."
                className="w-full rounded-md border border-[#D4D8D1] bg-white px-2.5 py-1.5 text-xs text-[#181A17] placeholder:text-[#9CA198] focus:border-[#181A17] focus:outline-none"
              />
            </label>
          </div>

          <button
            type="submit"
            className="w-full rounded-md bg-[#181A17] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#32352F]"
          >
            {editingEntry ? 'Save changes' : 'Add to waitlist'}
          </button>
        </form>
      )}

      {/* Filter & Search Bar */}
      <div className="space-y-2 border-b border-[#ECEEE9] px-4 py-2.5">
        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter waitlist by party size"
            className="flex items-center gap-0.5 rounded-lg bg-[#F1F2EE] p-0.5"
          >
            {SIZE_FILTERS.map((f) => {
              const active = sizeFilter === f.id;
              return (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setSizeFilter(f.id)}
                  className={[
                    'whitespace-nowrap rounded-md px-2 py-1 font-mono text-[11px] font-medium transition-colors tabular-nums',
                    active
                      ? 'bg-white text-[#181A17] shadow-[0_1px_1px_rgba(0,0,0,0.06)]'
                      : 'text-[#575B54] hover:text-[#181A17]',
                  ].join(' ')}
                >
                  {f.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() => setSortBy((s) => (s === 'wait' ? 'size' : 'wait'))}
            className="whitespace-nowrap text-[11px] font-medium text-[#575B54] hover:text-[#181A17]"
          >
            Sort: {sortBy === 'wait' ? 'Wait' : 'Size'}
          </button>
        </div>

        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#8E938B]" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name, phone, or notes"
            className="w-full rounded-md border border-[#E2E5DF] bg-[#FAFBF8] py-1.5 pl-8 pr-7 text-xs text-[#181A17] placeholder:text-[#8E938B] focus:border-[#181A17] focus:bg-white focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-[#8E938B] hover:text-[#181A17]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Waitlist Queue */}
      <div className="thin-scroll flex-1 overflow-y-auto">
        {filteredList.length === 0 ? (
          <div className="px-4 py-10 text-center">
            <p className="text-sm font-medium text-[#3F433D]">
              {waitlist.length === 0
                ? 'No walk-ins waiting'
                : 'No parties match this filter'}
            </p>
            <p className="mt-1 text-xs text-[#6B7068]">
              {waitlist.length === 0
                ? 'Add a party to quote a wait time and match them to an open table.'
                : 'Try clearing the search or selecting All party sizes.'}
            </p>
            {waitlist.length === 0 ? (
              <button
                type="button"
                onClick={onOpenAddForm}
                className="mt-3 rounded-md bg-[#181A17] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#32352F]"
              >
                Add first walk-in
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSizeFilter('all');
                  setQuery('');
                }}
                className="mt-3 rounded-md border border-[#D4D8D1] bg-white px-3 py-1.5 text-xs font-medium text-[#181A17] hover:bg-[#F2F3EF]"
              >
                Reset filters
              </button>
            )}
          </div>
        ) : (
          <ul className="divide-y divide-[#ECEEE9]">
            {filteredList.map((entry) => {
              const waited = elapsedMinutes(entry.addedAt, nowMs);
              const isOverQuote = waited > entry.quotedMinutes;
              const isSelecting = seatingPartyId === entry.id;
              const bestMatch = findBestMatchingTable(
                tables,
                entry.partySize,
                entry.zonePref
              );

              return (
                <li
                  key={entry.id}
                  className={[
                    'px-4 py-3 transition-colors',
                    isSelecting ? 'bg-[#F0FDF4]' : 'hover:bg-[#FAFBF8]',
                  ].join(' ')}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-baseline gap-2">
                        <span className="truncate text-sm font-semibold text-[#181A17]">
                          {entry.name}
                        </span>
                        <span className="shrink-0 font-mono text-xs font-semibold text-[#3F433D] tabular-nums">
                          {entry.partySize}p
                        </span>
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-[11px] text-[#575B54]">
                        <span>{entry.zonePref === 'Any' ? 'Any zone' : entry.zonePref}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">
                          Quoted {entry.quotedMinutes}m
                        </span>
                        {entry.phone && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="font-mono tabular-nums">{entry.phone}</span>
                          </>
                        )}
                      </div>
                      {entry.notes && (
                        <p className="mt-1 text-[11px] text-[#6B7068]">
                          {entry.notes}
                        </p>
                      )}
                    </div>

                    <div className="shrink-0 text-right">
                      <div
                        className={`font-mono text-sm font-semibold tabular-nums ${
                          isOverQuote ? 'text-[#B45309]' : 'text-[#181A17]'
                        }`}
                      >
                        {waited}m
                      </div>
                      <div
                        className={`text-[10px] ${
                          isOverQuote ? 'font-medium text-[#B45309]' : 'text-[#6B7068]'
                        }`}
                      >
                        {isOverQuote ? 'Past quote' : 'Waiting'}
                      </div>
                    </div>
                  </div>

                  {/* Row Actions */}
                  <div className="mt-2.5 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          onStartSeatingParty(isSelecting ? null : entry.id)
                        }
                        className={[
                          'whitespace-nowrap rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors',
                          isSelecting
                            ? 'bg-[#15803D] text-white'
                            : 'bg-[#181A17] text-white hover:bg-[#32352F]',
                        ].join(' ')}
                      >
                        {isSelecting ? 'Pick table...' : 'Seat'}
                      </button>

                      {bestMatch && !isSelecting && (
                        <button
                          type="button"
                          onClick={() => onSeatPartyAtTable(entry.id, bestMatch.id)}
                          className="whitespace-nowrap rounded-md border border-[#86EFAC] bg-[#F0FDF4] px-2.5 py-1.5 font-mono text-[11px] font-medium text-[#15803D] transition-colors hover:bg-[#DCFCE7]"
                        >
                          Seat at {bestMatch.label}
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-0.5">
                      <button
                        type="button"
                        aria-label={`Edit ${entry.name}`}
                        onClick={() => onStartEditEntry(entry.id)}
                        className="rounded p-1.5 text-[#6B7068] hover:bg-[#ECEEE9] hover:text-[#181A17]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        aria-label={`Remove ${entry.name}`}
                        onClick={() => onRemoveEntry(entry.id)}
                        className="rounded p-1.5 text-[#6B7068] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* Collapsible Recently Seated log */}
      {seatedLog.length > 0 && (
        <div className="border-t border-[#DCE0D9] bg-[#FAFBF8]">
          <button
            type="button"
            onClick={() => setShowLog((s) => !s)}
            className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-medium text-[#3F433D] hover:bg-[#F1F2EE]"
          >
            <span className="font-mono tabular-nums">
              Recently seated ({seatedLog.length})
            </span>
            {showLog ? (
              <ChevronDown className="h-4 w-4 text-[#6B7068]" />
            ) : (
              <ChevronUp className="h-4 w-4 text-[#6B7068]" />
            )}
          </button>
          {showLog && (
            <ul className="thin-scroll max-h-36 divide-y divide-[#E5E8E2] overflow-y-auto border-t border-[#E5E8E2]">
              {seatedLog.slice(0, 8).map((item) => (
                <li
                  key={item.id}
                  className="flex items-center justify-between gap-2 px-4 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-medium text-[#181A17]">
                      {item.guestName}
                    </span>
                    <span className="ml-1.5 font-mono text-[10px] text-[#6B7068] tabular-nums">
                      {item.partySize}p → {item.tableLabel}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => onUndoSeatedLog(item.id)}
                    className="inline-flex shrink-0 items-center gap-1 text-[11px] font-medium text-[#575B54] hover:text-[#181A17]"
                  >
                    <Undo2 className="h-3 w-3" />
                    Undo
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
};
