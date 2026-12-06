import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, CheckCircle2, Crown, Info, Lock, X, type LucideIcon } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { STATUS_LABEL, TIER_LABEL, TIER_STYLE } from '../lib/format';
import type { OrderStatus, Tier } from '../lib/types';
import { dismissToast, useAppDispatch, useAppSelector } from '../store';

export function TierBadge({ tier, locked = false, className = '' }: { tier: Tier; locked?: boolean; className?: string }) {
  return (
    <span className={`chip whitespace-nowrap ${TIER_STYLE[tier].chip} ${className}`}>
      {locked ? <Lock size={11} /> : tier === 'VIP_BLACK' ? <Crown size={11} /> : null}
      {TIER_LABEL[tier]}
    </span>
  );
}

const STATUS_STYLE: Record<OrderStatus, string> = {
  Pending: 'bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-300',
  Packed: 'bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-300',
  'On the way': 'bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300',
  Out_for_Delivery: 'bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-300',
  Delivered: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-300',
  Cancelled: 'bg-rose-100 text-rose-700 dark:bg-rose-400/15 dark:text-rose-300',
};

/** `awaitingPayment`: an online order whose payment has not gone through yet. */
export function StatusPill({ status, awaitingPayment = false }: { status: OrderStatus; awaitingPayment?: boolean }) {
  if (awaitingPayment && status === 'Pending') {
    return <span className="chip whitespace-nowrap bg-orange-100 text-orange-800 dark:bg-orange-400/15 dark:text-orange-300">Awaiting payment</span>;
  }
  return <span className={`chip whitespace-nowrap ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

export function Spinner({ size = 16 }: { size?: number }) {
  return <span className="inline-block animate-spin rounded-full border-2 border-current border-t-transparent" style={{ width: size, height: size }} />;
}

export function EmptyState({ icon: Icon, title, children }: { icon: LucideIcon; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-16 text-center">
      <span className="mb-4 flex h-16 w-16 items-center justify-center rounded-3xl bg-ink-100 text-ink-400 dark:bg-ink-800">
        <Icon size={28} />
      </span>
      <h3 className="font-display text-xl font-semibold text-ink-900 dark:text-white">{title}</h3>
      <div className="mt-2 max-w-sm text-sm text-ink-500 dark:text-ink-400">{children}</div>
    </div>
  );
}

/** Centered dialog on desktop, bottom sheet on mobile. Closes on Escape and backdrop click. */
export function Modal({ open, onClose, children, wide = false, label }: { open: boolean; onClose: () => void; children: ReactNode; wide?: boolean; label: string }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    document.addEventListener('keydown', onKey);
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = '';
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open && (
        <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
          <motion.div className="absolute inset-0 bg-ink-950/60 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label={label}
            className={`relative max-h-[92vh] w-full overflow-y-auto rounded-t-[2rem] bg-white shadow-2xl sm:rounded-[2rem] dark:bg-ink-900 ${wide ? 'sm:max-w-4xl' : 'sm:max-w-lg'}`}
            initial={{ opacity: 0, y: 40, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.98 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
          >
            <button type="button" onClick={onClose} aria-label="Close" className="absolute right-4 top-4 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-white/80 text-ink-600 backdrop-blur hover:bg-white dark:bg-ink-800/80 dark:text-ink-200">
              <X size={18} />
            </button>
            {children}
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

export function Toasts() {
  const toasts = useAppSelector((s) => s.ui.toasts);
  const dispatch = useAppDispatch();
  const icons = { success: CheckCircle2, error: AlertCircle, info: Info };
  const colors = { success: 'text-emerald-500', error: 'text-rose-500', info: 'text-gold-500' };
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6" aria-live="polite">
      <AnimatePresence>
        {toasts.map((t) => {
          const Icon = icons[t.kind];
          return (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className="pointer-events-auto flex w-full max-w-md items-center gap-3 rounded-2xl bg-ink-950 px-4 py-3 text-sm text-white shadow-2xl dark:bg-white dark:text-ink-950"
            >
              <Icon size={18} className={colors[t.kind]} />
              <span className="flex-1 font-medium">{t.message}</span>
              <button type="button" onClick={() => dispatch(dismissToast(t.id))} aria-label="Dismiss" className="opacity-60 hover:opacity-100">
                <X size={16} />
              </button>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}

export function ErrorNote({ children }: { children: ReactNode }) {
  return (
    <p className="flex items-start gap-2 rounded-2xl bg-rose-50 p-3 text-sm text-rose-700 dark:bg-rose-500/10 dark:text-rose-300">
      <AlertCircle size={16} className="mt-0.5 shrink-0" />
      <span>{children}</span>
    </p>
  );
}
