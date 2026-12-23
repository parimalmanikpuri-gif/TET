import React from 'react';
import { DiningTable, WaitlistEntry, WorkspaceMode } from '../types/host';
import { formatElapsedClock, getTurnStatus, stateLabel } from '../utils/floor';

interface TableNodeProps {
  table: DiningTable;
  nowMs: number;
  mode: WorkspaceMode;
  isSelected: boolean;
  isDragging: boolean;
  dimmed: boolean;
  isSeatTarget: boolean;
  seatingParty: WaitlistEntry | null;
  onPointerDown: (e: React.PointerEvent, table: DiningTable) => void;
  onClick: (e: React.MouseEvent, table: DiningTable) => void;
  onDoubleClick: (e: React.MouseEvent, table: DiningTable) => void;
}

function getStateStyles(table: DiningTable, nowMs: number) {
  if (table.state === 'open') {
    return {
      surface: 'bg-[#F0FDF4] border-[#86EFAC]',
      surfaceHover: 'hover:border-[#15803D] hover:bg-[#DCFCE7]/70',
      chair: 'bg-[#BBF7D0] border-[#4ADE80]',
      label: 'text-[#14532D]',
      meta: 'text-[#166534]',
      dashed: false,
    };
  }
  if (table.state === 'clearing') {
    return {
      surface: 'bg-[#FFFBEB] border-[#F59E0B]',
      surfaceHover: 'hover:border-[#B45309] hover:bg-[#FEF3C7]/70',
      chair: 'bg-[#FDE68A] border-[#F59E0B]',
      label: 'text-[#78350F]',
      meta: 'text-[#92400E]',
      dashed: true,
    };
  }

  const turn = getTurnStatus(table, nowMs);
  if (turn === 'overdue') {
    return {
      surface: 'bg-[#FEF2F2] border-[#EF4444]',
      surfaceHover: 'hover:border-[#B91C1C] hover:bg-[#FEE2E2]/80',
      chair: 'bg-[#FECACA] border-[#F87171]',
      label: 'text-[#7F1D1D]',
      meta: 'text-[#991B1B]',
      dashed: false,
    };
  }
  if (turn === 'warning') {
    return {
      surface: 'bg-[#FFF7ED] border-[#F97316]',
      surfaceHover: 'hover:border-[#C2410C] hover:bg-[#FFEDD5]/80',
      chair: 'bg-[#FED7AA] border-[#FB923C]',
      label: 'text-[#7C2D12]',
      meta: 'text-[#9A3412]',
      dashed: false,
    };
  }
  return {
    surface: 'bg-[#EFF6FF] border-[#93C5FD]',
    surfaceHover: 'hover:border-[#1D4ED8] hover:bg-[#DBEAFE]/70',
    chair: 'bg-[#BFDBFE] border-[#60A5FA]',
    label: 'text-[#1E3A8A]',
    meta: 'text-[#1D4ED8]',
    dashed: false,
  };
}

