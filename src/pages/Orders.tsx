import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calendar, ClipboardList, Plus, ShoppingCart, Trash2 } from 'lucide-react';
import { useStore } from '../lib/store';
import type { Order, OrderStatus, SaleItem } from '../lib/types';
import { fmtDay, fromIso, iso, money } from '../lib/format';
import { Confirm, Empty, Fab, Field, FormError, PageHeader, Sheet, toNum, useToast } from '../components/ui';

const STATUS: Record<OrderStatus, { label: string; cls: string }> = {
  pending: { label: 'Pendiente', cls: 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' },
  ready: { label: 'Listo', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
  delivered: { label: 'Entregado', cls: 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400' },
};

export default function Orders() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, addOrder, setOrderStatus } = useStore();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ client: '', phone: '', date: '', deposit: '', notes: '' });
  const [items, setItems] = useState<SaleItem[]>([]);
  const [pick, setPick] = useState({ productId: '', qty: '1' });
  const [confirm, setConfirm] = useState<{ id: string; to: OrderStatus } | null>(null);

  const today = iso(new Date());
  const groups = useMemo(() => {
    const act = data.orders.filter((o) => o.status !== 'delivered').sort((a, b) => a.deliveryDate.localeCompare(b.deliveryDate));
    return {
      overdue: act.filter((o) => o.deliveryDate < today),
      today: act.filter((o) => o.deliveryDate === today),
      upcoming: [...act.filter((o) => o.deliveryDate > today), ...data.orders.filter((o) => o.status === 'delivered')],
    };
  }, [data.orders, today]);
  const total = groups.overdue.length + groups.today.length + groups.upcoming.length;
  const formTotal = items.reduce((s, i) => s + i.price * i.quantity, 0);

  const openForm = () => {
    setF({ client: '', phone: '', date: '', deposit: '', notes: '' }); setItems([]); setPick({ productId: '', qty: '1' }); setErr(null); setOpen(true);
  };
  const addItem = () => {
    const p = data.products.find((x) => x.id === pick.productId);
    if (!p) return setErr('Elegí un producto para agregar.');
    const qty = Math.max(1, Math.floor(toNum(pick.qty)) || 1);
    setErr(null);
    setItems((cur) => {
      const ex = cur.find((i) => i.productId === p.id);
      return ex ? cur.map((i) => (i === ex ? { ...i, quantity: i.quantity + qty } : i)) : [...cur, { productId: p.id, name: p.name, price: p.price, quantity: qty }];
    });
    setPick({ productId: '', qty: '1' });
  };
  const save = () => {
    if (!f.client.trim() || !f.date || items.length === 0) return setErr('Completá el cliente, la fecha de entrega y al menos un producto.');
    const deposit = toNum(f.deposit);
    if (deposit < 0 || deposit > formTotal) return setErr('La seña no puede ser negativa ni mayor al total.');
    addOrder({ clientName: f.client.trim(), clientPhone: f.phone.trim(), deliveryDate: f.date, items, totalAmount: formTotal, deposit, notes: f.notes.trim() });
    toast('Pedido creado'); setOpen(false);
  };

  const card = (o: Order) => {
    const balance = o.totalAmount - o.deposit;
    return (
      <div key={o.id} className="card space-y-3 p-4 shadow-sm">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0"><p className="truncate font-bold">{o.clientName}</p>{o.clientPhone && <p className="muted text-xs">{o.clientPhone}</p>}</div>
          <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS[o.status].cls}`}>{STATUS[o.status].label}</span>
        </div>
        <p className="muted flex items-center gap-1.5 text-sm font-medium"><Calendar size={15} /> {fmtDay(fromIso(o.deliveryDate))}</p>
        <ul className="muted space-y-0.5 text-xs">
          {o.items.slice(0, 3).map((i, k) => <li key={k} className="flex justify-between"><span>{i.quantity}× {i.name}</span><span>{money(i.price * i.quantity)}</span></li>)}
          {o.items.length > 3 && <li className="text-primary">+{o.items.length - 3} más…</li>}
        </ul>
        <div className="space-y-1.5 rounded-xl bg-bg p-3 text-sm dark:bg-bg-dark">
          <div className="flex justify-between"><span className="muted">Total</span><span className="font-bold">{money(o.totalAmount)}</span></div>
          <div className="flex justify-between"><span className="muted">Seña</span><span className="font-medium text-green-600 dark:text-green-400">{money(o.deposit)}</span></div>
          <div className="flex justify-between border-t border-line pt-1.5 dark:border-line-dark"><span className="font-bold">Saldo</span><span className="font-bold text-primary">{money(balance)}</span></div>
        </div>
        {o.notes && <p className="muted text-xs italic">“{o.notes}”</p>}
        {o.status === 'pending' && <button onClick={() => setConfirm({ id: o.id, to: 'ready' })} className="w-full rounded-xl bg-amber-500 py-2.5 text-sm font-bold text-white active:scale-95">Marcar como listo</button>}
        {o.status === 'ready' && <button onClick={() => setConfirm({ id: o.id, to: 'delivered' })} className="btn-primary w-full">Marcar como entregado</button>}
      </div>
    );
  };

  const group = (label: string, dot: string, list: Order[]) =>
    list.length > 0 && (
      <section className="mb-6" aria-label={label}>
        <div className="mb-3 flex items-center gap-2 px-4">
          <span className={`h-2.5 w-2.5 rounded-full ${dot}`} />
          <h2 className="muted text-sm font-bold uppercase tracking-wider">{label}</h2>
          <span className="rounded-full bg-line px-2 py-0.5 text-xs font-bold dark:bg-line-dark muted">{list.length}</span>
        </div>
        <div className="space-y-3 px-4">{list.map(card)}</div>
      </section>
    );

  return (
    <div>
      <PageHeader title="Pedidos" icon={<ClipboardList size={22} />}
        right={<button onClick={() => nav('/ingredient-report')} className="flex items-center gap-1.5 rounded-xl bg-primary/10 px-3 py-2 text-xs font-bold text-primary"><ShoppingCart size={14} /> Compras</button>} />
      {total === 0 ? <Empty icon={<ClipboardList size={48} />} text="No hay pedidos" /> : (
        <>{group('Atrasados', 'bg-red-500', groups.overdue)}{group('Hoy', 'bg-amber-400', groups.today)}{group('Próximos y entregados', 'bg-slate-400', groups.upcoming)}</>
      )}
      <Fab label="Nuevo pedido" onClick={openForm}><Plus size={28} /></Fab>

      <Sheet open={open} onClose={() => setOpen(false)} title="Nuevo pedido"
        footer={<div className="flex items-center justify-between gap-4"><div><p className="muted text-xs font-semibold">Total</p><p className="text-lg font-bold">{money(formTotal)}</p></div><button className="btn-primary flex-1" onClick={save}>Crear pedido</button></div>}>
        <FormError text={err} />
        <Field label="Cliente"><input className="input" list="clients-list" value={f.client} onChange={(e) => {
          const c = data.clients.find((x) => x.name === e.target.value);
          setF({ ...f, client: e.target.value, phone: c?.phone || f.phone });
        }} placeholder="Nombre del cliente" /></Field>
        <datalist id="clients-list">{data.clients.map((c) => <option key={c.id} value={c.name} />)}</datalist>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Teléfono"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
          <Field label="Entrega"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        </div>
        <div className="space-y-2">
          <span className="label">Productos</span>
          {items.map((i, k) => (
            <div key={k} className="card flex items-center gap-2 px-3 py-2 text-sm">
              <span className="flex-1 truncate font-medium">{i.quantity}× {i.name}</span><span className="font-bold">{money(i.price * i.quantity)}</span>
              <button aria-label={`Quitar ${i.name}`} onClick={() => setItems(items.filter((_, j) => j !== k))} className="text-red-500"><Trash2 size={16} /></button>
            </div>
          ))}
          <div className="flex gap-2">
            <select className="input flex-1" aria-label="Producto" value={pick.productId} onChange={(e) => setPick({ ...pick, productId: e.target.value })}>
              <option value="">Elegir producto…</option>
              {data.products.map((p) => <option key={p.id} value={p.id}>{p.name} — {money(p.price)}</option>)}
            </select>
            <input className="input w-16 text-center" inputMode="numeric" aria-label="Cantidad" value={pick.qty} onChange={(e) => setPick({ ...pick, qty: e.target.value })} />
            <button aria-label="Agregar producto" onClick={addItem} className="rounded-xl bg-primary px-3 text-white"><Plus size={20} /></button>
          </div>
        </div>
        <Field label="Seña recibida (ARS)"><input className="input" inputMode="decimal" value={f.deposit} onChange={(e) => setF({ ...f, deposit: e.target.value })} placeholder="0" /></Field>
        <Field label="Notas"><textarea className="input min-h-16" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </Sheet>

      <Confirm open={!!confirm} title={confirm?.to === 'ready' ? '¿Marcar como listo?' : '¿Marcar como entregado?'}
        text={confirm?.to === 'ready' ? 'El pedido quedará listo para retirar o enviar.' : 'El pedido pasará al final de la lista como entregado.'}
        onCancel={() => setConfirm(null)} onConfirm={() => { setOrderStatus(confirm!.id, confirm!.to); setConfirm(null); toast('Pedido actualizado'); }} />
    </div>
  );
}
