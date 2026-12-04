import { ArrowRight, FlaskConical, ShieldCheck } from 'lucide-react';
import Logo from '../components/Logo';
import { useSession } from '../lib/session';

/** Login de demostración: no hay credenciales, cualquier botón entra a la demo. */
export default function Login() {
  const { signIn } = useSession();
  return (
    <div className="flex min-h-full flex-col justify-between px-6 pb-8 pt-16">
      <div className="animate-fade-up">
        <Logo size="lg" />
        <h2 className="mt-10 text-3xl font-bold leading-tight text-ink dark:text-ink-dark">Gestioná tu negocio<br />gastronómico con facilidad</h2>
        <p className="muted mt-3 text-sm">Punto de venta, stock, pedidos, presupuestos y costos de recetas en una sola app.</p>
      </div>

      <div className="animate-fade-up space-y-4" style={{ animationDelay: '120ms' }}>
        <div className="flex items-start gap-3 rounded-2xl border border-primary/30 bg-primary/10 p-4">
          <FlaskConical className="mt-0.5 shrink-0 text-primary" size={20} />
          <div className="text-sm">
            <p className="font-bold text-ink dark:text-ink-dark">Esto es una demo</p>
            <p className="muted mt-0.5">Todos los datos son ficticios y viven solo en tu navegador: al recargar la página vuelven a su estado inicial. No hace falta cuenta.</p>
          </div>
        </div>

        <button onClick={signIn} className="btn-primary w-full py-4 text-base">
          Entrar a la demo <ArrowRight size={18} />
        </button>
        <button onClick={signIn} className="btn-ghost w-full py-3.5">
          Continuar con Google <span className="muted text-xs font-medium">(simulado)</span>
        </button>
        <p className="muted flex items-center justify-center gap-1.5 text-center text-xs">
          <ShieldCheck size={14} /> Sin servidor, sin base de datos, sin cuentas reales.
        </p>
      </div>
    </div>
  );
}
