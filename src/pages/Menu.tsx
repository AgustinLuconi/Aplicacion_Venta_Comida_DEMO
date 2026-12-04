import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Calculator, MoreVertical, Pencil, Plus, Search, SlidersHorizontal, Tag, Trash2, X } from 'lucide-react';
import { unitCost, useStore } from '../lib/store';
import { CATEGORY_LABEL, PRODUCT_CATEGORIES } from '../lib/types';
import { money } from '../lib/format';
import { Chips, Confirm, Empty, EmojiTile, Fab, Field, FormError, PageHeader, Sheet, toNum, useToast } from '../components/ui';

type Sort = 'default' | 'name' | 'price-asc' | 'price-desc';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'default', label: 'Orden original' }, { key: 'name', label: 'Nombre A–Z' },
  { key: 'price-asc', label: 'Precio: menor a mayor' }, { key: 'price-desc', label: 'Precio: mayor a menor' },
];
const EMOJIS = ['🍔', '🥓', '🍗', '🥑', '🥗', '🍅', '🍟', '🧅', '🥤', '🍋', '🍫', '🍰', '🌭', '🌮', '🍕', '🥪'];
const blank = { name: '', description: '', price: '', category: 'Burgers', emoji: '🍔' };

export default function Menu() {
  const nav = useNavigate();
  const toast = useToast();
  const { data, saveProduct, deleteProduct } = useStore();
  const [cat, setCat] = useState('Todos');
  const [searching, setSearching] = useState(false);
  const [q, setQ] = useState('');
  const [sort, setSort] = useState<Sort>('default');
  const [sortOpen, setSortOpen] = useState(false);
  const [menuId, setMenuId] = useState<string | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const list = useMemo(() => {
    const l = data.products.filter((p) => (cat === 'Todos' || p.category === cat) && `${p.name} ${p.description}`.toLowerCase().includes(q.toLowerCase()));
    if (sort === 'name') l.sort((a, b) => a.name.localeCompare(b.name));
    if (sort === 'price-asc') l.sort((a, b) => a.price - b.price);
    if (sort === 'price-desc') l.sort((a, b) => b.price - a.price);
    return l;
  }, [data.products, cat, q, sort]);

  const openNew = () => { setEditId(null); setForm({ ...blank }); setErr(null); };
  const openEdit = (id: string) => {
    const p = data.products.find((x) => x.id === id)!;
    setEditId(id); setErr(null); setMenuId(null);
    setForm({ name: p.name, description: p.description, price: String(p.price), category: p.category, emoji: p.emoji });
  };
  const save = () => {
    if (!form) return;
    const price = toNum(form.price);
    if (!form.name.trim()) return setErr('Ingresá el nombre del producto.');
    if (price <= 0) return setErr('El precio debe ser mayor a 0.');
    const prev = data.products.find((p) => p.id === editId);
    saveProduct({
      recipe: [], packagingItems: [], recipeYield: 1, targetMargin: 55, otherExpenses: 0, ...prev,
      id: editId ?? undefined, name: form.name.trim(), description: form.description.trim(), price, category: form.category, emoji: form.emoji,
    });
    toast(editId ? 'Producto actualizado' : 'Producto creado');
    setForm(null);
  };

  return (
    <div className="pb-28">
      <PageHeader title="Menú" back icon={<Tag size={22} />} sub={`${data.products.length} productos`}
        right={
          <div className="flex items-center gap-1">
            <button aria-label="Buscar" onClick={() => { setSearching(!searching); setQ(''); }} className="muted rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"><Search size={21} /></button>
            <button aria-label="Ordenar" onClick={() => setSortOpen(!sortOpen)} className={`rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10 ${sort !== 'default' ? 'text-primary' : 'muted'}`}><SlidersHorizontal size={21} /></button>
          </div>
        } />
      {sortOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setSortOpen(false)} />
          <div className="card animate-fade-in absolute right-4 top-16 z-40 w-56 overflow-hidden shadow-2xl">
            {SORTS.map((s) => (
              <button key={s.key} onClick={() => { setSort(s.key); setSortOpen(false); }}
                className={`block w-full px-4 py-3 text-left text-sm font-medium hover:bg-primary/10 ${sort === s.key ? 'font-bold text-primary' : ''}`}>{s.label}</button>
            ))}
          </div>
        </>
      )}
      <div className="space-y-3 px-4">
        {searching && (
          <div className="relative animate-fade-in">
            <input autoFocus className="input pr-10" placeholder="Buscar en el menú…" aria-label="Buscar en el menú" value={q} onChange={(e) => setQ(e.target.value)} />
            <button aria-label="Limpiar" onClick={() => { setQ(''); setSearching(false); }} className="muted absolute right-3 top-1/2 -translate-y-1/2"><X size={18} /></button>
          </div>
        )}
        <Chips label="Categorías" value={cat} onChange={setCat}
          options={[{ key: 'Todos', label: 'Todos' }, ...PRODUCT_CATEGORIES.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c] }))]} />

        {list.length === 0 && <Empty icon={<Tag size={44} />} text="No hay productos para mostrar" />}
        <div className="grid grid-cols-2 gap-3 pt-1">
          {list.map((p) => {
            const cost = unitCost(p, data.ingredients);
            const margin = p.recipe.length && p.price > 0 ? ((p.price - cost) / p.price) * 100 : null;
            return (
              <div key={p.id} className="card relative flex flex-col p-3">
                <button aria-label={`Opciones de ${p.name}`} onClick={() => setMenuId(menuId === p.id ? null : p.id)} className="muted absolute right-1 top-1 z-10 rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10"><MoreVertical size={18} /></button>
                {menuId === p.id && (
                  <>
                    <div className="fixed inset-0 z-10" onClick={() => setMenuId(null)} />
                    <div className="card animate-pop absolute right-2 top-9 z-20 w-44 overflow-hidden shadow-xl">
                      <button onClick={() => openEdit(p.id)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-primary/10"><Pencil size={15} /> Editar</button>
                      <button onClick={() => nav(`/cost-calculator/${p.id}`)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-primary/10"><Calculator size={15} /> Costear</button>
                      <button onClick={() => { setDel(p.id); setMenuId(null); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-red-500 hover:bg-red-500/10"><Trash2 size={15} /> Eliminar</button>
                    </div>
                  </>
                )}
                <div className="mx-auto mb-2"><EmojiTile emoji={p.emoji} size={88} /></div>
                <p className="line-clamp-1 font-bold">{p.name}</p>
                <p className="muted line-clamp-2 min-h-8 text-xs">{p.description}</p>
                <div className="mt-2 flex items-center justify-between">
                  <span className="font-bold text-primary">{money(p.price)}</span>
                  {margin !== null && (
                    <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${margin >= 50 ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400' : margin >= 30 ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400' : 'bg-red-100 text-red-600 dark:bg-red-900/30 dark:text-red-400'}`}>
                      {margin.toFixed(0)}%
                    </span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      <Fab label="Nuevo producto" onClick={openNew}><Plus size={28} /></Fab>

      <Sheet open={!!form} onClose={() => setForm(null)} title={editId ? 'Editar producto' : 'Nuevo producto'}
        footer={<button className="btn-primary w-full" onClick={save}>{editId ? 'Guardar cambios' : 'Crear producto'}</button>}>
        {form && (
          <>
            <FormError text={err} />
            <div>
              <span className="label">Ícono</span>
              <div className="flex flex-wrap gap-2">
                {EMOJIS.map((e) => (
                  <button key={e} aria-label={`Ícono ${e}`} aria-pressed={form.emoji === e} onClick={() => setForm({ ...form, emoji: e })}
                    className={`flex h-11 w-11 items-center justify-center rounded-xl border-2 text-2xl ${form.emoji === e ? 'border-primary bg-primary/10' : 'border-line dark:border-line-dark'}`}>{e}</button>
                ))}
              </div>
            </div>
            <Field label="Nombre"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Clásica" /></Field>
            <Field label="Descripción"><textarea className="input min-h-20" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Ingredientes, tamaño…" /></Field>
            <Field label="Precio (ARS)"><input className="input" inputMode="decimal" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })} placeholder="0" /></Field>
            <div>
              <span className="label">Categoría</span>
              <Chips value={form.category} onChange={(c) => setForm({ ...form, category: c })} options={PRODUCT_CATEGORIES.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c] }))} />
            </div>
            <p className="muted text-xs">La receta y el costo se configuran desde “Costear”.</p>
          </>
        )}
      </Sheet>

      <Confirm open={!!del} title="¿Eliminar producto?" text="Las ventas ya registradas no se modifican." confirmLabel="Eliminar" danger
        onCancel={() => setDel(null)} onConfirm={() => { deleteProduct(del!); setDel(null); toast('Producto eliminado'); }} />
    </div>
  );
}
