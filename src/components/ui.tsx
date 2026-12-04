import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, CheckCircle2, X } from 'lucide-react';

/* ───────── Header de pantalla ───────── */
export function PageHeader({ title, icon, back, right, sub }: { title: string; icon?: ReactNode; back?: boolean; right?: ReactNode; sub?: string }) {
  const nav = useNavigate();
  return (
    <header className="pt-safe sticky top-0 z-20 flex items-center gap-3 bg-bg/90 px-4 pb-3 backdrop-blur-md dark:bg-bg-dark/90">
      {back && (
        <button aria-label="Volver" onClick={() => nav(-1)} className="-ml-1 rounded-full p-2 text-ink hover:bg-black/5 dark:text-ink-dark dark:hover:bg-white/10">
          <ArrowLeft size={22} />
        </button>
      )}
      <div className="flex min-w-0 flex-1 items-center gap-2">
        {icon && <span className="text-primary">{icon}</span>}
        <div className="min-w-0">
          <h1 className="truncate text-xl font-bold text-ink dark:text-ink-dark">{title}</h1>
          {sub && <p className="muted truncate text-xs">{sub}</p>}
        </div>
      </div>
      {right}
    </header>
  );
}

/* ───────── Bottom sheet (formularios) ───────── */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const h = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-end sm:rounded-[36px]" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-black/50" onClick={onClose} />
      <div className="animate-sheet relative flex max-h-[92%] w-full flex-col rounded-t-3xl bg-bg shadow-2xl dark:bg-bg-dark">
        <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-line dark:bg-line-dark" />
        <div className="flex items-center justify-between px-5 pb-2 pt-3">
          <h2 className="text-lg font-bold text-ink dark:text-ink-dark">{title}</h2>
          <button aria-label="Cerrar" onClick={onClose} className="rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10 muted"><X size={20} /></button>
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto px-5 pb-4">{children}</div>
        {footer && <div className="border-t border-line bg-bg px-5 py-4 dark:border-line-dark dark:bg-bg-dark">{footer}</div>}
      </div>
    </div>
  );
}

/* ───────── Confirmación ───────── */
export function Confirm({ open, title, text, confirmLabel = 'Confirmar', danger, onConfirm, onCancel }: {
  open: boolean; title: string; text: string; confirmLabel?: string; danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-[60] flex items-center justify-center p-6 sm:rounded-[36px]" role="alertdialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 animate-fade-in bg-black/50" onClick={onCancel} />
      <div className="card animate-pop relative w-full max-w-sm p-5 shadow-2xl">
        <h3 className="text-lg font-bold text-ink dark:text-ink-dark">{title}</h3>
        <p className="muted mt-1.5 text-sm">{text}</p>
        <div className="mt-5 flex gap-3">
          <button className="btn-ghost flex-1" onClick={onCancel}>Cancelar</button>
          <button
            className={`flex-1 rounded-xl px-4 py-3 text-sm font-bold text-white transition active:scale-95 ${danger ? 'bg-red-500' : 'bg-primary'}`}
            onClick={onConfirm}
          >{confirmLabel}</button>
        </div>
      </div>
    </div>
  );
}

/* ───────── Toast ───────── */
type ToastFn = (text: string, ok?: boolean) => void;
const ToastCtx = createContext<ToastFn>(() => {});
export const useToast = () => useContext(ToastCtx);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [t, setT] = useState<{ text: string; ok: boolean; k: number } | null>(null);
  const show = useCallback<ToastFn>((text, ok = true) => setT({ text, ok, k: Date.now() }), []);
  useEffect(() => {
    if (!t) return;
    const id = setTimeout(() => setT(null), 3200);
    return () => clearTimeout(id);
  }, [t]);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      {t && (
        <div key={t.k} role="status" className="animate-fade-up pointer-events-none fixed inset-x-0 top-6 z-[70] flex justify-center px-4">
          <div className={`flex items-center gap-2 rounded-2xl px-4 py-3 text-sm font-bold text-white shadow-xl ${t.ok ? 'bg-emerald-600' : 'bg-red-500'}`}>
            {t.ok ? <CheckCircle2 size={18} /> : <AlertCircle size={18} />}
            {t.text}
          </div>
        </div>
      )}
    </ToastCtx.Provider>
  );
}

/* ───────── Piezas chicas ───────── */
export function Chips<T extends string>({ options, value, onChange, label }: {
  options: { key: T; label: string }[]; value: T; onChange: (k: T) => void; label?: string;
}) {
  return (
    <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-0.5" role="group" aria-label={label}>
      {options.map((o) => (
        <button
          key={o.key}
          aria-pressed={value === o.key}
          onClick={() => onChange(o.key)}
          className={`shrink-0 rounded-full border px-4 py-2 text-sm font-bold transition active:scale-95 ${
            value === o.key
              ? 'border-primary bg-primary text-white shadow-md shadow-primary/25'
              : 'border-line bg-surface text-ink hover:border-primary/50 dark:border-line-dark dark:bg-surface-dark dark:text-ink-dark'
          }`}
        >{o.label}</button>
      ))}
    </div>
  );
}

export function Empty({ icon, text }: { icon: ReactNode; text: string }) {
  return (
    <div className="muted flex flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="opacity-30">{icon}</div>
      <p className="font-medium">{text}</p>
    </div>
  );
}

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="label">{label}</span>
      {children}
    </label>
  );
}

export function FormError({ text }: { text: string | null }) {
  if (!text) return null;
  return (
    <p role="alert" className="flex items-center gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-600 dark:bg-red-900/20 dark:text-red-400">
      <AlertCircle size={16} className="shrink-0" /> {text}
    </p>
  );
}

export function Fab({ onClick, label, children }: { onClick: () => void; label: string; children: ReactNode }) {
  return (
    <button aria-label={label} onClick={onClick}
      className="fixed bottom-24 right-5 z-30 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/35 transition hover:scale-105 active:scale-95">
      {children}
    </button>
  );
}

export function Stepper({ value, onChange, min = 0 }: { value: number; onChange: (n: number) => void; min?: number }) {
  return (
    <div className="flex items-center gap-1 rounded-full border border-line bg-surface p-0.5 dark:border-line-dark dark:bg-surface-dark">
      <button aria-label="Quitar uno" onClick={() => onChange(Math.max(min, value - 1))} className="flex h-8 w-8 items-center justify-center rounded-full text-primary active:scale-90">−</button>
      <span className="w-6 text-center text-sm font-bold text-ink dark:text-ink-dark">{value}</span>
      <button aria-label="Agregar uno" onClick={() => onChange(value + 1)} className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-white active:scale-90">+</button>
    </div>
  );
}

/** Tile con emoji que reemplaza a las fotos de producto (la demo no usa imágenes reales). */
export function EmojiTile({ emoji, size = 56 }: { emoji: string; size?: number }) {
  return (
    <div className="flex shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary/20 to-amber-300/20" style={{ width: size, height: size, fontSize: size * 0.5 }} aria-hidden>
      {emoji}
    </div>
  );
}

/** Número del input → número seguro. */
export const toNum = (s: string) => {
  const n = parseFloat(s.replace(',', '.'));
  return Number.isFinite(n) ? n : 0;
};
