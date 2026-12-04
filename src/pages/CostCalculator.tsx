import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { BookOpen, Calculator, Plus, Trash2 } from 'lucide-react';
import { targetPrice, useStore } from '../lib/store';
import type { Ingredient, RecipeLine } from '../lib/types';
import { money, num } from '../lib/format';
import { Confirm, Empty, EmojiTile, Field, PageHeader, Sheet, toNum, useToast } from '../components/ui';

/** Parsea líneas del recetario tipo "150 g Carne molida" → cantidad + nombre. */
function parseLine(text: string): { qty: number; name: string } {
  const m = text.trim().match(/^([\d.,]+)\s*(?:[a-zA-Z]{1,5})?\s+(.+)$/);
  return m ? { qty: toNum(m[1]), name: m[2] } : { qty: 1, name: text.trim() };
}

function LineEditor({ title, lines, setLines, options }: { title: string; lines: RecipeLine[]; setLines: (l: RecipeLine[]) => void; options: Ingredient[] }) {
  const [id, setId] = useState('');
  const [qty, setQty] = useState('');
  const [err, setErr] = useState('');
  const add = () => {
    if (!id || toNum(qty) <= 0) return setErr('Elegí un insumo y una cantidad mayor a 0.');
    setErr('');
    const ex = lines.find((l) => l.ingredientId === id);
    setLines(ex ? lines.map((l) => (l === ex ? { ...l, quantity: l.quantity + toNum(qty) } : l)) : [...lines, { ingredientId: id, quantity: toNum(qty) }]);
    setId(''); setQty('');
  };
  const ing = (lid: string) => options.find((o) => o.id === lid);
  return (
    <section className="card space-y-3 p-4" aria-label={title}>
      <h2 className="font-bold">{title}</h2>
      {lines.length === 0 && <p className="muted text-sm">Sin ítems todavía.</p>}
      {lines.map((l, k) => {
        const i = ing(l.ingredientId);
        return (
          <div key={k} className="flex items-center gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate font-medium">{i?.name ?? 'Insumo eliminado'}</span>
            <span className="muted">{num(l.quantity, 3)} {i?.unit}</span>
            <span className="w-20 text-right font-bold">{money((i?.cost ?? 0) * l.quantity)}</span>
            <button aria-label={`Quitar ${i?.name ?? 'insumo'}`} onClick={() => setLines(lines.filter((_, j) => j !== k))} className="text-red-500"><Trash2 size={16} /></button>
          </div>
        );
      })}
      <div className="flex gap-2">
        <select className="input flex-1" aria-label={`Insumo de ${title}`} value={id} onChange={(e) => setId(e.target.value)}>
          <option value="">Agregar insumo…</option>{options.map((o) => <option key={o.id} value={o.id}>{o.name} ({o.unit})</option>)}
        </select>
        <input className="input w-20 text-center" inputMode="decimal" aria-label={`Cantidad de ${title}`} placeholder="Cant." value={qty} onChange={(e) => setQty(e.target.value)} />
        <button aria-label={`Agregar a ${title}`} onClick={add} className="rounded-xl bg-primary px-3 text-white"><Plus size={20} /></button>
      </div>
      {err && <p role="alert" className="text-xs font-medium text-red-500">{err}</p>}
    </section>
  );
}