function renderChairs(table: DiningTable, chairClass: string) {
  const { shape, seats, rotation } = table;

  if (shape === 'booth') {
    const isVert = rotation === 90;
    return isVert ? (
      <>
        <span
          aria-hidden="true"
          className={`absolute left-2 right-2 top-[4px] h-[10px] rounded-t-md border ${chairClass}`}
        />
        <span
          aria-hidden="true"
          className={`absolute left-2 right-2 bottom-[4px] h-[10px] rounded-b-md border ${chairClass}`}
        />
      </>
    ) : (
      <>
        <span
          aria-hidden="true"
          className={`absolute top-2 bottom-2 left-[4px] w-[10px] rounded-l-md border ${chairClass}`}
        />
        <span
          aria-hidden="true"
          className={`absolute top-2 bottom-2 right-[4px] w-[10px] rounded-r-md border ${chairClass}`}
        />
      </>
    );
  }

  if (shape === 'bar') {
    const stoolCount = Math.max(1, Math.min(4, seats));
    return (
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-[7px] left-0 right-0 flex items-center justify-evenly px-2"
      >
        {Array.from({ length: stoolCount }).map((_, idx) => (
          <span
            key={idx}
            className={`h-[10px] w-[14px] rounded-full border ${chairClass}`}
          />
        ))}
      </div>
    );
  }

  if (shape === 'round') {
    const count = Math.max(1, Math.min(8, seats));
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        {Array.from({ length: count }).map((_, idx) => {
          const angle = (idx / count) * Math.PI * 2 - Math.PI / 2;
          const rX = 43;
          const rY = 43;
          const left = 50 + Math.cos(angle) * rX;
          const top = 50 + Math.sin(angle) * rY;
          return (
            <span
              key={idx}
              className={`absolute h-[11px] w-[11px] -translate-x-1/2 -translate-y-1/2 rounded-full border ${chairClass}`}
              style={{ left: `${left}%`, top: `${top}%` }}
            />
          );
        })}
      </div>
    );
  }

  // Square / Rectangle
  const isVertical = rotation === 90;
  const endCaps = seats >= 6 && table.shape === 'rectangle' ? 2 : 0;
  const remaining = Math.max(2, seats - endCaps);
  const sideA = Math.ceil(remaining / 2);
  const sideB = Math.floor(remaining / 2);

  if (isVertical) {
    return (
      <div aria-hidden="true" className="pointer-events-none absolute inset-0">
        <div className="absolute bottom-3 left-[4px] top-3 flex flex-col justify-evenly">
          {Array.from({ length: sideA }).map((_, i) => (
            <span
              key={`l-${i}`}
              className={`h-[14px] w-[8px] rounded-l-sm border ${chairClass}`}
            />
          ))}
        </div>
        <div className="absolute bottom-3 right-[4px] top-3 flex flex-col justify-evenly">
          {Array.from({ length: sideB }).map((_, i) => (
            <span
              key={`r-${i}`}
              className={`h-[14px] w-[8px] rounded-r-sm border ${chairClass}`}
            />
          ))}
        </div>
        {endCaps === 2 && (
          <>
            <span
              className={`absolute left-1/2 top-[4px] h-[8px] w-[16px] -translate-x-1/2 rounded-t-sm border ${chairClass}`}
            />
            <span
              className={`absolute bottom-[4px] left-1/2 h-[8px] w-[16px] -translate-x-1/2 rounded-b-sm border ${chairClass}`}
            />
          </>
        )}
      </div>
    );
  }

  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0">
      <div className="absolute left-3 right-3 top-[4px] flex justify-evenly">
        {Array.from({ length: sideA }).map((_, i) => (
          <span
            key={`t-${i}`}
            className={`h-[8px] w-[14px] rounded-t-sm border ${chairClass}`}
          />
        ))}
      </div>
      <div className="absolute bottom-[4px] left-3 right-3 flex justify-evenly">
        {Array.from({ length: sideB }).map((_, i) => (
          <span
            key={`b-${i}`}
            className={`h-[8px] w-[14px] rounded-b-sm border ${chairClass}`}
          />
        ))}
      </div>
      {endCaps === 2 && (
        <>
          <span
            className={`absolute left-[4px] top-1/2 h-[16px] w-[8px] -translate-y-1/2 rounded-l-sm border ${chairClass}`}
          />
          <span
            className={`absolute right-[4px] top-1/2 h-[16px] w-[8px] -translate-y-1/2 rounded-r-sm border ${chairClass}`}
          />
        </>
      )}
    </div>
  );
}

