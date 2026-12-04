import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, ClipboardList, Home, Package, ShoppingCart } from 'lucide-react';

const link = ({ isActive }: { isActive: boolean }) =>
  `relative flex w-16 flex-col items-center justify-center gap-1 transition ${isActive ? 'text-primary' : 'text-sub dark:text-sub-dark'}`;

function Item({ to, icon: Icon, label, end }: { to: string; icon: typeof Home; label: string; end?: boolean }) {
  return (
    <NavLink to={to} end={end} className={link}>
      {({ isActive }) => (
        <>
          <span className={`absolute -top-2 h-[3px] w-6 rounded-full bg-primary transition ${isActive ? 'scale-100 opacity-100' : 'scale-0 opacity-0'}`} />
          <Icon size={24} strokeWidth={isActive ? 2.5 : 2} />
          <span className={`text-[10px] ${isActive ? 'font-bold' : 'font-medium'}`}>{label}</span>
        </>
      )}
    </NavLink>
  );
}

/** Pantallas con barra de navegación inferior. */
export default function Layout() {
  const nav = useNavigate();
  return (
    <>
      <main className="min-h-full pb-28"><Outlet /></main>
      <nav className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-surface/95 px-3 pt-2 shadow-lg backdrop-blur-xl dark:border-line-dark dark:bg-surface-dark/95">
        <div className="relative mx-auto flex h-16 max-w-md items-center justify-between">
          <Item to="/" end icon={Home} label="Inicio" />
          <Item to="/orders" icon={ClipboardList} label="Pedidos" />
          <button
            aria-label="Nueva venta"
            onClick={() => nav('/new-sale')}
            className="relative -top-5 flex h-14 w-14 items-center justify-center rounded-full bg-primary text-white shadow-lg shadow-primary/40 transition hover:scale-110 active:scale-95"
          >
            <span className="absolute inset-0 animate-ping rounded-full bg-primary/30" />
            <ShoppingCart size={24} strokeWidth={2.5} className="relative" />
          </button>
          <Item to="/sales" icon={BarChart3} label="Ventas" />
          <Item to="/inventory" icon={Package} label="Stock" />
        </div>
        <div className="h-3" />
      </nav>
    </>
  );
}
