import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, Code2, Info, LogOut, Monitor, Moon, RotateCcw, Sun, User } from 'lucide-react';
import { useStore } from '../lib/store';
import { useSession, useTheme, type ThemePref } from '../lib/session';
import { Confirm, PageHeader, Sheet, useToast } from '../components/ui';
import Logo from '../components/Logo';

const THEMES: { key: ThemePref; label: string; icon: typeof Sun }[] = [
  { key: 'light', label: 'Claro', icon: Sun }, { key: 'dark', label: 'Oscuro', icon: Moon }, { key: 'system', label: 'Auto', icon: Monitor },
];

export default function Profile() {
  const nav = useNavigate();
  const toast = useToast();
  const { resetDemo } = useStore();
  const { signOut } = useSession();
  const [theme, setTheme] = useTheme();
  const [notif, setNotif] = useState(true);
  const [about, setAbout] = useState(false);
  const [reset, setReset] = useState(false);

  return (
    <div className="pb-10">
      <PageHeader title="Perfil" back icon={<User size={22} />} />
      <div className="space-y-5 px-4">
        <div className="card flex items-center gap-4 p-4">
          <Logo size="sm" text={false} />
          <div><p className="text-lg font-bold">Cuenta Demo</p><p className="muted text-sm">demo@myburgers.example</p><span className="mt-1 inline-block rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-bold uppercase text-primary">Modo demostración</span></div>
        </div>

        <section aria-label="Apariencia">
          <h2 className="label px-1">Apariencia</h2>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Tema">
            {THEMES.map((t) => (
              <button key={t.key} role="radio" aria-checked={theme === t.key} onClick={() => setTheme(t.key)}
                className={`flex flex-col items-center gap-1.5 rounded-2xl border-2 py-4 text-sm font-bold transition active:scale-95 ${theme === t.key ? 'border-primary bg-primary/10 text-primary' : 'border-line bg-surface dark:border-line-dark dark:bg-surface-dark'}`}><t.icon size={22} />{t.label}</button>
            ))}
          </div>
        </section>

        <section aria-label="Preferencias" className="card divide-y divide-line dark:divide-line-dark">
          <div className="flex items-center gap-3 p-4"><span className="muted"><Bell size={20} /></span><span className="flex-1 text-sm font-bold">Notificaciones</span>
            <button role="switch" aria-checked={notif} aria-label="Notificaciones" onClick={() => setNotif(!notif)} className={`relative h-7 w-12 rounded-full transition ${notif ? 'bg-primary' : 'bg-line dark:bg-line-dark'}`}><span className={`absolute top-0.5 h-6 w-6 rounded-full bg-white shadow transition-all ${notif ? 'left-[22px]' : 'left-0.5'}`} /></button></div>
          <div className="flex items-center gap-3 p-4"><span className="flex-1 text-sm font-bold">Moneda</span><span className="muted text-sm">Peso argentino (ARS)</span></div>
          <div className="flex items-center gap-3 p-4"><span className="flex-1 text-sm font-bold">Idioma</span><span className="muted text-sm">Español</span></div>
        </section>

        <div className="space-y-2">
          <button onClick={() => setReset(true)} className="btn-ghost w-full justify-start"><RotateCcw size={18} className="text-primary" /> Restablecer datos de la demo</button>
          <button onClick={() => setAbout(true)} className="btn-ghost w-full justify-start"><Info size={18} className="text-primary" /> Acerca de esta demo</button>
          <button onClick={() => { signOut(); nav('/login', { replace: true }); }} className="btn-ghost w-full justify-start text-red-500"><LogOut size={18} /> Salir de la demo</button>
        </div>
        <p className="muted text-center text-xs">MyBurgers POS · Demo v1.0 · Todos los datos son ficticios</p>
      </div>

      <Sheet open={about} onClose={() => setAbout(false)} title="Acerca de esta demo">
        <div className="flex justify-center py-2"><Logo size="md" /></div>
        <p className="text-sm">Esta es una <b>reconstrucción de demostración</b> de una aplicación real de gestión gastronómica (móvil y escritorio) que usa un negocio de comida.</p>
        <ul className="muted space-y-1.5 text-sm">
          <li>• No hay servidor ni base de datos: todo ocurre en tu navegador.</li>
          <li>• Los datos (productos, ventas, clientes) son inventados.</li>
          <li>• Al recargar la página todo vuelve al estado inicial.</li>
        </ul>
        <p className="muted flex items-center gap-2 text-xs"><Code2 size={14} /> React · TypeScript · Vite · Tailwind CSS · Recharts</p>
      </Sheet>
      <Confirm open={reset} title="¿Restablecer la demo?" text="Se descartan los cambios que hiciste y vuelven los datos de ejemplo originales." confirmLabel="Restablecer"
        onCancel={() => setReset(false)} onConfirm={() => { resetDemo(); setReset(false); toast('Datos restablecidos'); }} />
    </div>
  );
}
