import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import {
  ArrowDownRight, ArrowUpRight, Bell, BookOpen, Calculator, ClipboardList, CreditCard, DollarSign, FileText,
  FlaskConical, Package, PlusSquare, Receipt, ShoppingBag, Tag, TrendingUp, Users, X,
} from 'lucide-react';
import { useStore } from '../lib/store';
import { addDays, fmtDay, fromIso, money, startOfDay, timeAgo, iso } from '../lib/format';
import { cogs, completed, dailySeries, topProducts } from '../lib/stats';
import Logo from '../components/Logo';

type Range = 7 | 30;

const ACTIONS = [
  { to: '/create-entry', icon: PlusSquare, label: 'Nuevo registro', sub: 'Cliente o receta', tone: 'blue' },
  { to: '/inventory', icon: Package, label: 'Ver stock', sub: 'Insumos', tone: 'amber' },
  { to: '/menu', icon: Tag, label: 'Menú', sub: 'Catálogo', tone: 'rose' },
  { to: '/cost-calculator', icon: Calculator, label: 'Calculadora', sub: 'Costear recetas', tone: 'green' },
  { to: '/clients', icon: Users, label: 'Clientes', sub: 'Directorio', tone: 'cyan' },
  { to: '/recipes', icon: BookOpen, label: 'Recetas', sub: 'Recetario', tone: 'pink' },
  { to: '/production', icon: FlaskConical, label: 'Producción', sub: 'Elaborar lotes', tone: 'orange' },
  { to: '/budgets', icon: FileText, label: 'Presupuestos', sub: 'Eventos', tone: 'violet' },
  { to: '/expenses', icon: CreditCard, label: 'Gastos', sub: 'Egresos', tone: 'red' },
] as const;

const TONES: Record<string, string> = {
  blue: 'bg-blue-100 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-900/30 dark:text-amber-400',
  rose: 'bg-rose-100 text-rose-600 dark:bg-rose-900/30 dark:text-rose-400',
  green: 'bg-green-100 text-green-600 dark:bg-green-900/30 dark:text-green-400',
  cyan: 'bg-cyan-100 text-cyan-600 dark:bg-cyan-900/30 dark:text-cyan-400',
  pink: 'bg-pink-100 text-pink-600 dark:bg-pink-900/30 dark:text-pink-400',
  orange: 'bg-orange-100 text-orange-600 dark:bg-orange-900/30 dark:text-orange-400',
  violet: 'bg-violet-100 text-violet-600 dark:bg-violet-900/30 dark:text-violet-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400',
};

