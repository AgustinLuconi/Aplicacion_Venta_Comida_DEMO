import { useMemo, useState } from 'react';
import { Banknote, ChevronUp, Clock, CreditCard, Landmark, Search, ShoppingBag, User } from 'lucide-react';
import { useStore } from '../lib/store';
import { CATEGORY_LABEL, PRODUCT_CATEGORIES, type PaymentMethod } from '../lib/types';
import { money } from '../lib/format';
import { Chips, Confirm, Empty, EmojiTile, PageHeader, Sheet, Stepper, useToast } from '../components/ui';

const PAYMENTS: { key: PaymentMethod; icon: typeof Banknote; label: string; sub: string }[] = [
  { key: 'efectivo', icon: Banknote, label: 'Efectivo', sub: 'Cobro en mano' },
  { key: 'transferencia', icon: Landmark, label: 'Transferencia', sub: 'Banco / CBU' },
  { key: 'mercadopago', icon: CreditCard, label: 'MercadoPago', sub: 'QR o link de pago' },
  { key: 'pendiente', icon: Clock, label: 'Cobrar después', sub: 'Queda como venta pendiente' },
];

export default function NewSale() {
  const toast = useToast();
  const { data, addSale } = useStore();
  const [cat, setCat] = useState('Todos');
  const [q, setQ] = useState('');
  const [cart, setCart] = useState<Record<string, number>>({});
  const [cartOpen, setCartOpen] = useState(false);
  const [checkout, setCheckout] = useState(false);
  const [pay, setPay] = useState<PaymentMethod>('efectivo');
  const [clientId, setClientId] = useState('');
  const [confirmClear, setConfirmClear] = useState(false);

  const products = useMemo(
    () => data.products.filter((p) => (cat === 'Todos' || p.category === cat) && `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase())),
    [data.products, cat, q],
  );
  const lines = Object.entries(cart)
    .map(([id, qty]) => ({ product: data.products.find((p) => p.id === id)!, qty }))
    .filter((l) => l.product);
  const count = lines.reduce((s, l) => s + l.qty, 0);
  const total = lines.reduce((s, l) => s + l.product.price * l.qty, 0);

  const set = (id: string, qty: number) =>
    setCart((c) => {
      const n = { ...c };
      if (qty <= 0) delete n[id]; else n[id] = qty;
      return n;
    });

  /** Productos del carrito cuyo stock no alcanza para la receta (solo aviso, igual se puede vender). */
  const lowStock = useMemo(() => {
    const need = new Map<string, number>();
    lines.forEach(({ product: p, qty }) => {
      const y = Math.max(1, p.recipeYield);
      [...p.recipe, ...p.packagingItems].forEach((l) => need.set(l.ingredientId, (need.get(l.ingredientId) ?? 0) + (l.quantity / y) * qty));
    });
    return [...need.entries()]
      .map(([id, req]) => ({ ing: data.ingredients.find((i) => i.id === id), req }))
      .filter((x) => x.ing && x.ing.stock < x.req)
      .map((x) => x.ing!.name);
  }, [lines, data.ingredients]);

  const finish = () => {
    if (count === 0) return;
    addSale({
      paymentMethod: pay,
      client: data.clients.find((c) => c.id === clientId),
      items: lines.map((l) => ({ productId: l.product.id, name: l.product.name, price: l.product.price, quantity: l.qty })),
    });
    toast(pay === 'pendiente' ? 'Venta registrada como pendiente de cobro' : '¡Venta registrada con éxito!');
    setCart({}); setCheckout(false); setCartOpen(false); setPay('efectivo'); setClientId('');
  };

  return (
    <div className="flex min-h-full flex-col pb-32">
      <PageHeader title="Nueva venta" back icon={<ShoppingBag size={22} />} />

      <div className="space-y-3 px-4">
        <div className="relative">
          <Search size={18} className="muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-10" placeholder="Buscar producto…" aria-label="Buscar producto" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Chips label="Categorías" value={cat} onChange={setCat}
          options={[{ key: 'Todos', label: 'Todos' }, ...PRODUCT_CATEGORIES.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c] }))]} />
      </div>

      <div className="mt-4 space-y-3 px-4">
        {products.length === 0 && <Empty icon={<Search size={44} />} text="No hay productos que coincidan" />}
        {products.map((p) => {
          const qty = cart[p.id] ?? 0;
          return (
            <div key={p.id} className={`card flex items-center gap-3 p-3 transition ${qty ? 'border-primary/60 bg-primary/5' : ''}`}>
              <EmojiTile emoji={p.emoji} size={64} />
              <div className="min-w-0 flex-1">
                <p className="truncate font-bold">{p.name}</p>
                <p className="muted line-clamp-1 text-xs">{p.description}</p>
                <p className="mt-1 font-bold text-primary">{money(p.price)}</p>
              </div>
              {qty === 0 ? (
                <button aria-label={`Agregar ${p.name}`} onClick={() => set(p.id, 1)} className="flex h-10 w-10 items-center justify-center rounded-full bg-primary text-xl text-white shadow-md shadow-primary/30 active:scale-90">+</button>
              ) : (
                <Stepper value={qty} onChange={(n) => set(p.id, n)} />
              )}
            </div>
          );
        })}
      </div>

      {count > 0 && (
        <div className="animate-fade-up fixed inset-x-0 bottom-0 z-30 border-t border-line bg-surface/95 p-4 backdrop-blur-xl dark:border-line-dark dark:bg-surface-dark/95">
          <div className="flex items-center gap-3">
            <button onClick={() => setCartOpen(true)} className="flex flex-1 items-center gap-3 text-left" aria-label="Ver carrito">
              <span className="relative flex h-11 w-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <ShoppingBag size={22} />
                <span className="absolute -right-1.5 -top-1.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1 text-[11px] font-bold text-white">{count}</span>
              </span>
              <span>
                <span className="muted flex items-center gap-1 text-xs font-semibold">Ver carrito <ChevronUp size={12} /></span>
                <span className="text-lg font-bold">{money(total)}</span>
              </span>
            </button>
            <button className="btn-primary px-6" onClick={() => setCheckout(true)}>Cobrar</button>
          </div>
        </div>
      )}

      {/* Vista previa del carrito */}
      <Sheet open={cartOpen} onClose={() => setCartOpen(false)} title="Tu carrito"
        footer={<div className="flex gap-3"><button className="btn-ghost" onClick={() => setConfirmClear(true)}>Vaciar</button><button className="btn-primary flex-1" onClick={() => { setCartOpen(false); setCheckout(true); }}>Cobrar {money(total)}</button></div>}>
        {lines.map((l) => (
          <div key={l.product.id} className="flex items-center gap-3">
            <EmojiTile emoji={l.product.emoji} size={44} />
            <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{l.product.name}</p><p className="muted text-xs">{money(l.product.price)} c/u</p></div>
            <Stepper value={l.qty} onChange={(n) => set(l.product.id, n)} />
            <p className="w-20 text-right text-sm font-bold">{money(l.product.price * l.qty)}</p>
          </div>
        ))}
        {lines.length === 0 && <Empty icon={<ShoppingBag size={44} />} text="El carrito está vacío" />}
      </Sheet>

      {/* Cobro */}
      <Sheet open={checkout} onClose={() => setCheckout(false)} title="Cobrar venta"
        footer={<button className="btn-primary w-full py-4 text-base" onClick={finish}>{pay === 'pendiente' ? 'Registrar como pendiente' : `Confirmar ${money(total)}`}</button>}>
        <div className="card flex items-center justify-between p-4">
          <span className="muted text-sm font-semibold">{count} ítem{count !== 1 ? 's' : ''}</span>
          <span className="text-2xl font-bold">{money(total)}</span>
        </div>

        <div>
          <span className="label flex items-center gap-1.5"><User size={13} /> Cliente (opcional)</span>
          <select className="input" aria-label="Cliente" value={clientId} onChange={(e) => setClientId(e.target.value)}>
            <option value="">Consumidor final</option>
            {[...data.clients].sort((a, b) => a.name.localeCompare(b.name)).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        <div>
          <span className="label">Método de pago</span>
          <div className="space-y-2" role="radiogroup" aria-label="Método de pago">
            {PAYMENTS.map((m) => (
              <button key={m.key} role="radio" aria-checked={pay === m.key} onClick={() => setPay(m.key)}
                className={`flex w-full items-center gap-3 rounded-2xl border-2 p-3 text-left transition active:scale-[.98] ${pay === m.key ? 'border-primary bg-primary/10' : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'}`}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-xl ${pay === m.key ? 'bg-primary text-white' : 'bg-black/5 text-sub dark:bg-white/10'}`}><m.icon size={20} /></span>
                <span className="flex-1"><span className="block text-sm font-bold">{m.label}</span><span className="muted text-xs">{m.sub}</span></span>
                <span className={`flex h-5 w-5 items-center justify-center rounded-full border-2 ${pay === m.key ? 'border-primary' : 'border-line dark:border-line-dark'}`}>
                  {pay === m.key && <span className="h-2.5 w-2.5 rounded-full bg-primary" />}
                </span>
              </button>
            ))}
          </div>
        </div>

        {lowStock.length > 0 && (
          <p className="rounded-xl bg-amber-50 px-3 py-2.5 text-xs font-medium text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
            ⚠ Stock insuficiente para: {lowStock.join(', ')}. La venta se registra igual y el stock queda en 0.
          </p>
        )}
        <p className="muted text-xs">Al confirmar se descuentan del stock los insumos de cada receta.</p>
      </Sheet>

      <Confirm open={confirmClear} title="¿Vaciar el carrito?" text="Se quitarán todos los productos agregados." confirmLabel="Vaciar" danger
        onCancel={() => setConfirmClear(false)} onConfirm={() => { setCart({}); setConfirmClear(false); setCartOpen(false); }} />
    </div>
  );
}
