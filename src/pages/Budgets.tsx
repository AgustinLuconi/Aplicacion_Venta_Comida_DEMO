import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, Check, FileText, Plus, Trash2, X } from 'lucide-react';
import { useStore } from '../lib/store';
import type { Budget, BudgetStatus } from '../lib/types';
import { fmtDate, fromIso, money } from '../lib/format';
import { Confirm, Empty, Fab, Field, FormError, PageHeader, Sheet, toNum, useToast } from '../components/ui';

const STATUS: Record<BudgetStatus, { label: string; cls: string }> = {
  draft: { label: 'Borrador', cls: 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300' },
  accepted: { label: 'Aceptado', cls: 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' },
  rejected: { label: 'Rechazado', cls: 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400' },
};

export default function Budgets() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, addBudget, setBudgetStatus, deleteBudget, convertBudget } = useStore();
  const [open, setOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [f, setF] = useState({ event: '', client: '', phone: '', date: '', discount: '0', notes: '' });
  const [items, setItems] = useState<Budget['items']>([]);
  const [pick, setPick] = useState({ productId: '', qty: '10', price: '' });
  const [del, setDel] = useState<string | null>(null);
  const [conv, setConv] = useState<string | null>(null);

  const subtotal = useMemo(() => items.reduce((s, i) => s + i.unitPrice * i.quantity, 0), [items]);
  const discount = Math.max(0, toNum(f.discount));

  const openForm = () => { setF({ event: '', client: '', phone: '', date: '', discount: '0', notes: '' }); setItems([]); setPick({ productId: '', qty: '10', price: '' }); setErr(null); setOpen(true); };
  const addItem = () => {
    const p = data.products.find((x) => x.id === pick.productId);
    if (!p) return setErr('Elegí un producto para agregar.');
    const qty = Math.max(1, Math.floor(toNum(pick.qty)) || 1);
    const unitPrice = toNum(pick.price) > 0 ? toNum(pick.price) : p.price;
    setErr(null);
    setItems((c) => [...c, { productId: p.id, productName: p.name, quantity: qty, unitPrice }]);
    setPick({ productId: '', qty: '10', price: '' });
  };
  const save = () => {
    if (!f.event.trim() || !f.client.trim() || !f.date || items.length === 0) return setErr('Completá evento, cliente, fecha y al menos un producto.');
    if (discount > subtotal) return setErr('El descuento no puede superar el subtotal.');
    addBudget({ eventName: f.event.trim(), clientName: f.client.trim(), clientPhone: f.phone.trim(), eventDate: f.date, items, subtotal, discount, total: subtotal - discount, notes: f.notes.trim() });
    toast('Presupuesto creado'); setOpen(false);
  };

  return (
    <div>
      <PageHeader title="Presupuestos" back icon={<FileText size={22} />} sub="Eventos y catering" />
      <div className="space-y-3 px-4">
        {data.budgets.length === 0 && <Empty icon={<FileText size={48} />} text="Todavía no hay presupuestos" />}
        {data.budgets.map((b) => (
          <div key={b.id} className="card space-y-3 p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0"><p className="truncate font-bold">{b.eventName}</p><p className="muted truncate text-xs">{b.clientName} · {fmtDate(fromIso(b.eventDate))}</p></div>
              <span className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-bold ${STATUS[b.status].cls}`}>{STATUS[b.status].label}</span>
            </div>
            <ul className="muted space-y-0.5 text-xs">
              {b.items.map((i, k) => <li key={k} className="flex justify-between"><span>{i.quantity}× {i.productName}</span><span>{money(i.quantity * i.unitPrice)}</span></li>)}
            </ul>
            <div className="space-y-1 rounded-xl bg-bg p-3 text-sm dark:bg-bg-dark">
              <div className="flex justify-between"><span className="muted">Subtotal</span><span>{money(b.subtotal)}</span></div>
              {b.discount > 0 && <div className="flex justify-between"><span className="muted">Descuento</span><span className="text-red-500">−{money(b.discount)}</span></div>}
              <div className="flex justify-between border-t border-line pt-1.5 font-bold dark:border-line-dark"><span>Total</span><span className="text-primary">{money(b.total)}</span></div>
            </div>
            {b.notes && <p className="muted text-xs italic">“{b.notes}”</p>}
            {b.convertedOrderId ? (
              <button onClick={() => nav('/orders')} className="btn-ghost w-full py-2.5 text-green-600 dark:text-green-400"><Check size={16} /> Convertido en pedido — ver pedidos</button>
            ) : b.status === 'draft' ? (
              <div className="flex gap-2">
                <button onClick={() => setConv(b.id)} className="btn-primary flex-1 py-2.5"><ArrowRightLeft size={15} /> Aceptar y crear pedido</button>
                <button aria-label="Rechazar presupuesto" onClick={() => { setBudgetStatus(b.id, 'rejected'); toast('Presupuesto rechazado'); }} className="btn-ghost px-3 py-2.5 text-red-500"><X size={18} /></button>
              </div>
            ) : null}
            <button onClick={() => setDel(b.id)} className="muted flex items-center gap-1.5 text-xs font-medium"><Trash2 size={13} /> Eliminar presupuesto</button>
          </div>
        ))}
      </div>
      <div className="h-28" />
      <Fab label="Nuevo presupuesto" onClick={openForm}><Plus size={28} /></Fab>

      <Sheet open={open} onClose={() => setOpen(false)} title="Nuevo presupuesto"
        footer={<div className="flex items-center justify-between gap-4"><div><p className="muted text-xs font-semibold">Total</p><p className="text-lg font-bold">{money(Math.max(0, subtotal - discount))}</p></div><button className="btn-primary flex-1" onClick={save}>Guardar</button></div>}>
        <FormError text={err} />
        <Field label="Evento"><input className="input" value={f.event} onChange={(e) => setF({ ...f, event: e.target.value })} placeholder="Ej: Cumpleaños de 15" /></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Cliente"><input className="input" value={f.client} onChange={(e) => setF({ ...f, client: e.target.value })} /></Field>
          <Field label="Teléfono"><input className="input" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></Field>
        </div>
        <Field label="Fecha del evento"><input type="date" className="input" value={f.date} onChange={(e) => setF({ ...f, date: e.target.value })} /></Field>
        <div className="space-y-2">
          <span className="label">Productos</span>
          {items.map((i, k) => (
            <div key={k} className="card flex items-center gap-2 px-3 py-2 text-sm">
              <span className="flex-1 truncate font-medium">{i.quantity}× {i.productName}</span><span className="font-bold">{money(i.quantity * i.unitPrice)}</span>
              <button aria-label={`Quitar ${i.productName}`} onClick={() => setItems(items.filter((_, j) => j !== k))} className="text-red-500"><Trash2 size={16} /></button>
            </div>
          ))}
          <select className="input" aria-label="Producto" value={pick.productId} onChange={(e) => { const p = data.products.find((x) => x.id === e.target.value); setPick({ ...pick, productId: e.target.value, price: p ? String(p.price) : '' }); }}>
            <option value="">Elegir producto…</option>
            {data.products.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
          </select>
          <div className="flex gap-2">
            <input className="input" inputMode="numeric" aria-label="Cantidad" placeholder="Cantidad" value={pick.qty} onChange={(e) => setPick({ ...pick, qty: e.target.value })} />
            <input className="input" inputMode="decimal" aria-label="Precio unitario" placeholder="Precio unit." value={pick.price} onChange={(e) => setPick({ ...pick, price: e.target.value })} />
            <button aria-label="Agregar producto" onClick={addItem} className="rounded-xl bg-primary px-3 text-white"><Plus size={20} /></button>
          </div>
        </div>
        <Field label="Descuento (ARS)"><input className="input" inputMode="decimal" value={f.discount} onChange={(e) => setF({ ...f, discount: e.target.value })} /></Field>
        <Field label="Notas"><textarea className="input min-h-16" value={f.notes} onChange={(e) => setF({ ...f, notes: e.target.value })} /></Field>
      </Sheet>

      <Confirm open={!!conv} title="¿Crear pedido?" text="El presupuesto se marca como aceptado y se crea un pedido pendiente con los mismos productos."
        confirmLabel="Crear pedido" onCancel={() => setConv(null)}
        onConfirm={() => { convertBudget(conv!); setConv(null); toast('Pedido creado desde el presupuesto'); nav('/orders'); }} />
      <Confirm open={!!del} title="¿Eliminar presupuesto?" text="Esta acción no se puede deshacer." confirmLabel="Eliminar" danger
        onCancel={() => setDel(null)} onConfirm={() => { deleteBudget(del!); setDel(null); toast('Presupuesto eliminado'); }} />
    </div>
  );
}
