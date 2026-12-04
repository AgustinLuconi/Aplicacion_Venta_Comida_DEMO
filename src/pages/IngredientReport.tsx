import { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, ShoppingCart } from 'lucide-react';
import { consumption, useStore } from '../lib/store';
import { addDays, fmtDate, iso, money, num, startOfDay } from '../lib/format';
import { Chips, Empty, PageHeader } from '../components/ui';

type Period = 'this' | 'next' | 'custom';

/** Lunes–domingo de la semana actual (offset 0) o la siguiente (offset 1). */
function week(offset: 0 | 1) {
  const t = startOfDay(new Date());
  const monday = addDays(t, -((t.getDay() + 6) % 7) + offset * 7);
  return { from: iso(monday), to: iso(addDays(monday, 6)) };
}

/** Reporte de compras: qué insumos hacen falta para los pedidos del período y cuánto falta comprar. */
export default function IngredientReport() {
  const { data } = useStore();
  const [period, setPeriod] = useState<Period>('this');
  const [cf, setCf] = useState('');
  const [ct, setCt] = useState('');

  const range = period === 'custom' ? { from: cf, to: ct } : week(period === 'this' ? 0 : 1);
  const incomplete = period === 'custom' && (!cf || !ct);

  const { orders, rows } = useMemo(() => {
    const orders = incomplete ? [] : data.orders.filter((o) => o.status !== 'delivered' && o.deliveryDate >= range.from && o.deliveryDate <= range.to);
    const need = new Map<string, number>();
    orders.forEach((o) => o.items.forEach((it) => {
      const p = data.products.find((x) => x.id === it.productId) ?? data.products.find((x) => x.name === it.name);
      if (p) consumption(p, it.quantity).forEach((c) => need.set(c.ingredientId, (need.get(c.ingredientId) ?? 0) + c.amount));
    }));
    const rows = [...need.entries()].flatMap(([id, required]) => {
      const ing = data.ingredients.find((i) => i.id === id);
      if (!ing) return [];
      const missing = Math.max(0, required - ing.stock);
      return [{ ing, required, missing, cost: missing * ing.cost }];
    }).sort((a, b) => b.cost - a.cost || a.ing.name.localeCompare(b.ing.name));
    return { orders, rows };
  }, [data, range.from, range.to, incomplete]);

  const toBuy = rows.filter((r) => r.missing > 0);
  const totalCost = toBuy.reduce((s, r) => s + r.cost, 0);

  return (
    <div className="pb-10">
      <PageHeader title="Reporte de compras" back icon={<ShoppingCart size={22} />} sub="Según pedidos pendientes" />
      <div className="space-y-4 px-4">
        <Chips label="Período" value={period} onChange={setPeriod} options={[{ key: 'this', label: 'Esta semana' }, { key: 'next', label: 'Próxima semana' }, { key: 'custom', label: 'Rango' }]} />
        {period === 'custom' && (
          <div className="grid animate-fade-in grid-cols-2 gap-3">
            <label><span className="label">Desde</span><input type="date" className="input" value={cf} max={ct || undefined} onChange={(e) => setCf(e.target.value)} /></label>
            <label><span className="label">Hasta</span><input type="date" className="input" value={ct} min={cf || undefined} onChange={(e) => setCt(e.target.value)} /></label>
          </div>
        )}
        {incomplete ? <Empty icon={<ClipboardList size={44} />} text="Elegí las dos fechas para ver el reporte" /> : (
          <>
            <div className="grid grid-cols-2 gap-3">
              <div className="card p-4"><p className="muted text-xs font-semibold">Pedidos incluidos</p><p className="mt-1 text-2xl font-bold">{orders.length}</p></div>
              <div className="rounded-2xl border border-primary/20 bg-gradient-to-br from-primary/10 to-primary/5 p-4"><p className="muted text-xs font-semibold">Compra estimada</p><p className="mt-1 text-2xl font-bold">{money(totalCost)}</p></div>
            </div>
            {orders.length === 0 ? <Empty icon={<ClipboardList size={44} />} text="No hay pedidos pendientes en este período" /> : (
              <>
                <p className="muted px-1 text-xs">{fmtDate(range.from + 'T12:00:00')} → {fmtDate(range.to + 'T12:00:00')}</p>
                <div className="space-y-2">
                  {rows.map((r) => (
                    <div key={r.ing.id} className={`card flex items-center gap-3 p-3 ${r.missing > 0 ? 'border-amber-400/60' : ''}`}>
                      {r.missing > 0 ? <ShoppingCart size={20} className="shrink-0 text-amber-500" /> : <CheckCircle2 size={20} className="shrink-0 text-green-500" />}
                      <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{r.ing.name}</p><p className="muted text-xs">Necesario {num(r.required)} {r.ing.unit} · hay {num(r.ing.stock)}</p></div>
                      <div className="text-right">{r.missing > 0 ? <><p className="text-sm font-bold text-amber-600 dark:text-amber-400">Comprar {num(r.missing)} {r.ing.unit}</p><p className="muted text-xs">≈ {money(r.cost)}</p></> : <p className="text-xs font-bold text-green-600 dark:text-green-400">Stock OK</p>}</div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </>
        )}
      </div>
    </div>
  );
}
