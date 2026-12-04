import { useMemo, useState } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { BarChart3, Clock, Download, Receipt, Trophy } from 'lucide-react';
import { useStore } from '../lib/store';
import { PAYMENT_LABEL, type PaymentMethod } from '../lib/types';
import { addDays, fmtDate, money, startOfDay } from '../lib/format';
import { completed, dailySeries, topProducts } from '../lib/stats';
import { Chips, Empty, PageHeader, Sheet, useToast } from '../components/ui';

type Filter = 'all' | 'today' | 'week' | 'month' | 'custom';
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'Todo' }, { key: 'today', label: 'Hoy' }, { key: 'week', label: '7 días' }, { key: 'month', label: 'Este mes' }, { key: 'custom', label: 'Rango' },
];
type Pay = Exclude<PaymentMethod, 'pendiente'>;
const PAYS: Pay[] = ['efectivo', 'transferencia', 'mercadopago'];

export default function Sales() {
  const toast = useToast();
  const { data, confirmPayment } = useStore();
  const [filter, setFilter] = useState<Filter>('all');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [chartRange, setChartRange] = useState<7 | 30>(7);
  const [paying, setPaying] = useState<string | null>(null);
  const [payMethod, setPayMethod] = useState<Pay>('efectivo');

  const done = useMemo(() => completed(data.sales), [data.sales]);
  const pending = data.sales.filter((s) => s.status === 'pending');

  const filtered = useMemo(() => {
    const now = new Date();
    return done.filter((s) => {
      if (filter === 'all') return true;
      if (filter === 'today') return s.ts >= startOfDay(now).getTime();
      if (filter === 'week') return s.ts >= addDays(startOfDay(now), -6).getTime();
      if (filter === 'month') return new Date(s.ts).getMonth() === now.getMonth() && new Date(s.ts).getFullYear() === now.getFullYear();
      if (!from || !to) return true;
      return s.ts >= new Date(`${from}T00:00:00`).getTime() && s.ts <= new Date(`${to}T23:59:59`).getTime();
    }).sort((a, b) => b.ts - a.ts);
  }, [done, filter, from, to]);

  const revenue = filtered.reduce((s, x) => s + x.amount, 0);
  const itemsSold = filtered.reduce((s, x) => s + x.items.reduce((a, i) => a + i.quantity, 0), 0);
  const avg = filtered.length ? revenue / filtered.length : 0;
  const top = topProducts(filtered, 3);
  const series = useMemo(() => dailySeries(done, chartRange), [done, chartRange]);
  const byMethod = PAYS.map((m) => ({ m, total: filtered.filter((s) => s.paymentMethod === m).reduce((a, s) => a + s.amount, 0) }));
  const customIncomplete = filter === 'custom' && (!from || !to);

  const exportPdf = async () => {
    // Se carga bajo demanda para no inflar el bundle inicial
    const [{ default: jsPDF }, { default: autoTable }] = await Promise.all([import('jspdf'), import('jspdf-autotable')]);
    const doc = new jsPDF();
    doc.setFontSize(18); doc.text('MyBurgers POS — Reporte de ventas (DEMO)', 14, 18);
    doc.setFontSize(10);
    doc.text(`Período: ${FILTERS.find((f) => f.key === filter)!.label} · Generado: ${fmtDate(new Date())}`, 14, 26);
    doc.text(`Transacciones: ${filtered.length}   Ingresos: ${money(revenue)}   Ticket promedio: ${money(avg)}`, 14, 32);
    autoTable(doc, {
      startY: 38,
      head: [['Fecha', 'Detalle', 'Pago', 'Total']],
      body: filtered.map((s) => [fmtDate(s.ts), s.items.map((i) => `${i.quantity}× ${i.name}`).join(', '), PAYMENT_LABEL[s.paymentMethod], money(s.amount)]),
      headStyles: { fillColor: [238, 108, 43] },
      styles: { fontSize: 8 },
    });
    doc.save(`ventas-demo-${new Date().toISOString().slice(0, 10)}.pdf`);
    toast('Reporte PDF generado');
  };

  return (
    <div className="pb-4">
      <PageHeader title="Ventas" icon={<BarChart3 size={22} />}
        right={<button onClick={exportPdf} disabled={filtered.length === 0} className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-2 text-xs font-bold text-primary disabled:opacity-40"><Download size={14} /> PDF</button>} />

      <div className="space-y-4 px-4">
        {pending.length > 0 && (
          <section aria-label="Ventas pendientes" className="space-y-2 rounded-2xl border border-amber-300/60 bg-amber-50 p-3 dark:border-amber-700/40 dark:bg-amber-900/10">
            <h2 className="flex items-center gap-2 text-sm font-bold text-amber-700 dark:text-amber-400"><Clock size={16} /> Pendientes de cobro ({pending.length})</h2>
            {pending.map((s) => (
              <div key={s.id} className="card flex items-center gap-3 p-3">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{s.clientName ?? 'Consumidor final'}</p>
                  <p className="muted truncate text-xs">{s.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</p>
                </div>
                <div className="text-right"><p className="text-sm font-bold">{money(s.amount)}</p>
                  <button onClick={() => { setPaying(s.id); setPayMethod('efectivo'); }} className="mt-1 rounded-lg bg-primary px-2.5 py-1 text-xs font-bold text-white">Confirmar cobro</button></div>
              </div>
            ))}
          </section>
        )}

        <Chips label="Período" value={filter} onChange={setFilter} options={FILTERS} />
        {filter === 'custom' && (
          <div className="grid animate-fade-in grid-cols-2 gap-3">
            <label><span className="label">Desde</span><input type="date" className="input" value={from} max={to || undefined} onChange={(e) => setFrom(e.target.value)} /></label>
            <label><span className="label">Hasta</span><input type="date" className="input" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
          </div>
        )}
        {customIncomplete && <p className="muted text-xs">Elegí las dos fechas para filtrar. Mientras tanto se muestra todo.</p>}

        <div className="grid grid-cols-2 gap-3">
          <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-primary/5 p-4"><p className="muted text-xs font-semibold">Ingresos</p><p className="mt-1 text-xl font-bold">{money(revenue)}</p></div>
          <div className="card p-4"><p className="muted text-xs font-semibold">Transacciones</p><p className="mt-1 text-xl font-bold">{filtered.length}</p></div>
          <div className="card p-4"><p className="muted text-xs font-semibold">Ticket promedio</p><p className="mt-1 text-xl font-bold">{money(avg)}</p></div>
          <div className="card p-4"><p className="muted text-xs font-semibold">Unidades vendidas</p><p className="mt-1 text-xl font-bold">{itemsSold}</p></div>
        </div>

        <div className="card p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold">Ventas por día</h2>
            <div className="flex rounded-full border border-line p-0.5 dark:border-line-dark" role="group" aria-label="Rango del gráfico">
              {([7, 30] as const).map((r) => <button key={r} aria-pressed={chartRange === r} onClick={() => setChartRange(r)} className={`rounded-full px-3 py-1 text-xs font-bold ${chartRange === r ? 'bg-primary text-white' : 'muted'}`}>{r}D</button>)}
            </div>
          </div>
          <div className="h-44">
            <ResponsiveContainer width="99%" height="100%">
              <BarChart data={series} margin={{ top: 5, right: 5, left: -20, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9ca3af' }} interval={chartRange === 30 ? 4 : 0} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9ca3af' }} tickFormatter={(v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`)} />
                <Tooltip cursor={{ fill: 'rgba(238,108,43,.08)' }} formatter={(v) => [money(Number(v)), 'Ingresos']} contentStyle={{ background: '#221610', border: 0, borderRadius: 12, color: '#fff' }} labelStyle={{ color: '#ee6c2b', fontWeight: 700 }} />
                <Bar dataKey="revenue" fill="#ee6c2b" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {top.length > 0 && (
          <div className="card p-4">
            <h2 className="mb-3 flex items-center gap-2 font-bold"><Trophy size={16} className="text-amber-500" /> Más vendidos</h2>
            <ol className="space-y-2.5">
              {top.map((t, i) => (
                <li key={t.name} className="flex items-center gap-3 text-sm">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-primary/10 text-xs font-bold text-primary">{i + 1}</span>
                  <span className="flex-1 font-medium">{t.name}</span><span className="muted font-bold">{t.count} uds.</span>
                </li>
              ))}
            </ol>
            <div className="mt-4 grid grid-cols-3 gap-2 border-t border-line pt-3 text-center dark:border-line-dark">
              {byMethod.map((b) => <div key={b.m}><p className="muted text-[10px] font-semibold uppercase">{PAYMENT_LABEL[b.m]}</p><p className="text-sm font-bold">{money(b.total)}</p></div>)}
            </div>
          </div>
        )}

        <section aria-label="Historial">
          <h2 className="mb-3 px-1 text-lg font-bold">Historial</h2>
          {filtered.length === 0 && <Empty icon={<Receipt size={44} />} text="No hay ventas en este período" />}
          <div className="space-y-2">
            {filtered.slice(0, 40).map((s) => (
              <div key={s.id} className="card flex items-center gap-3 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400"><Receipt size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{s.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</p>
                  <p className="muted truncate text-xs">{fmtDate(s.ts)} · {new Date(s.ts).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })} · {PAYMENT_LABEL[s.paymentMethod]}{s.clientName ? ` · ${s.clientName}` : ''}</p>
                </div>
                <span className="shrink-0 text-sm font-bold text-green-600 dark:text-green-400">{money(s.amount)}</span>
              </div>
            ))}
            {filtered.length > 40 && <p className="muted py-2 text-center text-xs">Mostrando las 40 más recientes de {filtered.length}. El PDF incluye todas.</p>}
          </div>
        </section>
      </div>

      <Sheet open={!!paying} onClose={() => setPaying(null)} title="Confirmar cobro"
        footer={<button className="btn-primary w-full" onClick={() => { confirmPayment(paying!, payMethod); setPaying(null); toast('Cobro registrado'); }}>Registrar cobro</button>}>
        <p className="muted text-sm">Elegí cómo se cobró. La venta pasa a completada y suma a los ingresos.</p>
        <div className="space-y-2" role="radiogroup" aria-label="Método de cobro">
          {PAYS.map((m) => (
            <button key={m} role="radio" aria-checked={payMethod === m} onClick={() => setPayMethod(m)}
              className={`flex w-full items-center justify-between rounded-2xl border-2 p-3.5 text-sm font-bold ${payMethod === m ? 'border-primary bg-primary/10' : 'border-line dark:border-line-dark'}`}>
              {PAYMENT_LABEL[m]}
              <span className={`h-5 w-5 rounded-full border-2 ${payMethod === m ? 'border-primary bg-primary' : 'border-line dark:border-line-dark'}`} />
            </button>
          ))}
        </div>
      </Sheet>
    </div>
  );
}