export default function CostCalculator() {
  const nav = useNavigate();
  const toast = useToast();
  const { productId } = useParams();
  const { data, patchProduct } = useStore();
  const products = useMemo(() => [...data.products].sort((a, b) => a.name.localeCompare(b.name)), [data.products]);
  const [pid, setPid] = useState<string | null>(productId ?? null);
  const product = products.find((p) => p.id === pid) ?? products[0];

  const [recipe, setRecipe] = useState<RecipeLine[]>([]);
  const [pack, setPack] = useState<RecipeLine[]>([]);
  const [yieldStr, setYieldStr] = useState('1');
  const [qtyStr, setQtyStr] = useState('1');
  const [other, setOther] = useState('0');
  const [margin, setMargin] = useState(55);
  const [book, setBook] = useState(false);
  const [sync, setSync] = useState(false);

  // Al cambiar de producto se cargan sus parámetros guardados
  useEffect(() => {
    if (!product) return;
    setRecipe(product.recipe); setPack(product.packagingItems); setYieldStr(String(product.recipeYield));
    setOther(String(product.otherExpenses)); setMargin(product.targetMargin); setQtyStr('1');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product?.id]);

  if (!product) return <div><PageHeader title="Calculadora" back icon={<Calculator size={22} />} /><Empty icon={<Calculator size={44} />} text="Primero creá un producto en el Menú" /></div>;

  const price = (id: string) => data.ingredients.find((i) => i.id === id)?.cost ?? 0;
  const ingCost = recipe.reduce((s, l) => s + price(l.ingredientId) * l.quantity, 0);
  const pkgCost = pack.reduce((s, l) => s + price(l.ingredientId) * l.quantity, 0);
  const yieldN = Math.max(1, Math.floor(toNum(yieldStr)) || 1);
  const targetQty = Math.max(1, Math.floor(toNum(qtyStr)) || 1);
  const otherN = Math.max(0, toNum(other));
  const perUnit = (ingCost + pkgCost) / yieldN + otherN;
  const suggested = targetPrice(perUnit, margin);
  const realMargin = product.price > 0 ? ((product.price - perUnit) / product.price) * 100 : 0;
  const packaging = data.ingredients.filter((i) => i.category === 'Packaging');
  const supplies = data.ingredients.filter((i) => i.category !== 'Packaging');

  const importRecipe = (id: string) => {
    const r = data.recipes.find((x) => x.id === id)!;
    const match = (t: string) => { const { qty, name } = parseLine(t); const f = data.ingredients.find((i) => i.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(i.name.toLowerCase())); return f ? { ingredientId: f.id, quantity: qty } : null; };
    const a = r.ingredients.map(match).filter(Boolean) as RecipeLine[];
    const b = r.packaging.map(match).filter(Boolean) as RecipeLine[];
    setRecipe(a); setPack(b); setYieldStr(String(r.servings)); setBook(false);
    toast(`Importados ${a.length + b.length} insumos desde “${r.name}”`);
  };

  const save = () => {
    patchProduct(product.id, { recipe, packagingItems: pack, recipeYield: yieldN, otherExpenses: otherN, targetMargin: margin });
    toast('Receta y costos guardados');
  };

  return (
    <div className="pb-10">
      <PageHeader title="Calculadora" back icon={<Calculator size={22} />} sub="Costo y precio sugerido" />
      <div className="space-y-4 px-4">
        <div className="no-scrollbar -mx-1 flex gap-2 overflow-x-auto px-1 py-1">
          {products.map((p) => (
            <button key={p.id} aria-pressed={p.id === product.id} onClick={() => setPid(p.id)}
              className={`flex w-24 shrink-0 flex-col items-center gap-1 rounded-2xl border-2 p-2 ${p.id === product.id ? 'border-primary bg-primary/10' : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'}`}>
              <EmojiTile emoji={p.emoji} size={40} /><span className="line-clamp-2 text-[11px] font-bold leading-tight">{p.name}</span>
            </button>
          ))}
        </div>

        <section className="overflow-hidden rounded-3xl bg-gradient-to-br from-primary to-orange-500 p-5 text-white shadow-lg shadow-primary/30" aria-label="Resumen de costos">
          <p className="text-xs font-bold uppercase tracking-wide opacity-80">Costo por unidad</p>
          <p className="text-4xl font-bold tracking-tight">{money(perUnit)}</p>
          <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-2xl bg-white/15 p-3"><p className="text-xs opacity-80">Precio sugerido ({margin}%)</p><p className="text-lg font-bold">{margin >= 100 ? '—' : money(suggested)}</p></div>
            <div className="rounded-2xl bg-white/15 p-3"><p className="text-xs opacity-80">Precio actual</p><p className="text-lg font-bold">{money(product.price)} <span className="text-xs font-medium opacity-80">({realMargin.toFixed(0)}%)</span></p></div>
          </div>
          <p className="mt-3 text-xs opacity-90">Costo total de {targetQty} unidad{targetQty > 1 ? 'es' : ''}: <b>{money(perUnit * targetQty)}</b></p>
        </section>

        <div className="card space-y-4 p-4">
          <div>
            <div className="flex items-center justify-between"><span className="label !mb-0">Margen objetivo</span><span className="text-lg font-bold text-primary">{margin}%</span></div>
            <input type="range" min={0} max={95} step={1} value={margin} aria-label="Margen objetivo" onChange={(e) => setMargin(+e.target.value)} className="mt-2 w-full accent-[#ee6c2b]" />
            <p className="muted mt-1 text-xs">Precio = costo ÷ (1 − margen). Con {margin}% de margen, de cada $100 que cobrás ${margin} es ganancia.</p>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <Field label="Rinde (un.)"><input className="input" inputMode="numeric" value={yieldStr} onChange={(e) => setYieldStr(e.target.value)} /></Field>
            <Field label="Cantidad"><input className="input" inputMode="numeric" value={qtyStr} onChange={(e) => setQtyStr(e.target.value)} /></Field>
            <Field label="Otros gastos"><input className="input" inputMode="decimal" value={other} onChange={(e) => setOther(e.target.value)} /></Field>
          </div>
        </div>

        <button onClick={() => setBook(true)} className="btn-ghost w-full"><BookOpen size={16} /> Importar desde el recetario</button>
        <LineEditor title="Ingredientes" lines={recipe} setLines={setRecipe} options={supplies} />
        <LineEditor title="Packaging" lines={pack} setLines={setPack} options={packaging} />

        <div className="flex gap-3">
          <button className="btn-primary flex-1" onClick={save}>Guardar receta</button>
          <button className="btn-ghost flex-1" disabled={margin >= 100 || suggested <= 0} onClick={() => setSync(true)}>Usar precio sugerido</button>
        </div>
        <button onClick={() => nav('/production')} className="muted w-full text-center text-xs font-medium underline">Ir a Producción →</button>
      </div>

      <Sheet open={book} onClose={() => setBook(false)} title="Importar receta">
        <p className="muted text-sm">Se buscan en el stock los insumos con el mismo nombre que figura en la receta.</p>
        {data.recipes.map((r) => (
          <button key={r.id} onClick={() => importRecipe(r.id)} className="card flex w-full items-center gap-3 p-3 text-left active:scale-[.98]">
            <EmojiTile emoji={r.emoji} size={44} /><div className="flex-1"><p className="font-bold">{r.name}</p><p className="muted text-xs">{r.ingredients.length} ingredientes · rinde {r.servings}</p></div>
          </button>
        ))}
        {data.recipes.length === 0 && <Empty icon={<BookOpen size={40} />} text="No hay recetas en el recetario" />}
      </Sheet>

      <Confirm open={sync} title="¿Actualizar el precio?" text={`El precio de “${product.name}” pasará de ${money(product.price)} a ${money(Math.round(suggested))} (margen ${margin}%).`}
        confirmLabel="Actualizar precio" onCancel={() => setSync(false)}
        onConfirm={() => { patchProduct(product.id, { price: Math.round(suggested), recipe, packagingItems: pack, recipeYield: yieldN, otherExpenses: otherN, targetMargin: margin }); setSync(false); toast('Precio actualizado en el menú'); }} />
    </div>
  );
}
