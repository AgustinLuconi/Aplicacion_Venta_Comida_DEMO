import { Outlet, NavLink, useNavigate } from 'react-router-dom';
import { Home, ClipboardList, ShoppingCart, BarChart3, Package } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

export default function Layout() {
    const navigate = useNavigate();
    const { t } = useLanguage();

    const navLinkClass = ({ isActive }: { isActive: boolean }) =>
        `relative flex flex-col items-center justify-center w-16 gap-1 transition-all duration-200 ${
            isActive
                ? 'text-primary'
                : 'text-text-sub-light dark:text-text-sub-dark hover:text-primary/70'
        }`;

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col">

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col w-full">
                <Outlet />
            </div>

            {/* Floating Bottom Navigation */}
            <nav className="fixed bottom-0 left-0 right-0 w-full bg-surface-light/95 dark:bg-surface-dark/95 backdrop-blur-xl border-t border-border-light dark:border-border-dark pb-safe pt-2 px-3 sm:px-6 z-40 shadow-lg">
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
