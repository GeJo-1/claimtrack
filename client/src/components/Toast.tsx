/**
 * ============================================================
 * FILE: client/src/components/Toast.tsx
 * PURPOSE: Small messages that pop up briefly ("Saved", "Upload failed").
 * USED BY: any page: call const toast = useToast(); toast.success("Saved.").
 * HOW IT WORKS (plain English): 1) <ToastProvider> wraps the app once
 *   2) useToast() gives success / error / info functions 3) each message
 *   slides up, stays 5 seconds (8 for errors) then fades away, or closes with X
 *   4) screen readers announce them; errors are announced more urgently.
 * RELATED REQUIREMENT: Section 6.1 Toast; Section 6.2 toasts animated with Motion
 * ============================================================
 */

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { transition } from '@/motion.config';
import { Icon, type IconName } from './Icon';
import { IconButton } from './IconButton';

// ------------------------------------------------------------
// SECTION 1: Types and styles
// ------------------------------------------------------------
type ToastKind = 'success' | 'error' | 'info';
interface ToastItem {
  id: number;
  kind: ToastKind;
  message: string;
}
interface ToastApi {
  success: (message: string) => void;
  error: (message: string) => void;
  info: (message: string) => void;
}

const KIND_STYLE: Record<
  ToastKind,
  { icon: IconName; color: string; stripe: string; lifetimeMs: number }
> = {
  success: {
    icon: 'check',
    color: 'text-status-settled',
    stripe: 'bg-status-settled',
    lifetimeMs: 5000,
  },
  error: { icon: 'warning', color: 'text-danger', stripe: 'bg-danger', lifetimeMs: 8000 },
  info: {
    icon: 'info',
    color: 'text-status-submitted',
    stripe: 'bg-status-submitted',
    lifetimeMs: 5000,
  },
};
const MAX_VISIBLE = 4;

const ToastContext = createContext<ToastApi | null>(null);

// ------------------------------------------------------------
// SECTION 2: The provider (holds the list and draws the messages)
// ------------------------------------------------------------

/** Wrap the whole app in this once. */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number): void => {
    setItems((current) => current.filter((item) => item.id !== id));
  }, []);

  const push = useCallback(
    (kind: ToastKind, message: string): void => {
      const id = nextId.current++;
      setItems((current) => [...current.slice(-(MAX_VISIBLE - 1)), { id, kind, message }]);
      window.setTimeout(() => dismiss(id), KIND_STYLE[kind].lifetimeMs);
    },
    [dismiss],
  );

  const api = useMemo<ToastApi>(
    () => ({
      success: (message) => push('success', message),
      error: (message) => push('error', message),
      info: (message) => push('info', message),
    }),
    [push],
  );

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-3 p-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
      >
        <AnimatePresence>
          {items.map((item) => (
            <motion.div
              key={item.id}
              layout
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              transition={transition.base}
              role={item.kind === 'error' ? 'alert' : 'status'}
              className="ct-surface pointer-events-auto relative flex w-full max-w-md items-start gap-3 overflow-hidden rounded-card py-4 pr-4 pl-5 shadow-floating"
            >
              {/* A coloured edge shows the kind of message (the icon and words say it too). */}
              <span
                aria-hidden="true"
                className={`absolute inset-y-0 left-0 w-1.5 ${KIND_STYLE[item.kind].stripe}`}
              />
              <Icon
                name={KIND_STYLE[item.kind].icon}
                size={24}
                weight="duotone"
                className={KIND_STYLE[item.kind].color}
              />
              <p className="flex-1 pt-0.5 text-ink">{item.message}</p>
              <IconButton
                icon="close"
                label="Dismiss message"
                onClick={() => dismiss(item.id)}
                className="-m-2"
              />
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </ToastContext.Provider>
  );
}

// ------------------------------------------------------------
// SECTION 3: The hook
// ------------------------------------------------------------

/** Returns { success, error, info }. Must be used inside <ToastProvider>. */
export function useToast(): ToastApi {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used inside <ToastProvider>');
  return context;
}
