import { useMemo, useState } from 'react';
import { Mail, Phone, Plus, Search, Trash2, Users } from 'lucide-react';
import { useStore } from '../lib/store';
import { fmtDate, fromIso, money } from '../lib/format';
import { Confirm, Empty, Fab, Field, FormError, PageHeader, Sheet, useToast } from '../components/ui';

const blank = { name: '', phone: '', email: '', notes: '' };

export default function Clients() {
  const toast = useToast();
  const { data, saveClient, deleteClient } = useStore();
  const [q, setQ] = useState('');
  const [sel, setSel] = useState<string | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);

  const list = useMemo(() => data.clients.filter((c) => `${c.name} ${c.phone} ${c.email}`.toLowerCase().includes(q.toLowerCase())).sort((a, b) => a.name.localeCompare(b.name)), [data.clients, q]);
  const client = data.clients.find((c) => c.id === sel);
  const history = useMemo(() => {
    if (!client) return { sales: [], orders: [], spent: 0 };
    const sales = data.sales.filter((s) => s.clientId === client.id).sort((a, b) => b.ts - a.ts);
    const orders = data.orders.filter((o) => o.clientName === client.name).sort((a, b) => b.deliveryDate.localeCompare(a.deliveryDate));
    return { sales, orders, spent: sales.filter((s) => s.status === 'completed').reduce((s, x) => s + x.amount, 0) };
  }, [client, data.sales, data.orders]);

  const save = () => {
    if (!form) return;
    if (!form.name.trim()) return setErr('El nombre es obligatorio.');
    if (form.email && !/^\S+@\S+\.\S+$/.test(form.email)) return setErr('El email no parece válido.');
    saveClient({ ...form, id: editing ?? undefined, name: form.name.trim() });
    toast(editing ? 'Cliente actualizado' : 'Cliente guardado'); setForm(null);
  };

  return (
    <div className="pb-28">
      <PageHeader title="Clientes" back icon={<Users size={22} />} sub={`${data.clients.length} en el directorio`} />
      <div className="space-y-3 px-4">
        <div className="relative"><Search size={18} className="muted absolute left-3.5 top-1/2 -translate-y-1/2" /><input className="input pl-10" placeholder="Buscar cliente…" aria-label="Buscar cliente" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {list.length === 0 && <Empty icon={<Users size={44} />} text="No se encontraron clientes" />}
        {list.map((c) => (
          <div key={c.id} className="card overflow-hidden">
            <button onClick={() => setSel(sel === c.id ? null : c.id)} aria-expanded={sel === c.id} className="flex w-full items-center gap-3 p-3 text-left">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-lg font-bold text-primary">{c.name[0]}</span>
              <div className="min-w-0 flex-1"><p className="truncate font-bold">{c.name}</p><p className="muted truncate text-xs">{c.phone || c.email || 'Sin contacto'}</p></div>
            </button>
            {sel === c.id && (
              <div className="animate-fade-in space-y-3 border-t border-line p-3 dark:border-line-dark">
                <div className="muted space-y-1 text-sm">
                  {c.phone && <p className="flex items-center gap-2"><Phone size={14} /> {c.phone}</p>}
                  {c.email && <p className="flex items-center gap-2"><Mail size={14} /> {c.email}</p>}
                  {c.notes && <p className="italic">“{c.notes}”</p>}
                </div>
                <div className="grid grid-cols-3 gap-2 text-center">
                  <div className="rounded-xl bg-bg p-2 dark:bg-bg-dark"><p className="text-lg font-bold">{history.sales.length}</p><p className="muted text-[10px] font-semibold uppercase">Ventas</p></div>
                  <div className="rounded-xl bg-bg p-2 dark:bg-bg-dark"><p className="text-lg font-bold">{history.orders.length}</p><p className="muted text-[10px] font-semibold uppercase">Pedidos</p></div>
                  <div className="rounded-xl bg-bg p-2 dark:bg-bg-dark"><p className="text-sm font-bold leading-7">{money(history.spent)}</p><p className="muted text-[10px] font-semibold uppercase">Gastado</p></div>
                </div>
                {history.sales.slice(0, 3).map((s) => <p key={s.id} className="flex justify-between text-xs"><span className="muted truncate pr-2">{fmtDate(s.ts)} · {s.items.map((i) => `${i.quantity}× ${i.name}`).join(', ')}</span><b>{money(s.amount)}</b></p>)}
                {history.orders.slice(0, 2).map((o) => <p key={o.id} className="flex justify-between text-xs"><span className="muted">Pedido {fmtDate(fromIso(o.deliveryDate))} · {o.status === 'delivered' ? 'entregado' : o.status === 'ready' ? 'listo' : 'pendiente'}</span><b>{money(o.totalAmount)}</b></p>)}
                <div className="flex gap-2">
                  <button className="btn-ghost flex-1 py-2.5" onClick={() => { setErr(null); setForm({ name: c.name, phone: c.phone, email: c.email, notes: c.notes }); setEditing(c.id); }}>Editar</button>
                  <button aria-label={`Eliminar ${c.name}`} className="btn-ghost px-3 py-2.5 text-red-500" onClick={() => setDel(c.id)}><Trash2 size={17} /></button>
                </div>
              </div>
            )}
          </div>
        ))}
      </div>
      <Fab label="Nuevo cliente" onClick={() => { setErr(null); setEditing(null); setForm({ ...blank }); }}><Plus size={28} /></Fab>

      <Sheet open={!!form} onClose={() => setForm(null)} title={editing ? 'Editar cliente' : 'Nuevo cliente'}
        footer={<button className="btn-primary w-full" onClick={save}>Guardar</button>}>
        {form && (
          <>
            <FormError text={err} />
            <Field label="Nombre completo"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></Field>
            <Field label="Teléfono"><input className="input" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} /></Field>
            <Field label="Email"><input className="input" inputMode="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></Field>
            <Field label="Notas"><textarea className="input min-h-20" value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} /></Field>
          </>
        )}
      </Sheet>
      <Confirm open={!!del} title="¿Eliminar cliente?" text="Sus ventas y pedidos anteriores se conservan." confirmLabel="Eliminar" danger
        onCancel={() => setDel(null)} onConfirm={() => { deleteClient(del!); setDel(null); setSel(null); toast('Cliente eliminado'); }} />
    </div>
  );
}
