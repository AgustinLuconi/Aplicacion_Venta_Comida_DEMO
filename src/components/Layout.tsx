import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { Home, ClipboardList, ShoppingCart, BarChart3, Package, UtensilsCrossed } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const sidebarLinks = [
    { to: '/', end: true, icon: Home, label: 'nav.home' },
    { to: '/orders', end: false, icon: ClipboardList, label: 'nav.orders' },
    { to: '/sales', end: false, icon: BarChart3, label: 'nav.sales' },
    { to: '/inventory', end: false, icon: Package, label: 'nav.stock' },
    { to: '/menu', end: false, icon: UtensilsCrossed, label: 'nav.menu' },
] as const;

export default function Layout() {
    const navigate = useNavigate();
    const { t } = useLanguage();

    const navLinkClass = ({ isActive }: { isActive: boolean }) =>
        `relative flex flex-col items-center justify-center w-16 gap-1 transition-all duration-200 ${
            isActive
                ? 'text-primary'
                : 'text-text-sub-light dark:text-text-sub-dark hover:text-primary/70'
        }`;

    const sidebarLinkClass = ({ isActive }: { isActive: boolean }) =>
        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition-colors ${
            isActive
                ? 'bg-primary/10 text-primary'
                : 'text-text-sub-light dark:text-text-sub-dark hover:bg-primary/5'
        }`;

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col">

            {/* Barra lateral: solo en pantallas grandes (lg+) */}
            <aside className="hidden lg:flex fixed inset-y-0 left-0 w-60 flex-col gap-1 p-4 pt-8 bg-surface-light dark:bg-surface-dark border-r border-border-light dark:border-border-dark z-40">
                <p className="px-3 pb-4 text-lg font-extrabold text-primary">MyBurgers POS</p>
                {sidebarLinks.map(({ to, end, icon: Icon, label }) => (
                    <NavLink key={to} to={to} end={end} className={sidebarLinkClass}>
                        <Icon size={20} />
                        <span>{t(label)}</span>
                    </NavLink>
                ))}
                <button
                    onClick={() => navigate('/new-sale')}
                    className="mt-4 flex items-center justify-center gap-2 rounded-xl bg-primary text-white font-bold py-3 shadow-lg shadow-primary/30 hover:brightness-110 active:scale-95 transition"
                >
                    <ShoppingCart size={20} />
                    {t('sale.title')}
                </button>
            </aside>

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col w-full lg:pl-60">
                <div className="w-full max-w-5xl mx-auto flex-1 flex flex-col">
                    <Outlet />
                </div>
            </div>

            {/* Floating Bottom Navigation */}
            <nav className="lg:hidden fixed bottom-0 left-0 right-0 w-full bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-xl border-t border-border-light dark:border-border-dark pb-safe pt-2 px-3 sm:px-6 z-40 shadow-lg">
                <div className="flex justify-between items-center h-16 max-w-md mx-auto relative">

                    <NavLink to="/" className={navLinkClass}>
                        {({ isActive }) => (
                            <>
                                {/* Active indicator pill */}
                                <span className={`absolute -top-2 h-[3px] w-6 rounded-full bg-primary transition-all duration-300 ${
                                    isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0'
                                }`} />
                                <Home
                                    size={24}
                                    strokeWidth={isActive ? 2.5 : 2}
                                    className="transition-transform duration-200 group-hover:scale-110"
                                />
                                <span className={`text-[10px] transition-all duration-200 ${isActive ? 'font-bold' : 'font-medium'}`}>
                                    {t('nav.home')}
                                </span>
                            </>
                        )}
                    </NavLink>

                    <NavLink to="/orders" className={navLinkClass}>
                        {({ isActive }) => (
                            <>
                                <span className={`absolute -top-2 h-[3px] w-6 rounded-full bg-primary transition-all duration-300 ${
                                    isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0'
                                }`} />
                                <ClipboardList
                                    size={24}
                                    strokeWidth={isActive ? 2.5 : 2}
                                    className="transition-transform duration-200"
                                />
                                <span className={`text-[10px] transition-all duration-200 ${isActive ? 'font-bold' : 'font-medium'}`}>
                                    {t('nav.orders')}
                                </span>
                            </>
                        )}
                    </NavLink>

                    {/* Central FAB — New Sale */}
                    <button
                        onClick={() => navigate('/new-sale')}
                        className="relative -top-5 flex items-center justify-center bg-primary text-white rounded-full h-14 w-14
                            shadow-lg shadow-primary/40
                            transition-all duration-300
                            hover:scale-110 hover:shadow-xl hover:shadow-primary/55
                            active:scale-95"
                    >
                        {/* Pulse ring */}
                        <span className="absolute inset-0 rounded-full bg-primary/40 animate-ping" />
                        <ShoppingCart size={24} strokeWidth={2.5} className="relative z-10" />
                    </button>

                    <NavLink to="/sales" className={navLinkClass}>
                        {({ isActive }) => (
                            <>
                                <span className={`absolute -top-2 h-[3px] w-6 rounded-full bg-primary transition-all duration-300 ${
                                    isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0'
                                }`} />
                                <BarChart3
                                    size={24}
                                    strokeWidth={isActive ? 2.5 : 2}
                                    className="transition-transform duration-200"
                                />
                                <span className={`text-[10px] transition-all duration-200 ${isActive ? 'font-bold' : 'font-medium'}`}>
                                    {t('nav.sales')}
                                </span>
                            </>
                        )}
                    </NavLink>

                    <NavLink to="/inventory" className={navLinkClass}>
                        {({ isActive }) => (
                            <>
                                <span className={`absolute -top-2 h-[3px] w-6 rounded-full bg-primary transition-all duration-300 ${
                                    isActive ? 'opacity-100 scale-100' : 'opacity-0 scale-0'
                                }`} />
                                <Package
                                    size={24}
                                    strokeWidth={isActive ? 2.5 : 2}
                                    className="transition-transform duration-200"
                                />
                                <span className={`text-[10px] transition-all duration-200 ${isActive ? 'font-bold' : 'font-medium'}`}>
                                    {t('nav.stock')}
                                </span>
                            </>
                        )}
                    </NavLink>

                </div>
                <div className="h-4 w-full" />
            </nav>

        </div>
    );
}
