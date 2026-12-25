/**
 * ============================================================
 * FILE: client/src/components/DatePicker.tsx
 * PURPOSE: ClaimTrack's own date chooser: a labelled box that opens a calendar made for this system.
 * USED BY: the audit log filters, the "reply by" date when asking a customer for information, and the
 *   claim wizard's "date of the incident".
 * HOW IT WORKS (plain English): 1) the closed box looks like our other fields and shows the chosen day in
 *   words ("24 Dec 2026"), with a small calendar mark on the right 2) clicking it opens a calendar card
 *   under it (or above it when there is no room) with an amber binding strip across the top; the chosen
 *   day is a lit teal key with an amber bar under it and today wears an amber ring 3) the month name opens
 *   a month-and-year view, so jumping back several months takes two clicks instead of twenty 4) "Today"
 *   and "Clear" sit at the bottom 5) days outside the allowed range (min and max) are dimmed and cannot be
 *   chosen 6) everything works by keyboard: arrow keys move by day or week, Home and End go to the start
 *   and end of the week, Page Up and Page Down change month (with Shift, year), Enter or Space chooses,
 *   Escape closes and gives focus back to the box 7) screen readers hear each day in full ("Thursday 24
 *   December 2026"), which one is selected and which one is today 8) the value is always the plain text
 *   "2026-12-24", or "" when nothing is chosen, so it can go straight to the server.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.3 (custom controls, nothing generic); Section 6.4 mobile forms
 * ============================================================
 */

import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import {
  addDays,
  addMonths,
  clampIso,
  daysInMonth,
  endOfWeek,
  FIRST_ISO,
  formatLong,
  formatShort,
  isoOfLocalDate,
  LAST_ISO,
  MONTH_NAMES,
  monthGrid,
  parseIso,
  startOfWeek,
  toIso,
  WEEKDAY_NAMES,
} from '@/lib/calendar';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Where the open calendar goes
// What it does: works out the card's position from the closed box's position on screen.
// Why: it is drawn in a "portal" (outside the page layout) so no card or table with hidden overflow
//   can cut it off. Inside a pop-up window it is placed inside that window. It never runs off the
//   side of a narrow phone screen, and flips above the box when there is no room below.
// ------------------------------------------------------------
interface Placement {
  host: HTMLElement;
  left: number;
  width: number;
  top?: number;
  bottom?: number;
}

const CARD_WIDTH = 320;
const CARD_HEIGHT = 420;
const GAP = 6;
const MARGIN = 12;

