import { useMemo, useState } from 'react';
import { CreditCard, Plus, Trash2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { EXPENSE_CATEGORIES, type ExpenseCategory } from '../lib/types';
import { fmtDate, fromIso, iso, money } from '../lib/format';
import { Chips, Confirm, Empty, Fab, Field, FormError, PageHeader, Sheet, toNum, useToast } from '../components/ui';

type Period = 'thisMonth' | 'lastMonth' | 'all';
const DOT: Record<ExpenseCategory, string> = {
  Ingredientes: 'bg-orange-500', Packaging: 'bg-amber-500', Servicios: 'bg-blue-500', Personal: 'bg-violet-500', Alquiler: 'bg-rose-500', Otro: 'bg-slate-400',
};

export default function Expenses() {
  const toast = useToast();
  const { data, addExpense, deleteExpense } = useStore();
  const [period, setPeriod] = useState<Period>('thisMonth');
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ amount: '', category: 'Ingredientes' as ExpenseCategory, description: '', date: iso(new Date()) });
  const [stock, setStock] = useState<{ id: string; qty: string }[]>([]);
  const [del, setDel] = useState<string | null>(null);

  const list = useMemo(() => {
    const now = new Date();
    return data.expenses.filter((e) => {
      if (period === 'all') return true;
      const d = fromIso(e.date);
      const ref = period === 'thisMonth' ? now : new Date(now.getFullYear(), now.getMonth() - 1, 1);
      return d.getMonth() === ref.getMonth() && d.getFullYear() === ref.getFullYear();
    }).sort((a, b) => b.date.localeCompare(a.date));
  }, [data.expenses, period]);

  const groups = EXPENSE_CATEGORIES.map((cat) => {
    const items = list.filter((e) => e.category === cat);
    return { cat, items, sub: items.reduce((s, e) => s + e.amount, 0) };
  }).filter((g) => g.items.length > 0);
  const total = list.reduce((s, e) => s + e.amount, 0);
  const linksStock = f.category === 'Ingredientes' || f.category === 'Packaging';
  const invOptions = data.ingredients.filter((i) => (f.category === 'Packaging' ? i.category === 'Packaging' : i.category !== 'Packaging'));

  const openForm = () => { setF({ amount: '', category: 'Ingredientes', description: '', date: iso(new Date()) }); setStock([]); setErr(null); setOpen(true); };
  const save = () => {
    const amount = toNum(f.amount);
    if (amount <= 0) return setErr('Ingresá un monto mayor a 0.');
    if (!f.description.trim()) return setErr('Agregá una descripción.');
    const ups = linksStock ? stock.filter((s) => s.id && toNum(s.qty) > 0).map((s) => ({ id: s.id, qty: toNum(s.qty) })) : [];
    addExpense({ amount, category: f.category, description: f.description.trim(), date: f.date }, ups);
    toast(ups.length ? `Gasto registrado y stock actualizado (${ups.length})` : 'Gasto registrado');
    setOpen(false);
  };

  return (
    <div>
      <PageHeader title="Gastos" back icon={<CreditCard size={22} />} sub="Egresos del negocio" />
      <div className="space-y-4 px-4">
        <Chips label="Período" value={period} onChange={setPeriod} options={[{ key: 'thisMonth', label: 'Este mes' }, { key: 'lastMonth', label: 'Mes pasado' }, { key: 'all', label: 'Todo' }]} />
        <div className="rounded-2xl border border-red-200 bg-gradient-to-br from-red-50 to-red-100/40 p-4 dark:border-red-900/40 dark:from-red-900/20 dark:to-transparent">
          <p className="muted text-xs font-semibold">Total de gastos</p><p className="mt-1 text-2xl font-bold text-red-600 dark:text-red-400">{money(total)}</p>
        </div>
        {groups.length === 0 && <Empty icon={<CreditCard size={44} />} text="No hay gastos en este período" />}
        {groups.map((g) => (
          <section key={g.cat} aria-label={g.cat}>
            <div className="mb-2 flex items-center gap-2 px-1"><span className={`h-2.5 w-2.5 rounded-full ${DOT[g.cat]}`} /><h2 className="muted text-sm font-bold uppercase tracking-wider">{g.cat}</h2><span className="ml-auto text-sm font-bold">{money(g.sub)}</span></div>
            <div className="space-y-2">
              {g.items.map((e) => (
                <div key={e.id} className="card flex items-center gap-3 p-3">
                  <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{e.description}</p><p className="muted text-xs">{fmtDate(fromIso(e.date))}</p></div>
                  <span className="text-sm font-bold text-red-500">−{money(e.amount)}</span>
                  <button aria-label={`Eliminar gasto ${e.description}`} onClick={() => setDel(e.id)} className="muted rounded-full p-1.5 hover:text-red-500"><Trash2 size={16} /></button>
                </div>
              ))}
            </div>
          </section>
        ))}
      </div>
      <Fab label="Nuevo gasto" onClick={openForm}><Plus size={28} /></Fab>

      <Sheet open={open} onClose={() => setOpen(false)} title="Nuevo gasto" footer={<button className="btn-primary w-full" onClick={save}>Registrar gasto</button>}>
        <FormError text={err} />
        <div><span className="label">Categoría</span><Chips value={f.category} onChange={(c) => { setF({ ...f, category: c }); setStock([]); }} options={EXPENSE_CATEGORIES.map((c) => ({ key: c, label: c }))} /></div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Monto (ARS)"><input className="input" inputMode="decimal" value={f.amount} onChange={(e) => setF({ ...f, amount: e.target.value })} placeholder="0" /></Field>
          <Field label="Fecha"><input type="date" className="input" value={f.date} max={iso(new Date())} onChange={(e) => setF({ ...f, date: e.target.value || iso(new Date()) })} /></Field>
        </div>
        <Field label="Descripción"><input className="input" value={f.description} onChange={(e) => setF({ ...f, description: e.target.value })} placeholder="Ej: Compra de carne" /></Field>
        {linksStock && (
          <div className="space-y-2 rounded-2xl border border-primary/30 bg-primary/5 p-3">
            <p className="text-sm font-bold">¿Sumar al stock?</p>
            <p className="muted text-xs">Indicá qué insumos compraste y la cantidad: se suman al inventario al guardar.</p>
            {stock.map((s, k) => (
              <div key={k} className="flex gap-2">
                <select className="input flex-1" aria-label="Insumo" value={s.id} onChange={(e) => setStock(stock.map((x, j) => (j === k ? { ...x, id: e.target.value } : x)))}>
                  <option value="">Insumo…</option>{invOptions.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>)}
                </select>
                <input className="input w-20 text-center" inputMode="decimal" aria-label="Cantidad comprada" placeholder="Cant." value={s.qty} onChange={(e) => setStock(stock.map((x, j) => (j === k ? { ...x, qty: e.target.value } : x)))} />
                <button aria-label="Quitar insumo" onClick={() => setStock(stock.filter((_, j) => j !== k))} className="text-red-500"><Trash2 size={16} /></button>
              </div>
            ))}
            <button onClick={() => setStock([...stock, { id: '', qty: '' }])} className="text-sm font-bold text-primary">+ Agregar insumo</button>
          </div>
        )}
      </Sheet>
      <Confirm open={!!del} title="¿Eliminar gasto?" text="Esta acción no se puede deshacer." confirmLabel="Eliminar" danger
        onCancel={() => setDel(null)} onConfirm={() => { deleteExpense(del!); setDel(null); toast('Gasto eliminado'); }} />
    </div>
  );
}
