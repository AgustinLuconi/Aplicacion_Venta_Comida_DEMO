import { useEffect, useState, useMemo } from 'react';
import { Bell, TrendingUp, ShoppingBag, DollarSign, ArrowUpRight, ArrowDownRight, X, PlusSquare, Package, Calculator, Users, BookOpen, ClipboardList, Tag, FileText, CreditCard } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { query, orderBy, onSnapshot, where, Timestamp, doc, getDoc } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { userCol } from '../utils/db';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { useLanguage } from '../contexts/LanguageContext';
import BurgerLogo from '../components/BurgerLogo';
import { formatCurrency, toDate } from '../utils/formatting';
import type { SaleRecord, Order, Product, Ingredient, Expense } from '../types';

export default function Dashboard() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [totalRevenue, setTotalRevenue] = useState(0);
    const [todayRevenue, setTodayRevenue] = useState(0);
    const [todaySalesCount, setTodaySalesCount] = useState(0);
    const [periodSales, setPeriodSales] = useState<SaleRecord[]>([]);
    const [recentSales, setRecentSales] = useState<SaleRecord[]>([]);
    const [timeFilter, setTimeFilter] = useState<'7days' | '30days'>('7days');
    const [showNotifications, setShowNotifications] = useState(false);
    const [avgTicket, setAvgTicket] = useState(0);
    const [urgentOrders, setUrgentOrders] = useState<Order[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [ingredients, setIngredients] = useState<Ingredient[]>([]);
    const [periodExpenses, setPeriodExpenses] = useState<Expense[]>([]);
    const [businessLogo, setBusinessLogo] = useState<string | null>(null);

    // Load business logo
    useEffect(() => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        const loadLogo = async () => {
            try {
                const snap = await getDoc(doc(db, 'users', uid, 'settings', 'business'));
                if (snap.exists() && snap.data().logoURL) {
                    setBusinessLogo(snap.data().logoURL);
                }
            } catch (e) {
                console.error('Error loading business logo:', e);
            }
        };
        loadLogo();
    }, []);

    // Fetch sales data — re-runs when timeFilter changes
    useEffect(() => {
        const startOfPeriod = new Date();
        startOfPeriod.setDate(startOfPeriod.getDate() - (timeFilter === '7days' ? 6 : 29));
        startOfPeriod.setHours(0, 0, 0, 0);

        const q = query(
            userCol('sales'),
            where('timestamp', '>=', Timestamp.fromDate(startOfPeriod)),
            orderBy('timestamp', 'asc')
        );

        const unsubscribe = onSnapshot(
            q,
            (snapshot) => {
                const salesData: SaleRecord[] = [];
                let todayCount = 0;
                let total = 0;
                let todayTotal = 0;

                const startOfToday = new Date();
                startOfToday.setHours(0, 0, 0, 0);

                snapshot.forEach((doc) => {
                    const data = doc.data();
                    const sale = { id: doc.id, ...data } as SaleRecord;
                    salesData.push(sale);
                    total += sale.amount || 0;

                    if (sale.timestamp) {
                        const saleDate = toDate(sale.timestamp);
                        if (saleDate >= startOfToday) {
                            todayCount++;
                            todayTotal += sale.amount || 0;
                        }
                    }
                });

                setTotalRevenue(total);
                setTodayRevenue(todayTotal);
                setTodaySalesCount(todayCount);
                setPeriodSales(salesData);
                setAvgTicket(salesData.length > 0 ? total / salesData.length : 0);

                // Get the 5 most recent sales
                const sorted = [...salesData].sort((a, b) => {
                    const tA = toDate(a.timestamp).getTime();
                    const tB = toDate(b.timestamp).getTime();
                    return tB - tA;
                });
                setRecentSales(sorted.slice(0, 5));
            },
            (error) => console.error("Error loading sales for dashboard:", error)
        );

        return () => unsubscribe();
    }, [timeFilter]);

    // Fetch urgent orders (deliveryDate <= tomorrow, not delivered)
    useEffect(() => {
        const tomorrow = new Date();
        tomorrow.setDate(tomorrow.getDate() + 1);
        tomorrow.setHours(23, 59, 59, 999);
        const q = query(
            userCol('orders'),
            where('deliveryDate', '<=', Timestamp.fromDate(tomorrow)),
            orderBy('deliveryDate', 'asc')
        );
        const unsubscribe = onSnapshot(
            q,
            (snap) => {
                const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Order));
                setUrgentOrders(all.filter(o => o.status !== 'delivered'));
            },
            (error) => console.error("Error loading urgent orders:", error)
        );
        return () => unsubscribe();
    }, []);

    // Fetch products and ingredients for COGS calculation
    useEffect(() => {
        const unsub1 = onSnapshot(
            userCol('products'),
            (snap) => {
                setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
            },
            (error) => console.error("Error loading products for dashboard:", error)
        );
        const unsub2 = onSnapshot(
            userCol('ingredients'),
            (snap) => {
                setIngredients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Ingredient)));
            },
            (error) => console.error("Error loading ingredients for dashboard:", error)
        );
        return () => { unsub1(); unsub2(); };
    }, []);

    // Fetch expenses filtered to same period as periodSales
    useEffect(() => {
        const startOfPeriod = new Date();
        startOfPeriod.setDate(startOfPeriod.getDate() - (timeFilter === '7days' ? 6 : 29));
        startOfPeriod.setHours(0, 0, 0, 0);
        const startISO = startOfPeriod.toISOString().slice(0, 10);

        const unsub = onSnapshot(
            query(userCol('expenses'), orderBy('date', 'desc')),
            (snap) => {
                const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Expense));
                setPeriodExpenses(all.filter(e => e.date >= startISO));
            },
            (error) => console.error("Error loading expenses for dashboard:", error)
        );
        return () => unsub();
    }, [timeFilter]);

    // Build notification items from real data
    const notifications = useMemo(() => {
        const items: { icon: string; text: string; color: string; time: string }[] = [];
        if (todaySalesCount > 0) {
            items.push({
                icon: 'shopping_cart',
                text: `${todaySalesCount} venta${todaySalesCount > 1 ? 's' : ''} hoy — ${formatCurrency(todayRevenue)}`,
                color: 'text-green-500',
                time: 'Hoy'
            });
        }
        if (periodSales.length > 0) {
            // Find top selling product
            const productCounts: { [name: string]: number } = {};
            periodSales.forEach(s => {
                s.items?.forEach(item => {
                    productCounts[item.name] = (productCounts[item.name] || 0) + item.quantity;
                });
            });
            const topProduct = Object.entries(productCounts).sort((a, b) => b[1] - a[1])[0];
            if (topProduct) {
                items.push({
                    icon: 'local_fire_department',
                    text: `"${topProduct[0]}" es lo más vendido (${topProduct[1]} uds.)`,
                    color: 'text-orange-500',
                    time: timeFilter === '7days' ? 'Últimos 7 días' : 'Últimos 30 días'
                });
            }
        }
        if (avgTicket > 0) {
            items.push({
                icon: 'analytics',
                text: `Ticket promedio: ${formatCurrency(avgTicket)}`,
                color: 'text-blue-500',
                time: 'Promedio del período'
            });
        }
        if (items.length === 0) {
            items.push({
                icon: 'info',
                text: 'No hay datos de ventas aún. ¡Registra tu primera venta!',
                color: 'text-slate-400',
                time: 'Ahora'
            });
        }
        return items;
    }, [todaySalesCount, todayRevenue, periodSales, avgTicket, timeFilter]);

    // Prepare chart data
    const chartData = useMemo(() => {
        const result = [];
        const daysToLoop = timeFilter === '7days' ? 6 : 29;

        for (let i = daysToLoop; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const startOfDay = new Date(d).setHours(0, 0, 0, 0);
            const endOfDay = new Date(d).setHours(23, 59, 59, 999);

            const dailySales = periodSales.filter(s => {
                const time = toDate(s.timestamp).getTime();
                return time >= startOfDay && time <= endOfDay;
            });
            const sum = dailySales.reduce((acc, current) => acc + (current.amount || 0), 0);
            const count = dailySales.length;

            const isToday = i === 0;

            result.push({
                name: timeFilter === '30days'
                    ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                    : d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }),
                revenue: sum,
                orders: count,
                isToday,
            });
        }
        return result;
    }, [periodSales, timeFilter]);

    // Percentage change calculation
    const percentChange = useMemo(() => {
        if (chartData.length < 2) return 0;
        const todayVal = chartData[chartData.length - 1].revenue;
        const yesterdayVal = chartData[chartData.length - 2].revenue;
        if (yesterdayVal === 0) return todayVal > 0 ? 100 : 0;
        return Math.round(((todayVal - yesterdayVal) / yesterdayVal) * 100);
    }, [chartData]);

    // COGS + Expenses for Real Profit panel
    const { totalCOGS, totalExpensesAmt } = useMemo(() => {
        const ingMap: Record<string, number> = {};
        ingredients.forEach(i => { ingMap[i.id] = i.cost; });

        let cogs = 0;
        periodSales.forEach(sale => {
            sale.items?.forEach(item => {
                const prod = item.productId
                    ? products.find(p => p.id === item.productId)
                    : products.find(p => p.name === item.name);
                if (!prod?.recipe?.length) return;
                const yieldBase = prod.recipeYield || 1;
                const unitCost = prod.recipe.reduce((s, ri) => s + (ingMap[ri.ingredientId] || 0) * ri.quantity, 0) / yieldBase;
                cogs += unitCost * item.quantity;
            });
        });

        const exp = periodExpenses.reduce((s, e) => s + e.amount, 0);
        return { totalCOGS: cogs, totalExpensesAmt: exp };
    }, [periodSales, products, ingredients, periodExpenses]);

    const netProfit = totalRevenue - totalCOGS - totalExpensesAmt;
    const margin = totalRevenue > 0 ? (netProfit / totalRevenue) * 100 : 0;

    const CustomTooltip = ({ active, payload, label }: { active?: boolean; payload?: { value: number; payload: { orders: number } }[]; label?: string }) => {
        if (active && payload && payload.length) {
            return (
                <div className="bg-[#221610] border border-white/10 rounded-xl px-4 py-3 shadow-xl">
                    <p className="text-primary font-bold text-sm mb-1">{label}</p>
                    <p className="text-white font-bold text-lg">{formatCurrency(payload[0].value)}</p>
                    {payload[0].payload.orders > 0 && (
                        <p className="text-white/60 text-xs mt-1">{payload[0].payload.orders} orden{payload[0].payload.orders > 1 ? 'es' : ''}</p>
                    )}
                </div>
            );
        }
        return null;
    };

    const quickActions = useMemo(() => [
        { path: '/create-entry', icon: PlusSquare,    bg: 'bg-blue-100 dark:bg-blue-900/30',   text: 'text-blue-600 dark:text-blue-400',   hover: 'hover:border-blue-200 dark:hover:border-blue-800 hover:shadow-blue-500/10',   label: t('dash.newRecord'),  sub: t('dash.clientRecipe') },
        { path: '/inventory',    icon: Package,        bg: 'bg-amber-100 dark:bg-amber-900/30', text: 'text-amber-600 dark:text-amber-400', hover: 'hover:border-amber-200 dark:hover:border-amber-800 hover:shadow-amber-500/10', label: t('dash.viewStock'), sub: t('dash.supplies') },
        { path: '/menu',         icon: Tag,            bg: 'bg-rose-100 dark:bg-rose-900/30',   text: 'text-rose-600 dark:text-rose-400',   hover: 'hover:border-rose-200 dark:hover:border-rose-800 hover:shadow-rose-500/10',   label: t('nav.menu'),       sub: t('menu.catalogTitle') },
        { path: '/cost-calculator', icon: Calculator,  bg: 'bg-green-100 dark:bg-green-900/30', text: 'text-green-600 dark:text-green-400', hover: 'hover:border-green-200 dark:hover:border-green-800 hover:shadow-green-500/10', label: t('dash.calculator'), sub: t('dash.costRecipes') },
        { path: '/clients',      icon: Users,          bg: 'bg-cyan-100 dark:bg-cyan-900/30',   text: 'text-cyan-600 dark:text-cyan-400',   hover: 'hover:border-cyan-200 dark:hover:border-cyan-800 hover:shadow-cyan-500/10',   label: t('dash.clients'),   sub: t('dash.directory') },
        { path: '/recipes',      icon: BookOpen,       bg: 'bg-pink-100 dark:bg-pink-900/30',   text: 'text-pink-600 dark:text-pink-400',   hover: 'hover:border-pink-200 dark:hover:border-pink-800 hover:shadow-pink-500/10',   label: t('dash.recipes'),   sub: t('dash.manage') },
        { path: '/budgets',      icon: FileText,       bg: 'bg-violet-100 dark:bg-violet-900/30', text: 'text-violet-600 dark:text-violet-400', hover: 'hover:border-violet-200 dark:hover:border-violet-800 hover:shadow-violet-500/10', label: t('budget.title'), sub: t('budget.subtitle') },
        { path: '/expenses',     icon: CreditCard,     bg: 'bg-red-100 dark:bg-red-900/30',       text: 'text-red-600 dark:text-red-400',       hover: 'hover:border-red-200 dark:hover:border-red-800 hover:shadow-red-500/10',       label: t('expenses.title'), sub: t('expenses.subtitle') },
    ], [t]);

    return (
        <div className="bg-background-light dark:bg-background-dark font-display antialiased text-text-main-light dark:text-text-main-dark min-h-screen flex flex-col pb-28 pb-safe">
            {/* Main Content Container */}
            <div className="flex-1 flex flex-col w-full">

                {/* Header */}
                <header className="flex items-center justify-between px-6 pt-safe pb-4 bg-background-light dark:bg-background-dark sticky top-0 z-10">
                    <div className="flex items-center gap-3">
                        <div className="relative group cursor-pointer" onClick={() => navigate('/profile')}>
                            {businessLogo ? (
                                <img src={businessLogo} alt="Logo" className="rounded-full h-10 w-10 ring-2 ring-primary/20 object-cover" />
                            ) : (
                                <BurgerLogo size="sm" showText={false} />
                            )}
                            <div className="absolute bottom-0 right-0 h-3 w-3 bg-green-500 rounded-full border-2 border-background-light dark:border-background-dark"></div>
                        </div>
                        <div>
                            <h2 className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">{t('dash.greeting')}</h2>
                            <h1 className="text-lg font-bold text-text-main-light dark:text-text-main-dark leading-tight">{auth.currentUser?.displayName || 'Usuario'}</h1>
                        </div>
                    </div>
                    <div className="relative">
                        <button
                            onClick={() => setShowNotifications(!showNotifications)}
                            className="relative p-2 rounded-full hover:bg-border-light dark:hover:bg-border-dark transition-colors text-text-sub-light dark:text-text-sub-dark"
                        >
                            <Bell size={22} />
                            {todaySalesCount > 0 && (
                                <span className="absolute top-1.5 right-1.5 h-2.5 w-2.5 bg-primary rounded-full border-2 border-background-light dark:border-background-dark"></span>
                            )}
                        </button>

                        {/* Notifications Panel */}
                        {showNotifications && (
                            <>
                                <div className="fixed inset-0 z-40" onClick={() => setShowNotifications(false)} />
                                <div className="absolute top-12 right-0 w-72 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl rounded-2xl z-50 overflow-hidden animate-fade-in">
                                    <div className="flex items-center justify-between px-4 pt-4 pb-2">
                                        <h3 className="font-bold text-text-main-light dark:text-text-main-dark">{t('dash.notifications')}</h3>
                                        <button onClick={() => setShowNotifications(false)} className="p-1 rounded-full hover:bg-black/5 dark:hover:bg-white/10">
                                            <X size={16} className="text-text-sub-light dark:text-text-sub-dark" />
                                        </button>
                                    </div>
                                    <div className="px-4 pb-4 space-y-3 max-h-64 overflow-y-auto">
                                        {notifications.map((n, i) => (
                                            <div key={i} className="flex items-start gap-3 py-2">
                                                <span className={`material-symbols-outlined text-lg mt-0.5 ${n.color}`}>{n.icon}</span>
                                                <div className="flex-1 min-w-0">
                                                    <p className="text-sm font-medium text-text-main-light dark:text-text-main-dark leading-snug">{n.text}</p>
                                                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">{n.time}</p>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </header>

                {/* Summary Cards Section */}
                <section className="px-6 py-2">
                    <h3 className="text-xl font-bold mb-4 px-1 text-text-main-light dark:text-text-main-dark">{t('dash.summary')}</h3>
                    <div className="grid grid-cols-2 gap-3">
                        {/* Card 1: Today's Revenue */}
                        <div className="flex flex-col gap-2 rounded-2xl p-4
                            bg-gradient-to-br from-primary/10 to-primary/5 dark:from-primary/20 dark:to-primary/5
                            border border-primary/20
                            transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-primary/15
                            hover:border-primary/40 hover:from-primary/15 cursor-default">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-primary/15 text-primary transition-transform duration-300 hover:scale-110">
                                    <DollarSign size={18} />
                                </div>
                                <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark">{t('dash.today')}</p>
                            </div>
                            <p className="text-2xl font-bold text-text-main-light dark:text-text-main-dark tracking-tight">{formatCurrency(todayRevenue)}</p>
                            <div className="flex items-center gap-1">
                                {percentChange >= 0 ? (
                                    <ArrowUpRight size={14} className="text-green-500" />
                                ) : (
                                    <ArrowDownRight size={14} className="text-red-500" />
                                )}
                                <p className={`text-xs font-bold ${percentChange >= 0 ? 'text-green-500' : 'text-red-500'}`}>
                                    {percentChange >= 0 ? '+' : ''}{percentChange}% vs ayer
                                </p>
                            </div>
                        </div>

                        {/* Card 2: Orders Today */}
                        <div className="flex flex-col gap-2 rounded-2xl p-4
                            bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark
                            transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-black/8 dark:hover:shadow-black/30
                            hover:border-blue-200 dark:hover:border-blue-800 cursor-default">
                            <div className="flex items-center gap-2">
                                <div className="p-1.5 rounded-lg bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400">
                                    <ShoppingBag size={18} />
                                </div>
                                <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark">{t('dash.orders')}</p>
                            </div>
                            <p className="text-2xl font-bold text-text-main-light dark:text-text-main-dark tracking-tight">{todaySalesCount}</p>
                            <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark">
                                {t('dash.avgTicket')} {formatCurrency(avgTicket)}
                            </p>
                        </div>

                        {/* Card 3: Period Total */}
                        <div className="col-span-2 flex items-center justify-between rounded-2xl p-4
                            bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark
                            transition-all duration-300 hover:-translate-y-1 hover:shadow-lg hover:shadow-black/8 dark:hover:shadow-black/30
                            hover:border-green-200 dark:hover:border-green-800 cursor-default">
                            <div className="flex items-center gap-3">
                                <div className="p-2 rounded-lg bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400">
                                    <TrendingUp size={20} />
                                </div>
                                <div>
                                    <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark">{timeFilter === '7days' ? t('dash.last7') : t('dash.last30')}</p>
                                    <p className="text-xl font-bold text-text-main-light dark:text-text-main-dark tracking-tight">{formatCurrency(totalRevenue)}</p>
                                </div>
                            </div>
                            <div className="text-right">
                                <p className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark">{periodSales.length} {t('dash.sales')}</p>
                            </div>
                        </div>
                    </div>
                </section>

                {/* Pedidos Urgentes Section */}
                {urgentOrders.length > 0 && (
                    <section className="px-6 py-2">
                        <div className="flex items-center justify-between mb-3 px-1">
                            <div className="flex items-center gap-2">
                                <ClipboardList size={18} className="text-primary" />
                                <h3 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('orders.title')}</h3>
                                <span className="bg-red-500 text-white text-xs font-bold px-2 py-0.5 rounded-full">{urgentOrders.length}</span>
                            </div>
                            <button onClick={() => navigate('/orders')} className="text-sm font-bold text-primary">{t('dash.viewAll')}</button>
                        </div>
                        <div className="space-y-2">
                            {urgentOrders.slice(0, 3).map(order => {
                                const d = order.deliveryDate?.toDate ? order.deliveryDate.toDate() : new Date();
                                const today = new Date(); today.setHours(0,0,0,0);
                                d.setHours(0,0,0,0);
                                const isToday = d.getTime() === today.getTime();
                                const isOverdue = d < today;
                                return (
                                    <div
                                        key={order.id}
                                        onClick={() => navigate('/orders')}
                                        className="flex items-center gap-3 p-3 bg-surface-light dark:bg-surface-dark rounded-xl border border-border-light dark:border-border-dark hover:border-primary/30 transition-all cursor-pointer"
                                    >
                                        <div className={`w-2.5 h-2.5 rounded-full shrink-0 ${isOverdue ? 'bg-red-500' : isToday ? 'bg-amber-400' : 'bg-slate-400'}`} />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark truncate">{order.clientName}</p>
                                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' })}</p>
                                        </div>
                                        <div className="text-right shrink-0">
                                            <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark">{formatCurrency(order.totalAmount - (order.deposit || 0))}</p>
                                            <p className="text-[10px] text-text-sub-light dark:text-text-sub-dark">{t('orders.balance')}</p>
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                {/* Real Profit Section */}
                {(totalRevenue > 0 || totalCOGS > 0 || totalExpensesAmt > 0) && (
                    <section className="px-6 py-2">
                        <h3 className="text-xl font-bold mb-4 px-1 text-text-main-light dark:text-text-main-dark">{t('dash.realProfit')}</h3>
                        <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark p-4 space-y-3">
                            <div className="flex justify-between text-sm">
                                <span className="text-text-sub-light dark:text-text-sub-dark">{t('dash.totalRevenue')}</span>
                                <span className="font-bold text-green-600 dark:text-green-400">+{formatCurrency(totalRevenue)}</span>
                            </div>
                            {totalCOGS > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-text-sub-light dark:text-text-sub-dark">{t('dash.cogs')}</span>
                                    <span className="font-bold text-red-500">−{formatCurrency(totalCOGS)}</span>
                                </div>
                            )}
                            {totalExpensesAmt > 0 && (
                                <div className="flex justify-between text-sm">
                                    <span className="text-text-sub-light dark:text-text-sub-dark">{t('dash.expenses')}</span>
                                    <span className="font-bold text-red-500">−{formatCurrency(totalExpensesAmt)}</span>
                                </div>
                            )}
                            <div className="flex justify-between text-base font-bold border-t border-border-light dark:border-border-dark pt-3">
                                <span className="text-text-main-light dark:text-text-main-dark">{t('dash.netProfit')}</span>
                                <span className={netProfit >= 0 ? 'text-green-600 dark:text-green-400' : 'text-red-500'}>
                                    {netProfit >= 0 ? '+' : ''}{formatCurrency(netProfit)}
                                    {margin !== 0 && <span className="text-xs ml-1 opacity-70">({margin.toFixed(0)}%)</span>}
                                </span>
                            </div>
                        </div>
                    </section>
                )}

                {/* Performance Chart Section */}
                <section className="px-6 py-4">
                    <div className="flex items-center justify-between mb-4 px-1">
                        <h3 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('dash.performance')}</h3>
                        <div className="flex bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-full p-0.5">
                            <button
                                onClick={() => setTimeFilter('7days')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${timeFilter === '7days'
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'text-text-sub-light dark:text-text-sub-dark hover:text-text-main-light dark:hover:text-text-main-dark'
                                    }`}
                            >
                                7D
                            </button>
                            <button
                                onClick={() => setTimeFilter('30days')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${timeFilter === '30days'
                                    ? 'bg-primary text-white shadow-sm'
                                    : 'text-text-sub-light dark:text-text-sub-dark hover:text-text-main-light dark:hover:text-text-main-dark'
                                    }`}
                            >
                                30D
                            </button>
                        </div>
                    </div>
                    <div className="rounded-2xl p-5 bg-surface-light dark:bg-surface-dark shadow-sm border border-border-light dark:border-border-dark w-full overflow-hidden">
                        {/* Area Chart from Recharts */}
                        <div className="h-52 w-full shrink-0" style={{ minWidth: 0, minHeight: 0 }}>
                            <ResponsiveContainer width="99%" height="100%">
                                <AreaChart data={chartData} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}>
                                    <defs>
                                        <linearGradient id="colorVentasDash" x1="0" y1="0" x2="0" y2="1">
                                            <stop offset="5%" stopColor="#ee6c2b" stopOpacity={0.35} />
                                            <stop offset="95%" stopColor="#ee6c2b" stopOpacity={0.02} />
                                        </linearGradient>
                                    </defs>
                                    <CartesianGrid strokeDasharray="3 3" stroke="currentColor" strokeOpacity={0.06} vertical={false} />
                                    <XAxis
                                        dataKey="name"
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fill: '#9ca3af' }}
                                        dy={10}
                                        interval={timeFilter === '30days' ? 4 : 0}
                                    />
                                    <YAxis
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{ fontSize: 10, fill: '#9ca3af' }}
                                        tickFormatter={(val) => val >= 1000 ? `$${(val / 1000).toFixed(0)}k` : `$${val}`}
                                    />
                                    <Tooltip content={<CustomTooltip />} cursor={{ stroke: '#ee6c2b', strokeWidth: 1, strokeDasharray: '4 4' }} />
                                    <Area
                                        type="monotone"
                                        dataKey="revenue"
                                        stroke="#ee6c2b"
                                        strokeWidth={2.5}
                                        fillOpacity={1}
                                        fill="url(#colorVentasDash)"
                                        dot={false}
                                        activeDot={{ r: 5, stroke: '#ee6c2b', strokeWidth: 2, fill: '#fff' }}
                                    />
                                </AreaChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </section>

                {/* Quick Actions Section */}
                <section className="px-6 py-2">
                    <h3 className="text-xl font-bold mb-4 px-1 text-text-main-light dark:text-text-main-dark">{t('dash.quickActions')}</h3>
                    {/* Quick Actions Grid */}
                    <div className="grid grid-cols-2 gap-4 mb-8">
                        {quickActions.map(({ path, icon: Icon, bg, text, hover, label, sub }, i) => (
                            <button
                                key={path}
                                onClick={() => navigate(path)}
                                className={`flex flex-col items-center justify-center p-6
                                    bg-surface-light dark:bg-surface-dark
                                    border border-border-light dark:border-border-dark rounded-3xl
                                    transition-all duration-300
                                    hover:-translate-y-1 hover:shadow-lg ${hover}
                                    active:scale-95 active:shadow-none
                                    group animate-fade-in-up`}
                                style={{ animationDelay: `${i * 60}ms` }}
                            >
                                <div className={`w-12 h-12 flex items-center justify-center ${bg} ${text} rounded-2xl mb-3
                                    transition-all duration-300 group-hover:scale-115 group-hover:rotate-3 group-hover:shadow-md`}>
                                    <Icon size={24} />
                                </div>
                                <span className="text-sm font-bold text-text-main-light dark:text-text-main-dark transition-colors duration-200 group-hover:text-primary">{label}</span>
                                <span className="text-[10px] text-text-sub-light dark:text-text-sub-dark mt-1">{sub}</span>
                            </button>
                        ))}
                    </div>
                </section>

                {/* Recent Sales */}
                {recentSales.length > 0 && (
                    <section className="px-6 py-4">
                        <div className="flex items-center justify-between mb-4 px-1">
                            <h3 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('dash.recentSales')}</h3>
                            <button onClick={() => navigate('/sales')} className="text-sm font-bold text-primary">{t('dash.viewAll')}</button>
                        </div>
                        <div className="space-y-2">
                            {recentSales.map(sale => {
                                const saleDate = toDate(sale.timestamp);
                                const timeAgo = getTimeAgo(saleDate);
                                const itemNames = sale.items?.map(i => i.name).join(', ') || t('dash.noDetail');

                                return (
                                    <div key={sale.id} className="flex items-center gap-3 p-3
                                        bg-surface-light dark:bg-surface-dark rounded-xl
                                        border border-border-light dark:border-border-dark
                                        transition-all duration-200
                                        hover:border-green-200 dark:hover:border-green-800
                                        hover:bg-green-50/50 dark:hover:bg-green-900/10
                                        hover:shadow-sm hover:-translate-y-px
                                        cursor-default">
                                        <div className="w-10 h-10 rounded-xl bg-green-50 dark:bg-green-900/20 flex items-center justify-center text-green-600 dark:text-green-400 shrink-0
                                            transition-transform duration-200 hover:scale-110">
                                            <span className="material-symbols-outlined text-xl">receipt</span>
                                        </div>
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark truncate">{itemNames}</p>
                                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">{timeAgo}</p>
                                        </div>
                                        <span className="text-sm font-bold text-green-600 dark:text-green-400 shrink-0">+{formatCurrency(sale.amount)}</span>
                                    </div>
                                );
                            })}
                        </div>
                    </section>
                )}

                <div className="h-24"></div>
            </div>
        </div>
    );
}

function getTimeAgo(date: Date): string {
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return 'Justo ahora';
    if (diffMins < 60) return `hace ${diffMins} min`;
    if (diffHours < 24) return `hace ${diffHours}h`;
    if (diffDays === 1) return 'Ayer';
    return `hace ${diffDays} días`;
}
