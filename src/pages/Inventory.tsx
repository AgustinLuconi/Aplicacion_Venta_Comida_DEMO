import { useMemo, useState } from 'react';
import { AlertTriangle, Boxes, MoreVertical, Pencil, Plus, Search, SlidersHorizontal, Trash2 } from 'lucide-react';
import { useStore } from '../lib/store';
import { INGREDIENT_CATEGORIES, UNITS, type IngredientCategory } from '../lib/types';
import { money, num } from '../lib/format';
import { Chips, Confirm, Empty, Fab, Field, FormError, PageHeader, Sheet, toNum, useToast } from '../components/ui';

type Sort = 'name' | 'cost-asc' | 'cost-desc' | 'category' | 'stock';
const SORTS: { key: Sort; label: string }[] = [
  { key: 'name', label: 'Nombre' }, { key: 'cost-asc', label: 'Costo ↑' }, { key: 'cost-desc', label: 'Costo ↓' },
  { key: 'category', label: 'Categoría' }, { key: 'stock', label: 'Stock más bajo' },
];
const ICON: Record<IngredientCategory, string> = { Secos: '🌾', Verduras: '🥬', Lácteos: '🧀', Carnes: '🥩', Packaging: '📦', Otro: '🧂' };
const blank = { name: '', cost: '', stock: '', unit: 'kg', category: 'Secos' as IngredientCategory, minStock: '' };

