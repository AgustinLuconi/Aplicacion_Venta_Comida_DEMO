import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { AlertTriangle, BookOpen, Calculator, Clock, Pencil, Trash2, Users } from 'lucide-react';
import { useStore } from '../lib/store';
import { CATEGORY_LABEL } from '../lib/types';
import { Confirm, Empty, PageHeader, useToast } from '../components/ui';

export default function RecipeDetail() {
  const nav = useNavigate();
  const toast = useToast();
  const { recipeId } = useParams();
  const { data, deleteRecipe } = useStore();
  const [del, setDel] = useState(false);
  const r = data.recipes.find((x) => x.id === recipeId);
  if (!r) return <div><PageHeader title="Receta" back icon={<BookOpen size={22} />} /><Empty icon={<BookOpen size={44} />} text="No se encontró la receta" /></div>;
  const linked = data.products.find((p) => p.name.toLowerCase() === r.name.toLowerCase());

  return (
    <div className="pb-10">
      <PageHeader title={r.name} back icon={<span className="text-xl">{r.emoji}</span>}
        right={<div className="flex"><button aria-label="Editar receta" onClick={() => nav(`/create-entry?edit=${r.id}`)} className="muted rounded-full p-2 hover:bg-black/5 dark:hover:bg-white/10"><Pencil size={19} /></button>
          <button aria-label="Eliminar receta" onClick={() => setDel(true)} className="rounded-full p-2 text-red-500 hover:bg-red-500/10"><Trash2 size={19} /></button></div>} />
      <div className="space-y-4 px-4">
        <div className="rounded-3xl bg-gradient-to-br from-primary/20 to-amber-300/20 py-8 text-center text-7xl" aria-hidden>{r.emoji}</div>
        <p className="muted text-sm">{r.description}</p>
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="card p-3"><Clock size={18} className="mx-auto text-primary" /><p className="mt-1 font-bold">{r.prepTime} min</p><p className="muted text-[10px] font-semibold uppercase">Preparación</p></div>
          <div className="card p-3"><Clock size={18} className="mx-auto text-primary" /><p className="mt-1 font-bold">{r.cookTime} min</p><p className="muted text-[10px] font-semibold uppercase">Cocción</p></div>
          <div className="card p-3"><Users size={18} className="mx-auto text-primary" /><p className="mt-1 font-bold">{r.servings}</p><p className="muted text-[10px] font-semibold uppercase">Porciones</p></div>
        </div>
        <span className="inline-block rounded-full bg-primary/10 px-3 py-1 text-xs font-bold text-primary">{CATEGORY_LABEL[r.category] ?? r.category}</span>

        <section className="card p-4" aria-label="Ingredientes">
          <h2 className="mb-3 font-bold">Ingredientes</h2>
          <ul className="space-y-2 text-sm">{r.ingredients.map((i, k) => <li key={k} className="flex gap-2"><span className="text-primary">•</span>{i}</li>)}</ul>
          {r.packaging.length > 0 && <><h3 className="muted mb-2 mt-4 text-xs font-bold uppercase">Packaging</h3><ul className="space-y-1 text-sm">{r.packaging.map((i, k) => <li key={k} className="flex gap-2"><span className="text-primary">•</span>{i}</li>)}</ul></>}
        </section>

        <section className="card p-4" aria-label="Preparación">
          <h2 className="mb-3 font-bold">Preparación</h2>
          <ol className="space-y-4">
            {r.procedure.map((s, k) => (
              <li key={k} className="flex gap-3">
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">{k + 1}</span>
                <div><p className="text-sm font-bold">{s.title}</p><p className="muted text-sm">{s.description}</p></div>
              </li>
            ))}
          </ol>
        </section>

        {r.allergens && <p className="flex items-start gap-2 rounded-2xl bg-amber-50 p-3 text-sm font-medium text-amber-700 dark:bg-amber-900/20 dark:text-amber-400"><AlertTriangle size={18} className="mt-0.5 shrink-0" /> Alérgenos: {r.allergens}</p>}
        {linked && <button onClick={() => nav(`/cost-calculator/${linked.id}`)} className="btn-primary w-full"><Calculator size={17} /> Costear “{linked.name}”</button>}
      </div>
      <Confirm open={del} title="¿Eliminar receta?" text="Esta acción no se puede deshacer." confirmLabel="Eliminar" danger
        onCancel={() => setDel(false)} onConfirm={() => { deleteRecipe(r.id); toast('Receta eliminada'); nav('/recipes', { replace: true }); }} />
    </div>
  );
}
