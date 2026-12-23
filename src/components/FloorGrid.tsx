import React, { useRef, useState } from 'react';
import {
  DiningTable,
  FloorFixture,
  TableTemplate,
  WaitlistEntry,
  WorkspaceMode,
  ZoneFilter,
} from '../types/host';
import { FLOOR_FIXTURES } from '../data/defaultLayout';
import { inferZoneFromPosition, isPlacementValid } from '../utils/floor';
import { TableNode } from './TableNode';

interface FloorGridProps {
  tables: DiningTable[];
  gridCols: number;
  gridRows: number;
  nowMs: number;
  mode: WorkspaceMode;
  zoneFilter: ZoneFilter;
  selectedTableId: string | null;
  activeTemplate: TableTemplate | null;
  seatingParty: WaitlistEntry | null;
  onSelectTable: (tableId: string | null) => void;
  onQuickCycleTable: (tableId: string) => void;
  onMoveTable: (tableId: string, x: number, y: number, zone: DiningTable['zone']) => void;
  onPlaceTemplate: (template: TableTemplate, x: number, y: number) => void;
  onCancelTemplate: () => void;
  onSeatPartyAtTable: (partyId: string, tableId: string) => void;
  onCancelSeating: () => void;
}

interface DragState {
  tableId: string;
  startX: number;
  startY: number;
  originClientX: number;
  originClientY: number;
  offsetCols: number;
  offsetRows: number;
  previewX: number;
  previewY: number;
  valid: boolean;
  moved: boolean;
}

function FixtureLandmark({
  fixture,
  cols,
  rows,
}: {
  fixture: FloorFixture;
  cols: number;
  rows: number;
}) {
  const style: React.CSSProperties = {
    left: `${(fixture.x / cols) * 100}%`,
    top: `${(fixture.y / rows) * 100}%`,
    width: `${(fixture.w / cols) * 100}%`,
    height: `${(fixture.h / rows) * 100}%`,
  };

  if (fixture.kind === 'window') {
    return (
      <div
        aria-hidden="true"
        style={style}
        className="pointer-events-none absolute flex items-start justify-center pt-1.5"
      >
        <div className="flex w-[94%] items-center gap-3">
          <div className="h-[3px] flex-1 rounded-full bg-[#CBD5E1]" />
          <span className="font-mono text-[10px] font-medium tracking-wide text-[#6B7068]">
            Window Wall
          </span>
          <div className="h-[3px] flex-1 rounded-full bg-[#CBD5E1]" />
        </div>
      </div>
    );
  }

  if (fixture.kind === 'door') {
    return (
      <div
        aria-hidden="true"
        style={style}
        className="pointer-events-none absolute flex flex-col items-center justify-center"
      >
        <div className="h-[72%] w-[3px] rounded-full bg-[#9CA39A]" />
        <span className="mt-1 rotate-90 whitespace-nowrap font-mono text-[9px] font-medium text-[#6B7068]">
          Door
        </span>
      </div>
    );
  }

  return (
    <div
      aria-hidden="true"
      style={style}
      className="pointer-events-none absolute p-1"
    >
      <div
        className={[
          'flex h-full w-full items-center justify-center rounded-md border text-center font-mono text-[10px] font-medium',
          fixture.kind === 'kitchen'
            ? 'border-[#D4D8D1] bg-[#ECEEE9] text-[#4E524B]'
            : 'border-[#D4D8D1] bg-[#E8EAE5] text-[#3F433D]',
        ].join(' ')}
      >
        {fixture.label}
      </div>
    </div>
  );
}

