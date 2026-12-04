export const money = (n: number) =>
  new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(
    Number.isFinite(n) ? n : 0,
  );

export const num = (n: number, d = 2) =>
  new Intl.NumberFormat('es-AR', { maximumFractionDigits: d }).format(Number.isFinite(n) ? n : 0);

export const startOfDay = (d: Date) => {
  const x = new Date(d);
  x.setHours(0, 0, 0, 0);
  return x;
};
export const addDays = (d: Date, n: number) => {
  const x = new Date(d);
  x.setDate(x.getDate() + n);
  return x;
};
export const iso = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};
export const fromIso = (s: string) => new Date(`${s}T12:00:00`);
export const fmtDate = (d: Date | number | string) =>
  new Date(d).toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
export const fmtDay = (d: Date | number | string) =>
  new Date(d).toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });

export const timeAgo = (ts: number) => {
  const mins = Math.floor((Date.now() - ts) / 60000);
  if (mins < 1) return 'Justo ahora';
  if (mins < 60) return `hace ${mins} min`;
  const h = Math.floor(mins / 60);
  if (h < 24) return `hace ${h} h`;
  const d = Math.floor(h / 24);
  return d === 1 ? 'Ayer' : `hace ${d} días`;
};

export const uid = (p = 'id') => `${p}_${Math.random().toString(36).slice(2, 9)}`;
export const r2 = (n: number) => Math.round(n * 100) / 100;