export default function Dashboard() {
  const nav = useNavigate();
  const { data } = useStore();
  const [range, setRange] = useState<Range>(7);
  const [bell, setBell] = useState(false);

  const view = useMemo(() => {
    const from = addDays(startOfDay(new Date()), -(range - 1)).getTime();
    const sales = completed(data.sales).filter((s) => s.ts >= from);
    const todayFrom = startOfDay(new Date()).getTime();
    const today = sales.filter((s) => s.ts >= todayFrom);
    const total = sales.reduce((a, s) => a + s.amount, 0);
    const series = dailySeries(sales, range);
    const [yesterday, now] = [series[series.length - 2]?.revenue ?? 0, series[series.length - 1]?.revenue ?? 0];
    const change = yesterday === 0 ? (now > 0 ? 100 : 0) : Math.round(((now - yesterday) / yesterday) * 100);
    const startIso = iso(new Date(from));
    const expenses = data.expenses.filter((e) => e.date >= startIso).reduce((a, e) => a + e.amount, 0);
    const cost = cogs(sales, data);
    return {
      sales, series, total, change, expenses, cost,
      todayRevenue: today.reduce((a, s) => a + s.amount, 0),
      todayCount: today.length,
      avg: sales.length ? total / sales.length : 0,
      recent: [...sales].sort((a, b) => b.ts - a.ts).slice(0, 5),
      top: topProducts(sales, 1)[0],
    };
  }, [data, range]);

  const net = view.total - view.cost - view.expenses;
  const margin = view.total > 0 ? (net / view.total) * 100 : 0;

  const urgent = useMemo(() => {
    const limit = iso(addDays(new Date(), 1));
    return data.orders.filter((o) => o.status !== 'delivered' && o.deliveryDate <= limit).sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
  }, [data.orders]);
  const todayIso = iso(new Date());

  const notifications = [
    view.todayCount > 0 && { icon: ShoppingBag, color: 'text-green-500', text: `${view.todayCount} venta${view.todayCount > 1 ? 's' : ''} hoy — ${money(view.todayRevenue)}`, time: 'Hoy' },
    view.top && { icon: TrendingUp, color: 'text-orange-500', text: `"${view.top.name}" es lo más vendido (${view.top.count} uds.)`, time: `Últimos ${range} días` },
    view.avg > 0 && { icon: DollarSign, color: 'text-blue-500', text: `Ticket promedio: ${money(view.avg)}`, time: 'Promedio del período' },
    data.sales.some((s) => s.status === 'pending') && { icon: Receipt, color: 'text-amber-500', text: 'Tenés ventas pendientes de cobro', time: 'Ver en Ventas' },
    data.ingredients.some((i) => i.stock <= i.minStock) && { icon: Package, color: 'text-red-500', text: `${data.ingredients.filter((i) => i.stock <= i.minStock).length} insumos con stock bajo`, time: 'Ver en Stock' },
  ].filter(Boolean) as { icon: typeof Bell; color: string; text: string; time: string }[];

  return (
    <div className="pb-4">
      <header className="pt-safe sticky top-0 z-20 flex items-center justify-between bg-bg/90 px-6 pb-4 backdrop-blur-md dark:bg-bg-dark/90">
        <button className="flex items-center gap-3 text-left" onClick={() => nav('/profile')} aria-label="Ir al perfil">
          <div className="relative">
            <Logo size="sm" text={false} />
            <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-bg bg-green-500 dark:border-bg-dark" />
          </div>
          <div>
            <p className="muted text-sm font-medium">Buen día,</p>
            <p className="text-lg font-bold leading-tight text-ink dark:text-ink-dark">Cuenta Demo</p>
          </div>
        </button>
        <div className="relative">
          <button aria-label="Notificaciones" onClick={() => setBell(!bell)} className="muted relative rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10">
            <Bell size={22} />
            {notifications.length > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full border-2 border-bg bg-primary dark:border-bg-dark" />}
          </button>
          {bell && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setBell(false)} />
              <div className="card animate-fade-in absolute right-0 top-12 z-50 w-72 shadow-2xl">
                <div className="flex items-center justify-between px-4 pb-1 pt-4">
                  <h3 className="font-bold">Notificaciones</h3>
                  <button aria-label="Cerrar" onClick={() => setBell(false)} className="rounded-full p-1 hover:bg-black/5 dark:hover:bg-white/10"><X size={16} className="muted" /></button>
                </div>
                <ul className="max-h-64 space-y-1 overflow-y-auto px-4 pb-4">
                  {notifications.length === 0 && <li className="muted py-3 text-sm">Sin novedades por ahora.</li>}
                  {notifications.map((n, i) => (
                    <li key={i} className="flex items-start gap-3 py-2">
                      <n.icon size={18} className={`mt-0.5 shrink-0 ${n.color}`} />
                      <div><p className="text-sm font-medium leading-snug">{n.text}</p><p className="muted mt-0.5 text-xs">{n.time}</p></div>
                    </li>
                  ))}
                </ul>
              </div>
            </>
          )}
        </div>
      </header>

      <section className="px-6 py-2">
        <h2 className="mb-4 px-1 text-xl font-bold">Resumen</h2>
        <div className="grid grid-cols-2 gap-3">
          <div className="flex flex-col gap-2 rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-primary/5 p-4 dark:from-primary/20">
            <div className="flex items-center gap-2"><span className="rounded-lg bg-primary/15 p-1.5 text-primary"><DollarSign size={18} /></span><p className="muted text-xs font-semibold">Hoy</p></div>
            <p className="text-2xl font-bold tracking-tight">{money(view.todayRevenue)}</p>
            <p className={`flex items-center gap-1 text-xs font-bold ${view.change >= 0 ? 'text-green-500' : 'text-red-500'}`}>
              {view.change >= 0 ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
              {view.change >= 0 ? '+' : ''}{view.change}% vs ayer
            </p>
          </div>
          <div className="card flex flex-col gap-2 p-4">
            <div className="flex items-center gap-2"><span className="rounded-lg bg-blue-100 p-1.5 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400"><ShoppingBag size={18} /></span><p className="muted text-xs font-semibold">Órdenes</p></div>
            <p className="text-2xl font-bold tracking-tight">{view.todayCount}</p>
            <p className="muted text-xs font-semibold">Ticket prom. {money(view.avg)}</p>
          </div>
          <div className="card col-span-2 flex items-center justify-between p-4">
            <div className="flex items-center gap-3">
              <span className="rounded-lg bg-green-100 p-2 text-green-600 dark:bg-green-900/30 dark:text-green-400"><TrendingUp size={20} /></span>
              <div><p className="muted text-xs font-semibold">Últimos {range} días</p><p className="text-xl font-bold tracking-tight">{money(view.total)}</p></div>
            </div>
            <p className="muted text-xs font-semibold">{view.sales.length} ventas</p>
          </div>
        </div>
      </section>

      {urgent.length > 0 && (
        <section className="px-6 py-2">
          <div className="mb-3 flex items-center justify-between px-1">
            <div className="flex items-center gap-2">
              <ClipboardList size={18} className="text-primary" /><h2 className="text-xl font-bold">Pedidos</h2>
              <span className="rounded-full bg-red-500 px-2 py-0.5 text-xs font-bold text-white">{urgent.length}</span>
            </div>
            <button onClick={() => nav('/orders')} className="text-sm font-bold text-primary">Ver todo</button>
          </div>
          <div className="space-y-2">
            {urgent.slice(0, 3).map((o) => (
              <button key={o.id} onClick={() => nav('/orders')} className="card flex w-full items-center gap-3 p-3 text-left transition hover:border-primary/40">
                <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${o.deliveryDate < todayIso ? 'bg-red-500' : o.deliveryDate === todayIso ? 'bg-amber-400' : 'bg-slate-400'}`} />
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{o.clientName}</p><p className="muted text-xs">{fmtDay(fromIso(o.deliveryDate))}</p></div>
                <div className="text-right"><p className="text-sm font-bold">{money(o.totalAmount - o.deposit)}</p><p className="muted text-[10px]">saldo</p></div>
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="px-6 py-2">
        <h2 className="mb-4 px-1 text-xl font-bold">Ganancia real</h2>
        <div className="card space-y-3 p-4 text-sm">
          <Row label="Ingresos" value={`+${money(view.total)}`} tone="text-green-600 dark:text-green-400" />
          <Row label="Costo de mercadería" value={`−${money(view.cost)}`} tone="text-red-500" />
          <Row label="Gastos" value={`−${money(view.expenses)}`} tone="text-red-500" />
          <div className="flex justify-between border-t border-line pt-3 text-base font-bold dark:border-line-dark">
            <span>Ganancia neta</span>
            <span className={net >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}>
              {net >= 0 ? '+' : ''}{money(net)} <span className="ml-1 text-xs opacity-70">({margin.toFixed(0)}%)</span>
            </span>
          </div>
        </div>
      </section>

      <section className="px-6 py-4">
        <div className="mb-4 flex items-center justify-between px-1">
          <h2 className="text-xl font-bold">Rendimiento</h2>
          <div className="flex rounded-full border border-line bg-surface p-0.5 dark:border-line-dark dark:bg-surface-dark" role="group" aria-label="Período">
            {([7, 30] as Range[]).map((r) => (
              <button key={r} aria-pressed={range === r} onClick={() => setRange(r)}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${range === r ? 'bg-primary text-white shadow-sm' : 'muted'}`}>{r}D</button>
            ))}
          </div>
        </div>
        <div className="card p-5">
          <div className="h-52 w-full">
            <ResponsiveContainer width="99%" height="100%">
              <AreaChart data={view.series} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}>
                <defs>
                  <linearGradient id="gRev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#ee6c2b" stopOpacity={0.35} /><stop offset="95%" stopColor="#ee6c2b" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.08} vertical={false} />
                <XAxis dataKey="name" axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9ca3af' }} dy={10} interval={range === 30 ? 4 : 0} />
                <YAxis axisLine={false} tickLine={false} tick={{ fontSize: 10, fill: '#9ca3af' }} tickFormatter={(v: number) => (v >= 1000 ? `$${(v / 1000).toFixed(0)}k` : `$${v}`)} />
                <Tooltip content={<ChartTip />} cursor={{ stroke: '#ee6c2b', strokeDasharray: '4 4' }} />
                <Area type="monotone" dataKey="revenue" stroke="#ee6c2b" strokeWidth={2.5} fill="url(#gRev)" dot={false} activeDot={{ r: 5, stroke: '#ee6c2b', strokeWidth: 2, fill: '#fff' }} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>

      <section className="px-6 py-2">
        <h2 className="mb-4 px-1 text-xl font-bold">Accesos rápidos</h2>
        <div className="grid grid-cols-2 gap-4">
          {ACTIONS.map((a, i) => (
            <button key={a.to} onClick={() => nav(a.to)}
              className="card animate-fade-up group flex flex-col items-center justify-center rounded-3xl p-6 transition hover:-translate-y-1 hover:shadow-lg active:scale-95"
              style={{ animationDelay: `${i * 50}ms` }}>
              <span className={`mb-3 flex h-12 w-12 items-center justify-center rounded-2xl transition group-hover:rotate-3 group-hover:scale-110 ${TONES[a.tone]}`}><a.icon size={24} /></span>
              <span className="text-sm font-bold transition group-hover:text-primary">{a.label}</span>
              <span className="muted mt-1 text-[10px]">{a.sub}</span>
            </button>
          ))}
        </div>
      </section>

      {view.recent.length > 0 && (
        <section className="px-6 py-4">
          <div className="mb-4 flex items-center justify-between px-1">
            <h2 className="text-xl font-bold">Ventas recientes</h2>
            <button onClick={() => nav('/sales')} className="text-sm font-bold text-primary">Ver todo</button>
          </div>
          <div className="space-y-2">
            {view.recent.map((s) => (
              <div key={s.id} className="card flex items-center gap-3 p-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-green-50 text-green-600 dark:bg-green-900/20 dark:text-green-400"><Receipt size={20} /></span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-bold">{s.items.map((i) => i.name).join(', ')}</p>
                  <p className="muted mt-0.5 text-xs">{timeAgo(s.ts)}</p>
                </div>
                <span className="shrink-0 text-sm font-bold text-green-600 dark:text-green-400">+{money(s.amount)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function Row({ label, value, tone }: { label: string; value: string; tone: string }) {
  return <div className="flex justify-between"><span className="muted">{label}</span><span className={`font-bold ${tone}`}>{value}</span></div>;
}

function ChartTip({ active, payload, label }: { active?: boolean; payload?: { value: number; payload: { orders: number } }[]; label?: string }) {
  if (!active || !payload?.length) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-[#221610] px-4 py-3 shadow-xl">
      <p className="mb-1 text-sm font-bold text-primary">{label}</p>
      <p className="text-lg font-bold text-white">{money(payload[0].value)}</p>
      {payload[0].payload.orders > 0 && <p className="mt-1 text-xs text-white/60">{payload[0].payload.orders} orden{payload[0].payload.orders > 1 ? 'es' : ''}</p>}
    </div>
  );
}