export const TableNode: React.FC<TableNodeProps> = ({
  table,
  nowMs,
  mode,
  isSelected,
  isDragging,
  dimmed,
  isSeatTarget,
  seatingParty,
  onPointerDown,
  onClick,
  onDoubleClick,
}) => {
  const styles = getStateStyles(table, nowMs);
  const turnStatus = getTurnStatus(table, nowMs);
  const isBar = table.shape === 'bar';
  const isRound = table.shape === 'round';
  const isBooth = table.shape === 'booth';

  const clockText =
    table.state === 'seated'
      ? formatElapsedClock(table.seatedAt, nowMs)
      : table.state === 'clearing'
      ? formatElapsedClock(table.clearingAt, nowMs)
      : `${table.seats} seats`;

  const tabletopInset = isBar
    ? 'inset-x-[4px] top-[5px] bottom-[2px]'
    : isRound
    ? 'inset-[11px]'
    : isBooth
    ? table.rotation === 90
      ? 'inset-x-[4px] inset-y-[15px]'
      : 'inset-x-[15px] inset-y-[4px]'
    : table.rotation === 90
    ? 'inset-x-[13px] inset-y-[11px]'
    : 'inset-x-[11px] inset-y-[13px]';

  const ringClass = isSeatTarget
    ? 'ring-2 ring-[#15803D] ring-offset-2 ring-offset-[#FCFCFA]'
    : isSelected
    ? 'ring-2 ring-[#181A17] ring-offset-2 ring-offset-[#FCFCFA]'
    : '';

  const ariaDescription = [
    `Table ${table.label}`,
    `${table.seats} seats`,
    table.zone,
    stateLabel(table.state),
    table.state === 'seated' ? `elapsed ${clockText}` : '',
    table.guestName ? `guest ${table.guestName}` : '',
  ]
    .filter(Boolean)
    .join(', ');

  return (
    <button
      type="button"
      aria-label={ariaDescription}
      onPointerDown={(e) => onPointerDown(e, table)}
      onClick={(e) => onClick(e, table)}
      onDoubleClick={(e) => onDoubleClick(e, table)}
      className={[
        'group relative h-full w-full select-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#181A17] focus-visible:ring-offset-2',
        'transition-opacity duration-150',
        mode === 'edit' ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer',
        dimmed ? 'opacity-25' : 'opacity-100',
        isDragging ? 'z-30 opacity-90' : isSelected || isSeatTarget ? 'z-20' : 'z-10',
      ].join(' ')}
    >
      {renderChairs(table, styles.chair)}

      <div
        className={[
          'absolute flex flex-col items-center justify-center border text-center transition-colors duration-150',
          tabletopInset,
          isRound ? 'rounded-full' : isBar ? 'rounded-md' : 'rounded-lg',
          styles.dashed ? 'border-dashed border-[1.5px]' : 'border',
          styles.surface,
          mode === 'service' && !dimmed ? styles.surfaceHover : '',
          ringClass,
          isDragging ? 'scale-[1.03]' : '',
        ].join(' ')}
      >
        {isBar ? (
          <div className="flex w-full items-center justify-between gap-1 px-2">
            <span className={`font-mono text-[11px] font-semibold tracking-tight ${styles.label}`}>
              {table.label}
            </span>
            <span className={`truncate font-mono text-[10px] font-medium tabular-nums ${styles.meta}`}>
              {isSeatTarget && seatingParty
                ? 'Seat'
                : table.state === 'open'
                ? 'Open'
                : clockText}
            </span>
          </div>
        ) : (
          <div className="flex max-w-full flex-col items-center justify-center px-1 leading-tight">
            <div className="flex items-baseline gap-1">
              <span
                className={`font-mono text-[12px] font-semibold tracking-tight ${styles.label}`}
              >
                {table.label}
              </span>
              {!isRound && table.state !== 'open' && (
                <span className={`text-[9px] font-medium ${styles.meta}`}>
                  {table.partySize > 0 ? `${table.partySize}/${table.seats}` : `${table.seats}`}
                </span>
              )}
            </div>

            {isSeatTarget && seatingParty ? (
              <span className="mt-0.5 text-[10px] font-semibold text-[#15803D]">
                Seat {seatingParty.partySize}
              </span>
            ) : table.state === 'seated' ? (
              <>
                <span
                  className={`mt-0.5 font-mono text-[11px] font-semibold tabular-nums ${styles.meta}`}
                >
                  {clockText}
                </span>
                {table.guestName && (
                  <span
                    className={`mt-0.5 max-w-full truncate px-1 text-[9px] font-medium ${styles.meta}`}
                  >
                    {turnStatus === 'overdue' ? 'Over · ' : ''}
                    {table.guestName}
                  </span>
                )}
              </>
            ) : table.state === 'clearing' ? (
              <>
                <span className={`mt-0.5 text-[10px] font-semibold ${styles.meta}`}>
                  Clearing
                </span>
                <span
                  className={`font-mono text-[10px] tabular-nums ${styles.meta}`}
                >
                  {clockText}
                </span>
              </>
            ) : (
              <>
                <span className={`mt-0.5 text-[10px] font-semibold ${styles.meta}`}>
                  Open
                </span>
                <span className={`font-mono text-[9px] tabular-nums ${styles.meta}`}>
                  {table.seats} top
                </span>
              </>
            )}
          </div>
        )}
      </div>

      {mode === 'edit' && (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-0.5 right-0.5 font-mono text-[9px] font-medium text-[#575B54] opacity-0 transition-opacity group-hover:opacity-100"
        >
          {table.w}×{table.h}
        </span>
      )}
    </button>
  );
};
