import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { BookOpen, Clock, Plus, Search, Users } from 'lucide-react';
import { useStore } from '../lib/store';
import { CATEGORY_LABEL } from '../lib/types';
import { Empty, EmojiTile, Fab, PageHeader } from '../components/ui';

export default function RecipesList() {
  const nav = useNavigate();
  const { data } = useStore();
  const [q, setQ] = useState('');
  const list = useMemo(() => data.recipes.filter((r) => `${r.name} ${r.description}`.toLowerCase().includes(q.toLowerCase())), [data.recipes, q]);
  return (
    <div className="pb-28">
      <PageHeader title="Recetario" back icon={<BookOpen size={22} />} sub={`${data.recipes.length} recetas`} />
      <div className="space-y-3 px-4">
        <div className="relative"><Search size={18} className="muted absolute left-3.5 top-1/2 -translate-y-1/2" /><input className="input pl-10" placeholder="Buscar receta…" aria-label="Buscar receta" value={q} onChange={(e) => setQ(e.target.value)} /></div>
        {list.length === 0 && <Empty icon={<BookOpen size={44} />} text="No hay recetas para mostrar" />}
        {list.map((r) => (
          <button key={r.id} onClick={() => nav(`/recipe/${r.id}`)} className="card flex w-full items-center gap-3 p-3 text-left transition active:scale-[.98]">
            <EmojiTile emoji={r.emoji} size={64} />
            <div className="min-w-0 flex-1">
              <p className="truncate font-bold">{r.name}</p>
              <p className="muted line-clamp-1 text-xs">{r.description}</p>
              <p className="muted mt-1.5 flex items-center gap-3 text-xs font-medium">
                <span className="flex items-center gap-1"><Clock size={12} /> {r.prepTime + r.cookTime} min</span>
                <span className="flex items-center gap-1"><Users size={12} /> {r.servings}</span>
                <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold text-primary">{CATEGORY_LABEL[r.category] ?? r.category}</span>
              </p>
            </div>
          </button>
        ))}
      </div>
      <Fab label="Nueva receta" onClick={() => nav('/create-entry?tab=dish')}><Plus size={28} /></Fab>
    </div>
  );
}