export default function Inventory() {
  const toast = useToast();
  const { data, saveIngredient, deleteIngredient } = useStore();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('Todos');
  const [sort, setSort] = useState<Sort>('name');
  const [onlyLow, setOnlyLow] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);
  const [menu, setMenu] = useState<string | null>(null);
  const [form, setForm] = useState<typeof blank | null>(null);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [del, setDel] = useState<string | null>(null);

  const low = (i: { stock: number; minStock: number }) => i.stock <= i.minStock;
  const lowCount = data.ingredients.filter(low).length;
  const stockValue = data.ingredients.reduce((s, i) => s + i.cost * i.stock, 0);

  const list = useMemo(() => {
    const l = data.ingredients.filter((i) => (cat === 'Todos' || i.category === cat) && (!onlyLow || low(i)) && i.name.toLowerCase().includes(q.toLowerCase()));
    l.sort((a, b) => {
      if (sort === 'cost-asc') return a.cost - b.cost;
      if (sort === 'cost-desc') return b.cost - a.cost;
      if (sort === 'category') return a.category.localeCompare(b.category) || a.name.localeCompare(b.name);
      if (sort === 'stock') return a.stock / (a.minStock || 1) - b.stock / (b.minStock || 1);
      return a.name.localeCompare(b.name);
    });
    return l;
  }, [data.ingredients, q, cat, sort, onlyLow]);

  const openEdit = (id: string) => {
    const i = data.ingredients.find((x) => x.id === id)!;
    setEditId(id); setErr(null); setMenu(null);
    setForm({ name: i.name, cost: String(i.cost), stock: String(i.stock), unit: i.unit, category: i.category, minStock: String(i.minStock) });
  };
  const save = () => {
    if (!form) return;
    if (!form.name.trim() || form.cost === '' || form.stock === '') return setErr('Completá nombre, costo y stock.');
    const cost = toNum(form.cost), stock = toNum(form.stock);
    if (cost < 0 || stock < 0) return setErr('Costo y stock no pueden ser negativos.');
    saveIngredient({ id: editId ?? undefined, name: form.name.trim(), cost, stock, unit: form.unit, category: form.category, minStock: toNum(form.minStock) });
    toast(editId ? 'Insumo actualizado' : 'Insumo agregado');
    setForm(null);
  };

  return (
    <div>
      <PageHeader title="Stock" icon={<Boxes size={22} />} sub={`${data.ingredients.length} insumos · valor ${money(stockValue)}`}
        right={
          <button aria-label="Ordenar" onClick={() => setSortOpen(!sortOpen)} className={`rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10 ${sort !== 'name' ? 'text-primary' : 'muted'}`}><SlidersHorizontal size={22} /></button>
        } />
      {sortOpen && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setSortOpen(false)} />
          <div className="card animate-fade-in absolute right-4 top-16 z-40 w-48 overflow-hidden shadow-2xl">
            {SORTS.map((s) => (
              <button key={s.key} onClick={() => { setSort(s.key); setSortOpen(false); }} className={`block w-full px-4 py-3 text-left text-sm font-medium hover:bg-primary/10 ${sort === s.key ? 'font-bold text-primary' : ''}`}>{s.label}</button>
            ))}
          </div>
        </>
      )}

      <div className="space-y-3 px-4">
        <div className="relative">
          <Search size={18} className="muted absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input className="input pl-10" placeholder="Buscar insumo…" aria-label="Buscar insumo" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <Chips label="Categorías" value={cat} onChange={setCat}
          options={[{ key: 'Todos', label: 'Todos' }, ...INGREDIENT_CATEGORIES.map((c) => ({ key: c as string, label: c }))]} />
        {lowCount > 0 && (
          <button onClick={() => setOnlyLow(!onlyLow)} aria-pressed={onlyLow}
            className={`flex w-full items-center gap-2 rounded-xl border px-3 py-2.5 text-sm font-bold transition ${onlyLow ? 'border-red-400 bg-red-500 text-white' : 'border-red-200 bg-red-50 text-red-600 dark:border-red-900/50 dark:bg-red-900/20 dark:text-red-400'}`}>
            <AlertTriangle size={16} /> {lowCount} insumo{lowCount > 1 ? 's' : ''} con stock bajo {onlyLow ? '(mostrando solo esos)' : '— tocá para filtrar'}
          </button>
        )}
      </div>

      <div className="mt-4 space-y-2.5 px-4 pb-4">
        {list.length === 0 && <Empty icon={<Boxes size={44} />} text="No hay insumos para mostrar" />}
        {list.map((i) => (
          <div key={i.id} className="card relative flex items-center gap-3 p-3">
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-2xl" aria-hidden>{ICON[i.category]}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{i.name}</p>
              <p className="muted text-xs">{i.category} · {money(i.cost)}/{i.unit}</p>
            </div>
            <div className="text-right">
              <p className={`text-sm font-bold ${low(i) ? 'text-red-500' : ''}`}>{num(i.stock)} {i.unit}</p>
              {low(i) && <p className="text-[10px] font-bold uppercase text-red-500">Stock bajo</p>}
            </div>
            <button aria-label={`Opciones de ${i.name}`} onClick={() => setMenu(menu === i.id ? null : i.id)} className="muted rounded-full p-1.5 hover:bg-black/5 dark:hover:bg-white/10"><MoreVertical size={18} /></button>
            {menu === i.id && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMenu(null)} />
                <div className="card animate-pop absolute right-3 top-12 z-20 w-40 overflow-hidden shadow-xl">
                  <button onClick={() => openEdit(i.id)} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium hover:bg-primary/10"><Pencil size={15} /> Editar</button>
                  <button onClick={() => { setDel(i.id); setMenu(null); }} className="flex w-full items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-red-500 hover:bg-red-500/10"><Trash2 size={15} /> Eliminar</button>
                </div>
              </>
            )}
          </div>
        ))}
      </div>

      <Fab label="Nuevo insumo" onClick={() => { setEditId(null); setErr(null); setForm({ ...blank }); }}><Plus size={28} /></Fab>

      <Sheet open={!!form} onClose={() => setForm(null)} title={editId ? 'Editar insumo' : 'Nuevo insumo'}
        footer={<button className="btn-primary w-full" onClick={save}>{editId ? 'Guardar cambios' : 'Agregar insumo'}</button>}>
        {form && (
          <>
            <FormError text={err} />
            <Field label="Nombre"><input className="input" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Ej: Harina 000" /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Costo por unidad"><input className="input" inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })} placeholder="0" /></Field>
              <Field label="Stock actual"><input className="input" inputMode="decimal" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} placeholder="0" /></Field>
            </div>
            <Field label="Alerta de stock bajo (≤)"><input className="input" inputMode="decimal" value={form.minStock} onChange={(e) => setForm({ ...form, minStock: e.target.value })} placeholder="0" /></Field>
            <div><span className="label">Unidad</span><Chips value={form.unit} onChange={(u) => setForm({ ...form, unit: u })} options={UNITS.map((u) => ({ key: u, label: u }))} /></div>
            <div><span className="label">Categoría</span><Chips value={form.category} onChange={(c) => setForm({ ...form, category: c as IngredientCategory })} options={INGREDIENT_CATEGORIES.map((c) => ({ key: c as string, label: c }))} /></div>
          </>
        )}
      </Sheet>

      <Confirm open={!!del} title="¿Eliminar insumo?" text="Las recetas que lo usen dejarán de contarlo en el costo." confirmLabel="Eliminar" danger
        onCancel={() => setDel(null)} onConfirm={() => { deleteIngredient(del!); setDel(null); toast('Insumo eliminado'); }} />
    </div>
  );
}
