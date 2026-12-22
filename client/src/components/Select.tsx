/**
 * ============================================================
 * FILE: client/src/components/Select.tsx
 * PURPOSE: ClaimTrack's own drop-down list, with its label and hint built in.
 * USED BY: the staff queue filters (status, type, assigned to, priority, age, sort).
 * HOW IT WORKS (plain English): 1) you write ordinary <option> elements inside it, exactly as for
 *   a normal select 2) the closed box looks like our text fields and shows the chosen option
 *   3) clicking it opens our own styled list (the selected row has an amber bar and a tick) that
 *   flips upward when there is no room below 4) it works fully by keyboard: Up and Down arrows,
 *   Home and End, Enter or Space to choose, Escape to close, or just type the first letters of
 *   an option 5) screen readers get the standard "combobox with a listbox" markup 6) onChange gives
 *   you event.target.value, like a normal select.
 * RELATED REQUIREMENT: Section 6.1 accessibility; Section 6.4 mobile forms; Section 6.3 (custom controls)
 * ============================================================
 */

import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import { cn } from '@/lib/cn';
import { Icon } from './Icon';

// ------------------------------------------------------------
// SECTION 1: Reading the <option> children
// What it does: turns the <option> elements you write into a plain list of choices.
// ------------------------------------------------------------
interface Choice {
  value: string;
  label: string;
  disabled: boolean;
}

interface OptionProps {
  value?: string | number;
  disabled?: boolean;
  children?: ReactNode;
}

/** The words inside some React content, ignoring tags (so "{name} ({count} open)" works). */
function textOf(node: ReactNode): string {
  if (node === null || node === undefined || typeof node === 'boolean') return '';
  if (typeof node === 'string' || typeof node === 'number') return String(node);
  if (Array.isArray(node)) return node.map(textOf).join('');
  if (isValidElement<{ children?: ReactNode }>(node)) return textOf(node.props.children);
  return '';
}

function readChoices(children: ReactNode): Choice[] {
  const choices: Choice[] = [];
  Children.forEach(children, (child) => {
    if (!isValidElement<OptionProps>(child) || child.type !== 'option') return;
    const label = textOf(child.props.children);
    choices.push({
      value: child.props.value === undefined ? label : String(child.props.value),
      label,
      disabled: child.props.disabled === true,
    });
  });
  return choices;
}

// ------------------------------------------------------------
// SECTION 2: Where the open list goes
// What it does: works out the list's position from the closed box's position on screen.
// Why: the list is drawn in a "portal" (outside the page layout) so no card or table with
//      hidden overflow can cut it off. Inside a pop-up window it is placed inside that window,
//      because a pop-up sits above everything else on the page.
// ------------------------------------------------------------
interface Placement {
  host: HTMLElement;
  left: number;
  width: number;
  top?: number;
  bottom?: number;
  maxHeight: number;
}

const GAP = 6;
const MARGIN = 12;
const LIST_MAX = 320;

function placeBelowOrAbove(trigger: HTMLElement): Placement {
  const rect = trigger.getBoundingClientRect();
  const room = { below: window.innerHeight - rect.bottom - MARGIN, above: rect.top - MARGIN };
  const flip = room.below < 200 && room.above > room.below;
  const host = trigger.closest('dialog') ?? document.body;
  return {
    host,
    left: rect.left,
    width: rect.width,
    maxHeight: Math.min(LIST_MAX, Math.max(120, flip ? room.above : room.below)),
    ...(flip ? { bottom: window.innerHeight - rect.top + GAP } : { top: rect.bottom + GAP }),
  };
}

// ------------------------------------------------------------
// SECTION 3: The component
// ------------------------------------------------------------
interface SelectProps {
  label: string;
  value: string;
  /** Called with an object shaped like a normal change event: event.target.value. */
  onChange?: ((event: { target: { value: string } }) => void) | undefined;
  hint?: string | undefined;
  id?: string | undefined;
  disabled?: boolean | undefined;
  className?: string | undefined;
  /** Ordinary <option> elements. */
  children?: ReactNode;
}

