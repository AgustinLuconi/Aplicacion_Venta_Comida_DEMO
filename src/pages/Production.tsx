import { useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';
import { consumption, useStore } from '../lib/store';
import { money, num } from '../lib/format';
import { Confirm, Empty, EmojiTile, PageHeader, Stepper, useToast } from '../components/ui';

/** Elaborar un lote: descuenta insumos y, si se vende parte, registra la venta. */
export default function Production() {
  const toast = useToast();
  const { data, produce } = useStore();
  const withRecipe = useMemo(() => data.products.filter((p) => p.recipe.length > 0).sort((a, b) => a.name.localeCompare(b.name)), [data.products]);
  const [pid, setPid] = useState('');
  const [qty, setQty] = useState(1);
  const [sold, setSold] = useState(0);
  const [ask, setAsk] = useState(false);

  const product = withRecipe.find((p) => p.id === pid) ?? withRecipe[0];
  const soldSafe = Math.min(sold, qty);

  const rows = useMemo(() => {
    if (!product) return [];
    return consumption(product, qty).flatMap((c) => {
      const ing = data.ingredients.find((i) => i.id === c.ingredientId);
      return ing ? [{ ing, required: c.amount, ok: ing.stock >= c.amount }] : [];
    });
  }, [product, qty, data.ingredients]);
  const blocked = rows.some((r) => !r.ok);
  const logs = data.productionLogs.slice(0, 5);

  if (!product) return <div><PageHeader title="Producción" back icon={<FlaskConical size={22} />} /><Empty icon={<FlaskConical size={44} />} text="Ningún producto tiene receta cargada" /></div>;

  return (
    <div className="pb-8">
      <PageHeader title="Producción" back icon={<FlaskConical size={22} />} sub="Elaborá un lote y descontá insumos" />
      <div className="space-y-5 px-4">
        <div>
          <span className="label">Producto</span>
          <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
            {withRecipe.map((p) => (
              <button key={p.id} aria-pressed={p.id === product.id} onClick={() => { setPid(p.id); setSold(0); }}
                className={`flex w-24 shrink-0 flex-col items-center gap-1 rounded-2xl border-2 p-2 text-center transition ${p.id === product.id ? 'border-primary bg-primary/10' : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'}`}>
                <EmojiTile emoji={p.emoji} size={44} /><span className="line-clamp-2 text-[11px] font-bold leading-tight">{p.name}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card divide-y divide-line p-0 dark:divide-line-dark">
          <div className="flex items-center justify-between p-4"><div><p className="text-sm font-bold">Unidades a producir</p><p className="muted text-xs">Rinde {product.recipeYield} por tanda de receta</p></div><Stepper value={qty} min={1} onChange={(n) => { setQty(n); setSold((s) => Math.min(s, n)); }} /></div>
          <div className="flex items-center justify-between p-4"><div><p className="text-sm font-bold">¿Cuántas se venden ya?</p><p className="muted text-xs">Se registra una venta en efectivo de {money(soldSafe * product.price)}</p></div><Stepper value={soldSafe} onChange={(n) => setSold(Math.min(n, qty))} /></div>
        </div>

        <section aria-label="Insumos necesarios">
          <h2 className="mb-2 px-1 font-bold">Insumos necesarios</h2>
          <div className="space-y-2">
            {rows.map((r) => (
              <div key={r.ing.id} className={`card flex items-center gap-3 p-3 ${r.ok ? '' : 'border-red-400/60 bg-red-50 dark:bg-red-900/10'}`}>
                {r.ok ? <CheckCircle2 size={20} className="shrink-0 text-green-500" /> : <AlertTriangle size={20} className="shrink-0 text-red-500" />}
                <div className="min-w-0 flex-1"><p className="truncate text-sm font-bold">{r.ing.name}</p><p className="muted text-xs">Disponible: {num(r.ing.stock)} {r.ing.unit}</p></div>
                <p className={`text-sm font-bold ${r.ok ? '' : 'text-red-500'}`}>{num(r.required)} {r.ing.unit}</p>
              </div>
            ))}
          </div>
          {blocked && <p role="alert" className="mt-3 rounded-xl bg-red-50 px-3 py-2.5 text-sm font-medium text-red-600 dark:bg-red-900/20 dark:text-red-400">No hay stock suficiente de algunos insumos. Reponé el stock o reducí la cantidad.</p>}
        </section>

        <button className="btn-primary w-full py-4 text-base" disabled={blocked} onClick={() => setAsk(true)}>Confirmar producción</button>

        {logs.length > 0 && (
          <section aria-label="Últimas producciones">
            <h2 className="mb-2 px-1 font-bold">Últimas producciones</h2>
            <div className="space-y-2">
              {logs.map((l) => (
                <div key={l.id} className="card flex items-center justify-between p-3 text-sm"><span className="font-bold">{l.productName}</span><span className="muted">{l.quantityProduced} prod. · {l.quantitySold} vend. · sobran {l.quantityProduced - l.quantitySold}</span></div>
              ))}
            </div>
          </section>
        )}
      </div>

      <Confirm open={ask} title="¿Confirmar producción?" text={`Se producirán ${qty} × ${product.name} y se descontarán los insumos del stock.${soldSafe ? ` Se registrará una venta de ${soldSafe} unidad(es).` : ''}`}
        onCancel={() => setAsk(false)}
        onConfirm={() => { produce(product.id, qty, soldSafe); setAsk(false); toast(`Producción registrada · sobran ${qty - soldSafe}`); setQty(1); setSold(0); }} />
    </div>
  );
}