export const FloorGrid: React.FC<FloorGridProps> = ({
  tables,
  gridCols,
  gridRows,
  nowMs,
  mode,
  zoneFilter,
  selectedTableId,
  activeTemplate,
  seatingParty,
  onSelectTable,
  onQuickCycleTable,
  onMoveTable,
  onPlaceTemplate,
  onCancelTemplate,
  onSeatPartyAtTable,
  onCancelSeating,
}) => {
  const boardRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [hoverCell, setHoverCell] = useState<{ x: number; y: number } | null>(null);

  const clientToGrid = (clientX: number, clientY: number) => {
    const rect = boardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const relX = (clientX - rect.left) / rect.width;
    const relY = (clientY - rect.top) / rect.height;
    return {
      colFloat: relX * gridCols,
      rowFloat: relY * gridRows,
      col: Math.floor(relX * gridCols),
      row: Math.floor(relY * gridRows),
    };
  };

  const handleTablePointerDown = (e: React.PointerEvent, table: DiningTable) => {
    if (mode !== 'edit' || activeTemplate) return;
    if (e.button !== 0) return;
    e.stopPropagation();
    const pos = clientToGrid(e.clientX, e.clientY);
    if (!pos) return;
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    onSelectTable(table.id);
    setDrag({
      tableId: table.id,
      startX: table.x,
      startY: table.y,
      originClientX: e.clientX,
      originClientY: e.clientY,
      offsetCols: pos.colFloat - table.x,
      offsetRows: pos.rowFloat - table.y,
      previewX: table.x,
      previewY: table.y,
      valid: true,
      moved: false,
    });
  };

  const handleBoardPointerMove = (e: React.PointerEvent) => {
    const pos = clientToGrid(e.clientX, e.clientY);
    if (!pos) return;

    if (drag) {
      const table = tables.find((t) => t.id === drag.tableId);
      if (!table) return;
      const dx = Math.abs(e.clientX - drag.originClientX);
      const dy = Math.abs(e.clientY - drag.originClientY);
      const moved = drag.moved || dx > 4 || dy > 4;
      const rawX = Math.round(pos.colFloat - drag.offsetCols);
      const rawY = Math.round(pos.rowFloat - drag.offsetRows);
      const clampedX = Math.max(0, Math.min(gridCols - table.w, rawX));
      const clampedY = Math.max(0, Math.min(gridRows - table.h, rawY));
      const valid = isPlacementValid(
        { x: clampedX, y: clampedY, w: table.w, h: table.h },
        tables,
        gridCols,
        gridRows,
        table.id
      );
      if (
        clampedX !== drag.previewX ||
        clampedY !== drag.previewY ||
        valid !== drag.valid ||
        moved !== drag.moved
      ) {
        setDrag({
          ...drag,
          previewX: clampedX,
          previewY: clampedY,
          valid,
          moved,
        });
      }
      return;
    }

    if (mode === 'edit' && activeTemplate) {
      const x = Math.max(0, Math.min(gridCols - activeTemplate.w, Math.floor(pos.colFloat - activeTemplate.w / 2 + 0.5)));
      const y = Math.max(0, Math.min(gridRows - activeTemplate.h, Math.floor(pos.rowFloat - activeTemplate.h / 2 + 0.5)));
      if (!hoverCell || hoverCell.x !== x || hoverCell.y !== y) {
        setHoverCell({ x, y });
      }
    } else if (hoverCell) {
      setHoverCell(null);
    }
  };

  const handleBoardPointerUp = () => {
    if (!drag) return;
    if (drag.moved && drag.valid && (drag.previewX !== drag.startX || drag.previewY !== drag.startY)) {
      const table = tables.find((t) => t.id === drag.tableId);
      if (table) {
        const nextZone = inferZoneFromPosition(drag.previewX, drag.previewY);
        onMoveTable(table.id, drag.previewX, drag.previewY, nextZone);
      }
    }
    setDrag(null);
  };

  const handleBoardClick = (e: React.MouseEvent) => {
    if (drag?.moved) return;
    if (mode === 'edit' && activeTemplate && hoverCell) {
      const valid = isPlacementValid(
        {
          x: hoverCell.x,
          y: hoverCell.y,
          w: activeTemplate.w,
          h: activeTemplate.h,
        },
        tables,
        gridCols,
        gridRows
      );
      if (valid) {
        onPlaceTemplate(activeTemplate, hoverCell.x, hoverCell.y);
      }
      return;
    }

    // Clicked empty floor area
    if (e.target === boardRef.current) {
      onSelectTable(null);
    }
  };

  const handleTableClick = (e: React.MouseEvent, table: DiningTable) => {
    e.stopPropagation();
    if (drag?.moved) return;

    if (seatingParty && mode === 'service') {
      if (table.state === 'open' && table.seats >= seatingParty.partySize) {
        onSeatPartyAtTable(seatingParty.id, table.id);
      } else {
        onSelectTable(table.id);
      }
      return;
    }

    onSelectTable(table.id);
  };

  const handleTableDoubleClick = (e: React.MouseEvent, table: DiningTable) => {
    e.stopPropagation();
    if (mode === 'service' && !seatingParty) {
      onQuickCycleTable(table.id);
    }
  };

  const draggedTable = drag ? tables.find((t) => t.id === drag.tableId) : null;
  const templateValid =
    activeTemplate && hoverCell
      ? isPlacementValid(
          {
            x: hoverCell.x,
            y: hoverCell.y,
            w: activeTemplate.w,
            h: activeTemplate.h,
          },
          tables,
          gridCols,
          gridRows
        )
      : false;

  const gridBgSize = `${100 / gridCols}% ${100 / gridRows}%`;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Contextual banner for Seating or Placing mode */}
      {seatingParty && mode === 'service' && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#86EFAC] bg-[#F0FDF4] px-4 py-2.5 text-sm text-[#14532D]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold">
              Select an Open table for {seatingParty.name}
            </span>
            <span aria-hidden="true" className="text-[#16A34A]">·</span>
            <span className="font-mono text-xs tabular-nums">
              {seatingParty.partySize} {seatingParty.partySize === 1 ? 'guest' : 'guests'}
            </span>
            {seatingParty.zonePref !== 'Any' && (
              <>
                <span aria-hidden="true" className="text-[#16A34A]">·</span>
                <span className="text-xs">{seatingParty.zonePref} preferred</span>
              </>
            )}
          </div>
          <button
            type="button"
            onClick={onCancelSeating}
            className="whitespace-nowrap rounded-md border border-[#86EFAC] bg-white px-3 py-1 text-xs font-medium text-[#14532D] transition-colors hover:bg-[#DCFCE7]"
          >
            Cancel
          </button>
        </div>
      )}

      {mode === 'edit' && activeTemplate && (
        <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-[#D4D8D1] bg-white px-4 py-2.5 text-sm text-[#181A17]">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <span className="font-semibold">
              Click a grid spot to place {activeTemplate.label}
            </span>
            <span aria-hidden="true" className="text-[#8E938B]">·</span>
            <span className="font-mono text-xs text-[#575B54] tabular-nums">
              {activeTemplate.seats} seats · {activeTemplate.w}×{activeTemplate.h}
            </span>
          </div>
          <button
            type="button"
            onClick={onCancelTemplate}
            className="whitespace-nowrap rounded-md border border-[#D4D8D1] bg-[#F5F6F3] px-3 py-1 text-xs font-medium text-[#181A17] transition-colors hover:bg-[#E8EAE5]"
          >
            Done placing
          </button>
        </div>
      )}

      {/* Scroll-safe responsive canvas frame */}
      <div className="thin-scroll relative flex-1 overflow-auto rounded-xl border border-[#DCE0D9] bg-[#FCFCFA] p-3">
        <div className="min-w-[720px]">
          <div
            ref={boardRef}
            onPointerMove={handleBoardPointerMove}
            onPointerUp={handleBoardPointerUp}
            onPointerLeave={() => setHoverCell(null)}
            onClick={handleBoardClick}
            className={[
              'relative w-full overflow-hidden rounded-lg border border-[#E5E8E2]',
              mode === 'edit' ? 'floor-grid-edit' : 'floor-grid-surface',
              mode === 'edit' && activeTemplate ? 'cursor-crosshair' : '',
            ].join(' ')}
            style={{
              aspectRatio: `${gridCols} / ${gridRows}`,
              backgroundSize: gridBgSize,
            }}
          >
            {/* Architectural Zone Regions */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 left-[66.6667%] right-0 border-l border-dashed border-[#CFD4CB] bg-[#F4F6F2]/55"
            />
            <div
              aria-hidden="true"
              className="pointer-events-none absolute bottom-0 left-0 top-[86%] w-[47.5%] border-t border-[#CFD4CB] bg-[#F2F3EF]/75"
            />

            {/* Subtle Zone Typography */}
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[68.2%] top-2 font-mono text-[10px] font-medium tracking-wide text-[#6B7068]"
            >
              Patio Terrace
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute bottom-[10.8%] left-2 font-mono text-[10px] font-medium tracking-wide text-[#6B7068]"
            >
              Bar Counter
            </span>
            <span
              aria-hidden="true"
              className="pointer-events-none absolute left-[18%] top-[2.5%] font-mono text-[10px] font-medium tracking-wide text-[#6B7068] opacity-0 sm:opacity-0"
            >
              Main Room
            </span>

            {/* Fixed Landmarks */}
            {FLOOR_FIXTURES.map((fixture) => (
              <FixtureLandmark
                key={fixture.id}
                fixture={fixture}
                cols={gridCols}
                rows={gridRows}
              />
            ))}

            {/* Ghost preview while dragging existing table */}
            {drag && draggedTable && (
              <div
                aria-hidden="true"
                className={[
                  'pointer-events-none absolute z-20 rounded-lg border-2 border-dashed transition-colors duration-75',
                  drag.valid
                    ? 'border-[#15803D] bg-[#15803D]/10'
                    : 'border-[#DC2626] bg-[#DC2626]/12',
                ].join(' ')}
                style={{
                  left: `${(drag.previewX / gridCols) * 100}%`,
                  top: `${(drag.previewY / gridRows) * 100}%`,
                  width: `${(draggedTable.w / gridCols) * 100}%`,
                  height: `${(draggedTable.h / gridRows) * 100}%`,
                }}
              />
            )}

            {/* Ghost preview while placing a new table template */}
            {mode === 'edit' && activeTemplate && hoverCell && (
              <div
                aria-hidden="true"
                className={[
                  'pointer-events-none absolute z-20 flex items-center justify-center rounded-lg border-2 border-dashed font-mono text-xs font-medium',
                  templateValid
                    ? 'border-[#15803D] bg-[#F0FDF4]/80 text-[#14532D]'
                    : 'border-[#DC2626] bg-[#FEF2F2]/80 text-[#991B1B]',
                ].join(' ')}
                style={{
                  left: `${(hoverCell.x / gridCols) * 100}%`,
                  top: `${(hoverCell.y / gridRows) * 100}%`,
                  width: `${(activeTemplate.w / gridCols) * 100}%`,
                  height: `${(activeTemplate.h / gridRows) * 100}%`,
                }}
              >
                {templateValid ? `+ ${activeTemplate.label}` : 'Blocked'}
              </div>
            )}

            {/* Tables */}
            {tables.map((table) => {
              const isDragging = drag?.tableId === table.id;
              const drawX = isDragging ? drag.previewX : table.x;
              const drawY = isDragging ? drag.previewY : table.y;
              const inZone = zoneFilter === 'All' || table.zone === zoneFilter;
              const fitsParty =
                seatingParty &&
                table.state === 'open' &&
                table.seats >= seatingParty.partySize;
              const isSeatTarget = Boolean(
                mode === 'service' && seatingParty && fitsParty && inZone
              );
              const dimmed =
                mode === 'service' && seatingParty
                  ? !fitsParty || !inZone
                  : !inZone;

              return (
                <div
                  key={table.id}
                  style={{
                    left: `${(drawX / gridCols) * 100}%`,
                    top: `${(drawY / gridRows) * 100}%`,
                    width: `${(table.w / gridCols) * 100}%`,
                    height: `${(table.h / gridRows) * 100}%`,
                  }}
                  className="absolute p-[2px]"
                >
                  <TableNode
                    table={table}
                    nowMs={nowMs}
                    mode={mode}
                    isSelected={selectedTableId === table.id}
                    isDragging={Boolean(isDragging)}
                    dimmed={dimmed}
                    isSeatTarget={isSeatTarget}
                    seatingParty={seatingParty}
                    onPointerDown={handleTablePointerDown}
                    onClick={handleTableClick}
                    onDoubleClick={handleTableDoubleClick}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Subtle architectural legend below the floor map */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-[#575B54]">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#86EFAC] bg-[#F0FDF4]" />
            Open
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#93C5FD] bg-[#EFF6FF]" />
            Seated
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-dashed border-[#F59E0B] bg-[#FFFBEB]" />
            Clearing
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-[2px] border border-[#EF4444] bg-[#FEF2F2]" />
            100m+ overdue
          </span>
        </div>
        <span className="text-[11px] text-[#6B7068]">
          {mode === 'edit'
            ? 'Drag tables to snap on grid · Select a template above to place new'
            : 'Click table to inspect · Double-click to cycle Open → Seated → Clearing'}
        </span>
      </div>
    </div>
  );
};