function placeCard(trigger: HTMLElement): Placement {
  const rect = trigger.getBoundingClientRect();
  const width = Math.min(CARD_WIDTH, window.innerWidth - MARGIN * 2);
  const left = Math.max(MARGIN, Math.min(rect.left, window.innerWidth - width - MARGIN));
  const below = window.innerHeight - rect.bottom - MARGIN;
  const above = rect.top - MARGIN;
  const flip = below < CARD_HEIGHT && above > below;
  const host = trigger.closest('dialog') ?? document.body;
  return {
    host,
    left,
    width,
    ...(flip ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
  };
}

// ------------------------------------------------------------
// SECTION 2: The component
// ------------------------------------------------------------
interface Popup {
  placement: Placement;
  /** "days" shows one month; "months" shows the twelve months of one year. */
  mode: 'days' | 'months';
  /** The day that has keyboard focus (and decides which month is shown). */
  focus: string;
  /** Today, read once when the calendar was opened. */
  today: string;
}

interface DatePickerProps {
  label: string;
  /** "2026-12-24", or "" for no date. */
  value: string;
  /** Called with the chosen day, or "" when it is cleared. */
  onChange: (value: string) => void;
  /** The earliest and latest day that can be chosen ("2026-12-24"). */
  min?: string | undefined;
  max?: string | undefined;
  hint?: string | undefined;
  error?: string | undefined;
  id?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  /** Called when the person leaves the box or closes the calendar (for "show mistakes after leaving a field"). */
  onBlur?: (() => void) | undefined;
}

const WEEKDAY_SHORT = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'] as const;

/** A labelled date box. Gives back plain "2026-12-24" text, like a native date input, but looks like ClaimTrack. */
export function DatePicker({
  label,
  value,
  onChange,
  min,
  max,
  hint,
  error,
  id,
  disabled = false,
  className,
  onBlur,
}: DatePickerProps) {
  const autoId = useId();
  const fieldId = id ?? autoId;
  const labelId = `${fieldId}-label`;
  const hintId = `${fieldId}-hint`;
  const errorId = `${fieldId}-error`;
  const cardId = `${fieldId}-card`;
  const titleId = `${fieldId}-title`;

  const chosen = parseIso(value)?.iso ?? '';
  const lowest = clampIso(min ?? FIRST_ISO);
  const highest = clampIso(max ?? LAST_ISO);
  const outOfRange = (iso: string): boolean => iso < lowest || iso > highest;

  const [popup, setPopup] = useState<Popup | null>(null);
  const open = popup !== null;
  const mode = popup?.mode;
  const focusDay = popup?.focus;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  function openCalendar(): void {
    const trigger = triggerRef.current;
    if (!trigger || disabled) return;
    const today = isoOfLocalDate(new Date());
    setPopup({
      placement: placeCard(trigger),
      mode: 'days',
      focus: clampIso(chosen || today, lowest, highest),
      today,
    });
  }

  function closeCalendar(giveFocusBack: boolean): void {
    setPopup(null);
    if (giveFocusBack) triggerRef.current?.focus();
    onBlur?.();
  }

  function choose(iso: string): void {
    if (outOfRange(iso)) return;
    if (iso !== chosen) onChange(iso);
    closeCalendar(true);
  }

  /** Moves keyboard focus to another day (and so to its month), staying inside the allowed range. */
  function moveTo(iso: string): void {
    setPopup((current) =>
      current ? { ...current, focus: clampIso(iso, lowest, highest) } : current,
    );
  }

  // While open: close on an outside click, on resizing, and on scrolling anything outside the card.
  useEffect(() => {
    if (!open) return undefined;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || cardRef.current?.contains(target)) return;
      setPopup(null);
      onBlur?.();
    };
    const onScroll = (event: Event) => {
      if (cardRef.current && event.target instanceof Node && cardRef.current.contains(event.target))
        return;
      setPopup(null);
    };
    const onResize = () => setPopup(null);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open, onBlur]);

  // Keep keyboard focus on the highlighted day (or month) whenever it moves.
  useEffect(() => {
    if (!open) return;
    cardRef.current?.querySelector<HTMLElement>('[data-focus="true"]')?.focus();
  }, [open, mode, focusDay]);

  function onCardKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
    if (!popup) return;
    if (event.key === 'Escape') {
      // Stops a pop-up window around this calendar from closing as well.
      event.preventDefault();
      event.stopPropagation();
      closeCalendar(true);
      return;
    }
    if (event.key === 'Tab') {
      // Tabbing off either end of the card closes it and returns to the box.
      const stops = Array.from(
        cardRef.current?.querySelectorAll<HTMLElement>(
          'button:not(:disabled):not([tabindex="-1"])',
        ) ?? [],
      );
      const here = document.activeElement;
      if ((event.shiftKey && here === stops[0]) || (!event.shiftKey && here === stops.at(-1))) {
        event.preventDefault();
        closeCalendar(true);
      }
      return;
    }

    const onDay = (event.target as HTMLElement).dataset.day !== undefined;
    const onMonth = (event.target as HTMLElement).dataset.month !== undefined;
    const now = popup.focus;
    const shift = event.shiftKey;
    let next: string | null = null;

    if (onDay) {
      if (event.key === 'ArrowLeft') next = addDays(now, -1);
      else if (event.key === 'ArrowRight') next = addDays(now, 1);
      else if (event.key === 'ArrowUp') next = addDays(now, -7);
      else if (event.key === 'ArrowDown') next = addDays(now, 7);
      else if (event.key === 'Home') next = startOfWeek(now);
      else if (event.key === 'End') next = endOfWeek(now);
      else if (event.key === 'PageUp') next = addMonths(now, shift ? -12 : -1);
      else if (event.key === 'PageDown') next = addMonths(now, shift ? 12 : 1);
    } else if (onMonth) {
      if (event.key === 'ArrowLeft') next = addMonths(now, -1);
      else if (event.key === 'ArrowRight') next = addMonths(now, 1);
      else if (event.key === 'ArrowUp') next = addMonths(now, -3);
      else if (event.key === 'ArrowDown') next = addMonths(now, 3);
      else if (event.key === 'PageUp') next = addMonths(now, -12);
      else if (event.key === 'PageDown') next = addMonths(now, 12);
    }
    if (next !== null) {
      event.preventDefault();
      moveTo(next);
    }
  }

  const describedBy = error ? errorId : hint ? hintId : undefined;
  const focused = popup ? parseIso(popup.focus) : null;
  const iconButton = 'ct-iconbtn grid size-10 shrink-0 place-items-center text-brand';

  return (
    <div className={className}>
      <label id={labelId} htmlFor={fieldId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <button
        ref={triggerRef}
        id={fieldId}
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-controls={open ? cardId : undefined}
        aria-describedby={describedBy}
        aria-invalid={error ? true : undefined}
        disabled={disabled}
        onClick={() => (open ? closeCalendar(false) : openCalendar())}
        onKeyDown={(event) => {
          if (event.key === 'ArrowDown' && !open) {
            event.preventDefault();
            openCalendar();
          }
        }}
        onBlur={() => {
          if (!open) onBlur?.();
        }}
        className="ct-field flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-base"
      >
        <span className={cn('min-w-0 flex-1 truncate', chosen === '' && 'text-ink/70')}>
          {chosen === '' ? 'Choose a date' : formatShort(chosen)}
        </span>
        {/* A small desk-calendar mark, drawn here so it matches the rest of the system's line weight. */}
        <svg
          aria-hidden="true"
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          className={cn(
            'shrink-0 text-brand transition-transform duration-200',
            open && '-translate-y-px',
          )}
        >
          <rect x="3.5" y="5" width="17" height="15.5" rx="3" />
          <path d="M3.5 10h17M8 3v4M16 3v4" />
          <circle cx="8.5" cy="14.5" r="1" fill="currentColor" stroke="none" />
          <circle cx="12" cy="14.5" r="1" fill="currentColor" stroke="none" />
        </svg>
      </button>
      {hint && !error ? (
        <p id={hintId} className="mt-1.5 text-sm text-ink/70">
          {hint}
        </p>
      ) : null}
      {error ? (
        <p id={errorId} className="mt-1.5 text-sm font-medium text-danger">
          {error}
        </p>
      ) : null}

      {popup && focused
        ? createPortal(
            <div
              ref={cardRef}
              id={cardId}
              role="dialog"
              aria-label={`Choose a date for ${label}`}
              onKeyDown={onCardKeyDown}
              style={{
                position: 'fixed',
                left: popup.placement.left,
                width: popup.placement.width,
                ...(popup.placement.top !== undefined ? { top: popup.placement.top } : {}),
                ...(popup.placement.bottom !== undefined ? { bottom: popup.placement.bottom } : {}),
              }}
              className="ct-pop z-[60] p-3 shadow-floating"
            >
              {/* The amber binding strip: the calendar's own signature. */}
              <div
                aria-hidden="true"
                className="-mx-3 -mt-3 mb-2 h-1.5 rounded-t-[15px] bg-accent-500"
              />

              {/* ---- Header: previous, title, next ---- */}
              <div className="flex items-center justify-between gap-1 pb-2">
                <button
                  type="button"
                  aria-label={popup.mode === 'days' ? 'Previous month' : 'Previous year'}
                  tabIndex={0}
                  onClick={() => moveTo(addMonths(popup.focus, popup.mode === 'days' ? -1 : -12))}
                  className={iconButton}
                >
                  <Icon name="arrowRight" size={18} className="rotate-180" />
                </button>
                <button
                  type="button"
                  id={titleId}
                  aria-expanded={popup.mode === 'months'}
                  onClick={() =>
                    setPopup({ ...popup, mode: popup.mode === 'days' ? 'months' : 'days' })
                  }
                  className="ct-iconbtn flex min-h-10 min-w-0 flex-1 items-center justify-center gap-1.5 px-2 text-base font-bold tracking-tight"
                >
                  <span className="truncate">
                    {popup.mode === 'days'
                      ? `${MONTH_NAMES[focused.month] ?? ''} ${focused.year}`
                      : String(focused.year)}
                  </span>
                  <Icon
                    name="caretDown"
                    size={14}
                    className={cn(
                      'shrink-0 text-accent-500 transition-transform duration-200',
                      popup.mode === 'months' && 'rotate-180',
                    )}
                  />
                </button>
                <button
                  type="button"
                  aria-label={popup.mode === 'days' ? 'Next month' : 'Next year'}
                  onClick={() => moveTo(addMonths(popup.focus, popup.mode === 'days' ? 1 : 12))}
                  className={iconButton}
                >
                  <Icon name="arrowRight" size={18} />
                </button>
              </div>

              {popup.mode === 'days' ? (
                <>
                  {/* ---- The month: six Monday-first weeks ---- */}
                  <div role="grid" aria-labelledby={titleId} className="grid gap-0.5">
                    <div role="row" className="grid grid-cols-7 pb-1">
                      {WEEKDAY_SHORT.map((short, index) => (
                        <span
                          key={short}
                          role="columnheader"
                          aria-label={WEEKDAY_NAMES[index]}
                          className="text-center text-xs font-semibold uppercase tracking-wider text-ink/70"
                        >
                          {short}
                        </span>
                      ))}
                    </div>
                    {monthGrid(focused.year, focused.month).map((week) => (
                      <div key={week[0]?.iso} role="row" className="grid grid-cols-7">
                        {week.map((day, column) => {
                          const selected = day.iso === chosen;
                          const today = day.iso === popup.today;
                          const blocked = outOfRange(day.iso);
                          return (
                            <div
                              key={day.iso}
                              role="gridcell"
                              aria-selected={selected}
                              className="grid place-items-center"
                            >
                              <button
                                type="button"
                                data-day={day.iso}
                                data-focus={day.iso === popup.focus}
                                tabIndex={day.iso === popup.focus ? 0 : -1}
                                aria-label={formatLong(day.iso)}
                                aria-current={today ? 'date' : undefined}
                                aria-disabled={blocked || undefined}
                                onClick={() => choose(day.iso)}
                                className={cn(
                                  'relative grid size-10 place-items-center rounded-[12px] text-sm font-medium tabular',
                                  'transition-colors duration-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                                  selected
                                    ? 'bg-brand font-bold text-canvas shadow-raised'
                                    : cn(
                                        !blocked && 'hover:bg-well',
                                        day.inMonth
                                          ? column >= 5
                                            ? 'text-brand'
                                            : 'text-ink'
                                          : 'text-ink/65',
                                        today && 'ring-2 ring-inset ring-accent-500',
                                      ),
                                  blocked && 'cursor-not-allowed opacity-35',
                                )}
                              >
                                {day.day}
                                {selected ? (
                                  <span
                                    aria-hidden="true"
                                    className="absolute bottom-1 h-0.5 w-4 rounded-full bg-accent-500"
                                  />
                                ) : null}
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    ))}
                  </div>

                  {/* ---- Footer ---- */}
                  <div className="mt-2 flex items-center justify-between gap-2 border-t border-line pt-2">
                    <button
                      type="button"
                      disabled={outOfRange(popup.today)}
                      onClick={() => choose(popup.today)}
                      className="ct-btn ct-btn--ghost inline-flex min-h-10 items-center px-3 text-sm font-semibold"
                    >
                      Today
                    </button>
                    {chosen !== '' ? (
                      <button
                        type="button"
                        onClick={() => {
                          onChange('');
                          closeCalendar(true);
                        }}
                        className="ct-btn ct-btn--ghost inline-flex min-h-10 items-center px-3 text-sm font-semibold"
                      >
                        Clear
                      </button>
                    ) : null}
                  </div>
                </>
              ) : (
                /* ---- The twelve months of one year ---- */
                <div
                  role="group"
                  aria-labelledby={titleId}
                  className="grid grid-cols-3 gap-1.5 pb-1"
                >
                  {MONTH_NAMES.map((name, month) => {
                    const first = toIso(focused.year, month, 1);
                    const last = toIso(focused.year, month, daysInMonth(focused.year, month));
                    const blocked = last < lowest || first > highest;
                    const current = month === focused.month;
                    const holdsChosen = chosen !== '' && chosen.slice(0, 7) === first.slice(0, 7);
                    return (
                      <button
                        key={name}
                        type="button"
                        data-month={month}
                        data-focus={current}
                        tabIndex={current ? 0 : -1}
                        aria-label={`${name} ${focused.year}`}
                        aria-pressed={holdsChosen}
                        aria-disabled={blocked || undefined}
                        onClick={() => {
                          if (blocked) return;
                          const day = Math.min(focused.day, daysInMonth(focused.year, month));
                          setPopup({
                            ...popup,
                            mode: 'days',
                            focus: clampIso(toIso(focused.year, month, day), lowest, highest),
                          });
                        }}
                        className={cn(
                          'relative min-h-12 rounded-[12px] text-sm font-semibold transition-colors duration-100',
                          'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand',
                          holdsChosen
                            ? 'bg-brand text-canvas shadow-raised'
                            : 'text-ink hover:bg-well',
                          blocked && 'cursor-not-allowed opacity-35',
                        )}
                      >
                        {name.slice(0, 3)}
                        {holdsChosen ? (
                          <span
                            aria-hidden="true"
                            className="absolute bottom-1.5 left-1/2 h-0.5 w-4 -translate-x-1/2 rounded-full bg-accent-500"
                          />
                        ) : null}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>,
            popup.placement.host,
          )
        : null}
    </div>
  );
}