/** A labelled drop-down. Behaves like a native select but looks like ClaimTrack. */
export function Select({
  label,
  value,
  onChange,
  hint,
  id,
  disabled = false,
  className,
  children,
}: SelectProps) {
  const autoId = useId();
  const selectId = id ?? autoId;
  const labelId = `${selectId}-label`;
  const hintId = `${selectId}-hint`;
  const listId = `${selectId}-list`;

  const choices = readChoices(children);
  const selectedIndex = choices.findIndex((choice) => choice.value === value);
  const selected = choices[selectedIndex];

  const [placement, setPlacement] = useState<Placement | null>(null);
  const [active, setActive] = useState(-1);
  const open = placement !== null;

  const triggerRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const typed = useRef({ text: '', timer: 0 });

  const optionId = (index: number): string => `${listId}-${index}`;

  /** The next choice you can pick, moving in one direction (wraps at the ends). */
  function step(from: number, direction: 1 | -1): number {
    const total = choices.length;
    for (let tries = 1; tries <= total; tries += 1) {
      const index = (from + direction * tries + total * tries) % total;
      if (!choices[index]?.disabled) return index;
    }
    return from;
  }

  function openList(startAt?: number): void {
    const trigger = triggerRef.current;
    if (!trigger || disabled || choices.length === 0) return;
    setPlacement(placeBelowOrAbove(trigger));
    setActive(startAt ?? (selectedIndex >= 0 ? selectedIndex : step(-1, 1)));
  }

  function closeList(): void {
    setPlacement(null);
  }

  function choose(index: number): void {
    const choice = choices[index];
    if (!choice || choice.disabled) return;
    if (choice.value !== value) onChange?.({ target: { value: choice.value } });
    closeList();
    triggerRef.current?.focus();
  }

  // While open: close on an outside click, on resizing, and on scrolling anything but the list.
  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node;
      if (triggerRef.current?.contains(target) || listRef.current?.contains(target)) return;
      setPlacement(null);
    };
    const onScroll = (event: Event) => {
      if (listRef.current && event.target instanceof Node && listRef.current.contains(event.target))
        return;
      setPlacement(null);
    };
    const onResize = () => setPlacement(null);
    document.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('scroll', onScroll, true);
    window.addEventListener('resize', onResize);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', onResize);
    };
  }, [open]);

  // Keep the highlighted row inside the visible part of the list.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>('[data-active="true"]');
    if (!list || !row) return;
    if (row.offsetTop < list.scrollTop) list.scrollTop = row.offsetTop;
    else if (row.offsetTop + row.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = row.offsetTop + row.offsetHeight - list.clientHeight;
  }, [open, active]);

  // Stop the "type the first letters" timer if the component goes away.
  useEffect(() => {
    const memory = typed.current;
    return () => window.clearTimeout(memory.timer);
  }, []);

  /** Jumps to the first option starting with what has just been typed. */
  function typeAhead(letter: string): void {
    const memory = typed.current;
    window.clearTimeout(memory.timer);
    memory.text += letter.toLowerCase();
    memory.timer = window.setTimeout(() => {
      memory.text = '';
    }, 700);
    const found = choices.findIndex(
      (choice) => !choice.disabled && choice.label.toLowerCase().startsWith(memory.text),
    );
    if (found < 0) return;
    if (open) setActive(found);
    else openList(found);
  }

  function onKeyDown(event: KeyboardEvent<HTMLButtonElement>): void {
    switch (event.key) {
      case 'ArrowDown':
      case 'ArrowUp': {
        event.preventDefault();
        const direction = event.key === 'ArrowDown' ? 1 : -1;
        if (!open) openList();
        else setActive((current) => step(current, direction));
        return;
      }
      case 'Home':
      case 'End': {
        if (!open) return;
        event.preventDefault();
        setActive(event.key === 'Home' ? step(-1, 1) : step(0, -1));
        return;
      }
      case 'Enter':
      case ' ': {
        event.preventDefault();
        if (open) choose(active);
        else openList();
        return;
      }
      case 'Escape': {
        if (!open) return;
        // Stops a pop-up window around this list from closing as well.
        event.preventDefault();
        event.stopPropagation();
        closeList();
        return;
      }
      case 'Tab': {
        closeList();
        return;
      }
      default: {
        if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey)
          typeAhead(event.key);
      }
    }
  }

  return (
    <div className={className}>
      <label id={labelId} htmlFor={selectId} className="mb-1.5 block text-sm font-semibold">
        {label}
      </label>
      <button
        ref={triggerRef}
        id={selectId}
        type="button"
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? optionId(active) : undefined}
        aria-describedby={hint ? hintId : undefined}
        disabled={disabled}
        onClick={() => (open ? closeList() : openList())}
        onKeyDown={onKeyDown}
        className="ct-field flex min-h-12 w-full items-center justify-between gap-3 px-4 text-left text-base"
      >
        <span className="min-w-0 flex-1 truncate">{selected?.label ?? ''}</span>
        <Icon
          name="caretDown"
          size={18}
          className={cn(
            'shrink-0 text-brand transition-transform duration-200',
            open && 'rotate-180',
          )}
        />
      </button>
      {hint ? (
        <p id={hintId} className="mt-1.5 text-sm text-ink/70">
          {hint}
        </p>
      ) : null}

      {placement
        ? createPortal(
            <ul
              ref={listRef}
              id={listId}
              role="listbox"
              aria-labelledby={labelId}
              style={{
                position: 'fixed',
                left: placement.left,
                width: placement.width,
                maxHeight: placement.maxHeight,
                ...(placement.top !== undefined ? { top: placement.top } : {}),
                ...(placement.bottom !== undefined ? { bottom: placement.bottom } : {}),
              }}
              className="ct-pop z-[60] overflow-y-auto p-1.5 shadow-floating"
            >
              {choices.map((choice, index) => (
                <li
                  key={`${choice.value}-${index}`}
                  id={optionId(index)}
                  role="option"
                  tabIndex={-1}
                  aria-selected={index === selectedIndex}
                  aria-disabled={choice.disabled || undefined}
                  data-active={index === active}
                  onMouseEnter={() => !choice.disabled && setActive(index)}
                  // Keeps keyboard focus on the closed box while the list is clicked.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(index)}
                  className={cn(
                    'ct-option flex min-h-11 cursor-pointer items-center justify-between gap-3 px-3 py-2 text-base',
                    index === selectedIndex && 'font-semibold',
                    choice.disabled && 'cursor-not-allowed',
                  )}
                >
                  <span className="min-w-0 wrap-break-word">{choice.label}</span>
                  {index === selectedIndex ? (
                    <Icon
                      name="check"
                      size={18}
                      weight="duotone"
                      accent
                      className="shrink-0 text-brand"
                    />
                  ) : null}
                </li>
              ))}
            </ul>,
            placement.host,
          )
        : null}
    </div>
  );
}
