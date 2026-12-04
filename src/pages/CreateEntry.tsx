import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ChefHat, Plus, User } from 'lucide-react';
import { useStore } from '../lib/store';
import { CATEGORY_LABEL, PRODUCT_CATEGORIES } from '../lib/types';
import { toNum, Chips, Field, FormError, PageHeader, useToast } from '../components/ui';

type Tab = 'client' | 'dish';
const lines = (s: string) => s.split('\n').map((x) => x.trim()).filter(Boolean);
const blankClient = { name: '', phone: '', email: '', notes: '' };
const blankDish = { name: '', description: '', emoji: '🍽️', category: 'Burgers', prepTime: '', cookTime: '', servings: '', ingredients: '', packaging: '', procedure: '', allergens: '' };

/** Alta rápida de cliente o receta (también edita una receta existente con ?edit=id). */
export default function CreateEntry() {
  const nav = useNavigate();
  const toast = useToast();
  const [params] = useSearchParams();
  const editId = params.get('edit');
  const { data, saveClient, saveRecipe } = useStore();
  const [tab, setTab] = useState<Tab>(editId || params.get('tab') === 'dish' ? 'dish' : 'client');
  const [client, setClient] = useState(blankClient);
  const [dish, setDish] = useState(blankDish);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    const r = data.recipes.find((x) => x.id === editId);
    if (!r) return;
    setDish({
      name: r.name, description: r.description, emoji: r.emoji, category: r.category, prepTime: String(r.prepTime), cookTime: String(r.cookTime),
      servings: String(r.servings), ingredients: r.ingredients.join('\n'), packaging: r.packaging.join('\n'),
      procedure: r.procedure.map((s) => (s.title ? `${s.title}: ${s.description}` : s.description)).join('\n'), allergens: r.allergens,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editId]);

  const submit = () => {
    setErr(null);
    if (tab === 'client') {
      if (!client.name.trim()) return setErr('El nombre del cliente es obligatorio.');
      if (client.email && !/^\S+@\S+\.\S+$/.test(client.email)) return setErr('El email no parece válido.');
      saveClient({ ...client, name: client.name.trim() });
      toast('Cliente creado'); nav('/clients');
    } else {
      if (!dish.name.trim()) return setErr('El nombre de la receta es obligatorio.');
      if (lines(dish.ingredients).length === 0) return setErr('Agregá al menos un ingrediente (uno por línea).');
      const id = saveRecipe({
        id: editId ?? undefined, name: dish.name.trim(), description: dish.description.trim(), emoji: dish.emoji || '🍽️', category: dish.category,
        prepTime: Math.max(0, toNum(dish.prepTime)), cookTime: Math.max(0, toNum(dish.cookTime)), servings: Math.max(1, Math.floor(toNum(dish.servings)) || 1),
        ingredients: lines(dish.ingredients), packaging: lines(dish.packaging), allergens: dish.allergens.trim(),
        procedure: lines(dish.procedure).map((l) => { const [a, ...b] = l.split(':'); return b.length ? { title: a.trim(), description: b.join(':').trim() } : { title: '', description: l }; }),
      });
      toast(editId ? 'Receta actualizada' : 'Receta creada'); nav(`/recipe/${id}`, { replace: true });
    }
  };

  return (
    <div className="pb-10">
      <PageHeader title={editId ? 'Editar receta' : 'Nuevo registro'} back icon={<Plus size={22} />} />
      <div className="space-y-4 px-4">
        {!editId && (
          <div className="grid grid-cols-2 gap-1 rounded-2xl bg-line/60 p-1 dark:bg-line-dark/50" role="tablist">
            {([['client', 'Cliente', User], ['dish', 'Receta', ChefHat]] as const).map(([k, label, Icon]) => (
              <button key={k} role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setErr(null); }}
                className={`flex items-center justify-center gap-2 rounded-xl py-2.5 text-sm font-bold transition ${tab === k ? 'bg-surface text-primary shadow dark:bg-surface-dark' : 'muted'}`}><Icon size={16} /> {label}</button>
            ))}
          </div>
        )}
        <FormError text={err} />
        {tab === 'client' ? (
          <div className="space-y-4">
            <Field label="Nombre completo"><input className="input" value={client.name} onChange={(e) => setClient({ ...client, name: e.target.value })} placeholder="Ej: Ana Pérez" /></Field>
            <Field label="Teléfono"><input className="input" inputMode="tel" value={client.phone} onChange={(e) => setClient({ ...client, phone: e.target.value })} /></Field>
            <Field label="Email"><input className="input" inputMode="email" value={client.email} onChange={(e) => setClient({ ...client, email: e.target.value })} /></Field>
            <Field label="Notas"><textarea className="input min-h-24" value={client.notes} onChange={(e) => setClient({ ...client, notes: e.target.value })} /></Field>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-[72px_1fr] gap-3">
              <Field label="Ícono"><input className="input text-center text-2xl" maxLength={4} value={dish.emoji} onChange={(e) => setDish({ ...dish, emoji: e.target.value })} /></Field>
              <Field label="Nombre"><input className="input" value={dish.name} onChange={(e) => setDish({ ...dish, name: e.target.value })} placeholder="Ej: Salsa de la casa" /></Field>
            </div>
            <Field label="Descripción"><input className="input" value={dish.description} onChange={(e) => setDish({ ...dish, description: e.target.value })} /></Field>
            <div><span className="label">Categoría</span><Chips value={dish.category} onChange={(c) => setDish({ ...dish, category: c })} options={PRODUCT_CATEGORIES.map((c) => ({ key: c as string, label: CATEGORY_LABEL[c] }))} /></div>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Prep. (min)"><input className="input" inputMode="numeric" value={dish.prepTime} onChange={(e) => setDish({ ...dish, prepTime: e.target.value })} /></Field>
              <Field label="Cocc. (min)"><input className="input" inputMode="numeric" value={dish.cookTime} onChange={(e) => setDish({ ...dish, cookTime: e.target.value })} /></Field>
              <Field label="Porciones"><input className="input" inputMode="numeric" value={dish.servings} onChange={(e) => setDish({ ...dish, servings: e.target.value })} /></Field>
            </div>
            <Field label="Ingredientes (uno por línea)"><textarea className="input min-h-28" value={dish.ingredients} onChange={(e) => setDish({ ...dish, ingredients: e.target.value })} placeholder={'150 g Carne molida especial\n1 un Pan de hamburguesa'} /></Field>
            <Field label="Packaging (uno por línea)"><textarea className="input min-h-16" value={dish.packaging} onChange={(e) => setDish({ ...dish, packaging: e.target.value })} placeholder="1 un Caja para hamburguesa" /></Field>
            <Field label="Preparación (un paso por línea, “Título: detalle”)"><textarea className="input min-h-28" value={dish.procedure} onChange={(e) => setDish({ ...dish, procedure: e.target.value })} placeholder="Cortar: Cortar en gajos gruesos." /></Field>
            <Field label="Alérgenos"><input className="input" value={dish.allergens} onChange={(e) => setDish({ ...dish, allergens: e.target.value })} placeholder="Gluten, lácteos…" /></Field>
          </div>
        )}
        <button className="btn-primary w-full py-4 text-base" onClick={submit}>{tab === 'client' ? 'Guardar cliente' : editId ? 'Guardar cambios' : 'Guardar receta'}</button>
      </div>
    </div>
  );
}
