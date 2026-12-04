import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { query, orderBy, onSnapshot, updateDoc } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { useLanguage } from '../contexts/LanguageContext';
import { toDate } from '../utils/formatting';
import type { SaleRecord } from '../types';

type FilterMode = 'all' | 'today' | 'week' | 'month' | 'custom';

function CustomTooltip({ active, payload, label }: { active?: boolean; payload?: { value: number; payload: { orders: number } }[]; label?: string }) {
    if (active && payload && payload.length) {
        return (
            <div className="bg-surface-light dark:bg-[#221610] border border-border-light dark:border-white/10 rounded-xl px-4 py-3 shadow-xl">
                <p className="text-primary font-bold text-sm mb-1">{label}</p>
                <p className="text-text-main-light dark:text-white font-bold text-lg">${payload[0].value.toFixed(2)}</p>
                {payload[0].payload.orders > 0 && (
                    <p className="text-text-sub-light dark:text-white/60 text-xs mt-1">
                        {payload[0].payload.orders} orden{payload[0].payload.orders > 1 ? 'es' : ''}
                    </p>
                )}
            </div>
        );
    }
    return null;
}

export default function Sales() {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [sales, setSales] = useState<SaleRecord[]>([]);
    const [loading, setLoading] = useState(true);
    const [filterMode, setFilterMode] = useState<FilterMode>('all');
    const [startDate, setStartDate] = useState<string>('');
    const [endDate, setEndDate] = useState<string>('');
    const [confirmingPaymentId, setConfirmingPaymentId] = useState<string | null>(null);
    const [confirmPaymentMethod, setConfirmPaymentMethod] = useState<'efectivo' | 'transferencia' | 'mercadopago'>('efectivo');
    const [paymentMsg, setPaymentMsg] = useState<{ ok: boolean; text: string } | null>(null);
    const [chartTimeFilter, setChartTimeFilter] = useState<'7days' | '30days'>('7days');

    // Fetch sales from Firebase
    useEffect(() => {
        const q = query(userCol('sales'), orderBy('timestamp', 'desc'));
        const unsubscribe = onSnapshot(
            q,
            (snapshot) => {
                const fetchedSales = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as SaleRecord[];
                setSales(fetchedSales);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading sales in Sales.tsx:", error);
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, []);

    // Separate pending from completed
    const pendingSales = useMemo(() => sales.filter(s => s.status === 'pending'), [sales]);
    const completedSales = useMemo(() => sales.filter(s => s.status === 'completed' || !s.status), [sales]);

    // Confirm pending payment
    const confirmPayment = async () => {
        if (!confirmingPaymentId) return;
        try {
            await updateDoc(userDoc('sales', confirmingPaymentId), {
                status: 'completed',
                paymentMethod: confirmPaymentMethod,
            });
            setConfirmingPaymentId(null);
            setConfirmPaymentMethod('efectivo');
            setPaymentMsg({ ok: true, text: t('sales.paymentConfirmed') });
            setTimeout(() => setPaymentMsg(null), 3000);
        } catch (error) {
            console.error(error);
            setPaymentMsg({ ok: false, text: t('sales.confirmPaymentError') });
        }
    };

    // Derived Statistics (only completed sales) — memoized to avoid recomputing on unrelated re-renders
    const filteredSales = useMemo(() => completedSales.filter(sale => {
        if (filterMode === 'all') return true;

        const saleDate = toDate(sale.timestamp);
        const today = new Date();

        if (filterMode === 'today') {
            return saleDate.toDateString() === today.toDateString();
        }
        if (filterMode === 'week') {
            const lastWeek = new Date(today);
            lastWeek.setDate(today.getDate() - 7);
            return saleDate >= lastWeek && saleDate <= today;
        }
        if (filterMode === 'month') {
            return saleDate.getMonth() === today.getMonth() && saleDate.getFullYear() === today.getFullYear();
        }
        if (filterMode === 'custom') {
            if (!startDate || !endDate) return true;
            const start = new Date(startDate + 'T00:00:00');
            const end = new Date(endDate + 'T23:59:59');
            return saleDate >= start && saleDate <= end;
        }
        return true;
    }), [completedSales, filterMode, startDate, endDate]);

    const totalRevenue = useMemo(
        () => filteredSales.reduce((sum, sale) => sum + sale.amount, 0),
        [filteredSales]
    );
    const totalItemsSold = useMemo(
        () => filteredSales.reduce((sum, sale) =>
            sum + (sale.items || []).reduce((itemSum, item) => itemSum + item.quantity, 0), 0),
        [filteredSales]
    );

    // Top sellers (from date-filtered completed sales)
    const topSellers = useMemo(() => {
        const itemSales: Record<string, { count: number; name: string }> = {};
        filteredSales.forEach(sale => {
            (sale.items || []).forEach(item => {
                const itemId = item.productId || item.name;
                if (!itemSales[itemId]) itemSales[itemId] = { count: 0, name: item.name };
                itemSales[itemId].count += item.quantity;
            });
        });
        return Object.values(itemSales).sort((a, b) => b.count - a.count).slice(0, 3);
    }, [filteredSales]);

    // Chart data — day-by-day buckets from all completed sales for selected chart range
    const chartData = useMemo(() => {
        const days = chartTimeFilter === '7days' ? 6 : 29;
        const result = [];
        for (let i = days; i >= 0; i--) {
            const d = new Date();
            d.setDate(d.getDate() - i);
            const startOfDay = new Date(d).setHours(0, 0, 0, 0);
            const endOfDay = new Date(d).setHours(23, 59, 59, 999);
            const dailySales = completedSales.filter(s => {
                const time = toDate(s.timestamp).getTime();
                return time >= startOfDay && time <= endOfDay;
            });
            const sum = dailySales.reduce((acc, s) => acc + s.amount, 0);
            const count = dailySales.length;
            result.push({
                name: chartTimeFilter === '30days'
                    ? d.toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })
                    : d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }),
                revenue: sum,
                orders: count,
            });
        }
        return result;
    }, [completedSales, chartTimeFilter]);

    const averageTicket = filteredSales.length > 0 ? totalRevenue / filteredSales.length : 0;

    // PDF Export Logic
    const handleExportPDF = () => {
        const doc = new jsPDF();

        doc.setFontSize(20);
        doc.text('Reporte de Ventas - MyBurgers POS', 14, 20);

        doc.setFontSize(11);
        const dateStr = filterMode === 'all' ? 'Histórico Completo'
            : filterMode === 'today' ? 'Ventas de Hoy'
                : filterMode === 'week' ? 'Ventas de Esta Semana'
                    : filterMode === 'month' ? 'Ventas de Este Mes'
                        : `Rango: ${startDate} al ${endDate}`;

        doc.text(`Filtro: ${dateStr}`, 14, 30);
        doc.text(`Generado: ${new Date().toLocaleString('es-AR')}`, 14, 36);
        doc.text(`Ingresos Totales: $${totalRevenue.toFixed(2)}`, 14, 46);
        doc.text(`Total Ítems Vendidos: ${totalItemsSold} u.`, 14, 52);
        doc.text(`Ticket Promedio: $${averageTicket.toFixed(2)}`, 14, 58);
        doc.text(`Total Transacciones: ${filteredSales.length}`, 105, 46);

        // Top sellers section
        if (topSellers.length > 0) {
            doc.text('Productos Estrella:', 105, 52);
            topSellers.forEach((item, idx) => {
                doc.text(`  ${idx + 1}. ${item.name} (${item.count} vendidos)`, 105, 58 + idx * 6);
            });
        }

        const tableColumn = ["ID", "Fecha", "Detalle de Items", "Total"];
        const tableRows = filteredSales.map(sale => {
            const date = toDate(sale.timestamp);
            const itemsStr = (sale.items || []).map(i => `${i.quantity}x ${i.name}`).join(', ');
            return [
                sale.id.slice(-6).toUpperCase(),
                date.toLocaleDateString('es-AR') + ' ' + date.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' }),
                itemsStr,
                `$${sale.amount.toFixed(2)}`
            ];
        });

        autoTable(doc, {
            startY: 78,
            head: [tableColumn],
            body: tableRows,
            theme: 'striped',
            headStyles: { fillColor: [238, 108, 43] },
            styles: { fontSize: 9 }
        });

        // Product breakdown table
        const allItemSales: Record<string, { count: number; name: string }> = {};
        filteredSales.forEach(sale => {
            (sale.items || []).forEach(item => {
                const itemId = item.productId || item.name;
                if (!allItemSales[itemId]) allItemSales[itemId] = { count: 0, name: item.name };
                allItemSales[itemId].count += item.quantity;
            });
        });
        const productBreakdown = Object.values(allItemSales)
            .sort((a, b) => b.count - a.count)
            .map(item => [item.name, item.count.toString()]);

        if (productBreakdown.length > 0) {
            const finalY = (doc as unknown as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || 78;
            doc.setFontSize(14);
            doc.text('Desglose por Producto', 14, finalY + 15);
            autoTable(doc, {
                startY: finalY + 20,
                head: [['Producto', 'Unidades Vendidas']],
                body: productBreakdown,
                theme: 'striped',
                headStyles: { fillColor: [238, 108, 43] },
                styles: { fontSize: 9 }
            });
        }

        doc.save(`reporte-ventas-${filterMode}-${new Date().getTime()}.pdf`);
    };

    return (
        <div className="flex flex-col min-h-screen bg-background-light dark:bg-background-dark font-display text-text-main-light dark:text-text-main-dark transition-colors duration-200">

            {/* Header */}
            <header className="flex items-center justify-between p-4 pt-safe sticky top-0 z-10 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm border-b border-border-light dark:border-white/5">
                <button
                    onClick={() => navigate(-1)}
                    className="flex size-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer text-text-main-light dark:text-text-main-dark">
                    <span className="material-symbols-outlined">arrow_back</span>
                </button>
                <h1 className="text-lg font-bold leading-tight">{t('sales.reportTitle')}</h1>
                <button
                    onClick={handleExportPDF}
                    className="flex size-10 items-center justify-center rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-primary"
                    title="Exportar a PDF"
                >
                    <span className="material-symbols-outlined">ios_share</span>
                </button>
            </header>

            <main className="flex-1 overflow-y-auto no-scrollbar pb-20">

                {/* Pending Sales Section */}
                {pendingSales.length > 0 && (
                    <div className="px-4 pt-4 pb-2">
                        <div className="bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-700/30 rounded-2xl p-4">
                            <h2 className="text-sm font-bold text-amber-700 dark:text-amber-400 flex items-center gap-2 mb-3">
                                <span className="material-symbols-outlined text-[18px]">schedule</span>
                                {t('sales.pendingTitle')} ({pendingSales.length})
                            </h2>
                            <div className="flex flex-col gap-3">
                                {pendingSales.map(sale => {
                                    const date = toDate(sale.timestamp);
                                    const dateString = date.toLocaleDateString([], { month: 'short', day: 'numeric' });
                                    const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                                    const itemsSummary = sale.items.map(i => `${i.quantity}x ${i.name}`).join(', ');
                                    return (
                                        <div key={sale.id} className="flex items-center gap-3 bg-white dark:bg-black/20 rounded-xl p-3 border border-amber-100 dark:border-amber-800/20">
                                            <div className="flex-1 min-w-0">
                                                <div className="flex items-center gap-2 mb-0.5">
                                                    <span className="text-sm font-bold">{t('sales.salePrefix')} #{sale.id.slice(-4).toUpperCase()}</span>
                                                    {sale.clientName && <span className="text-xs text-text-sub-light dark:text-text-sub-dark">· {sale.clientName}</span>}
                                                </div>
                                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark truncate">{itemsSummary}</p>
                                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">{dateString} {timeString}</p>
                                            </div>
                                            <div className="flex flex-col items-end gap-2 shrink-0">
                                                <p className="text-sm font-black text-amber-600 dark:text-amber-400">${sale.amount.toFixed(2)}</p>
                                                <button
                                                    onClick={() => setConfirmingPaymentId(sale.id)}
                                                    className="flex items-center gap-1 bg-amber-500 hover:bg-amber-600 active:scale-95 text-white text-xs font-bold px-3 py-1.5 rounded-lg transition-all"
                                                >
                                                    <span className="material-symbols-outlined text-[14px]">check_circle</span>
                                                    {t('sales.confirmPayment')}
                                                </button>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>
                    </div>
                )}

                {/* Date Filter */}
                <div className="px-4 py-4 flex flex-col gap-3">
                    <div className="flex overflow-x-auto no-scrollbar gap-2 pb-1">
                        {([
                            { id: 'today', label: t('sales.today') },
                            { id: 'week', label: t('sales.week') },
                            { id: 'month', label: t('sales.month') },
                            { id: 'custom', label: t('sales.custom') },
                            { id: 'all', label: t('sales.historyAll') },
                        ] as const).map(f => (
                            <button
                                key={f.id}
                                onClick={() => setFilterMode(f.id)}
                                className={`px-4 py-2 rounded-xl text-sm font-semibold whitespace-nowrap transition-colors ${filterMode === f.id
                                    ? 'bg-primary text-white shadow-md shadow-primary/20'
                                    : 'bg-surface-light dark:bg-surface-dark text-text-sub-light dark:text-text-sub-dark border border-border-light dark:border-white/5'
                                    }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>

                    {filterMode === 'custom' && (
                        <div className="flex items-center gap-2 animate-in fade-in slide-in-from-top-2 mt-2">
                            <input
                                type="date"
                                value={startDate}
                                onChange={e => setStartDate(e.target.value)}
                                className="flex-1 bg-surface-light text-text-main-light dark:bg-surface-dark dark:text-text-main-dark text-sm p-3 rounded-xl border border-border-light dark:border-white/5 focus:border-primary outline-none"
                            />
                            <span className="text-text-sub-light dark:text-text-sub-dark font-bold">-</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={e => setEndDate(e.target.value)}
                                className="flex-1 bg-surface-light text-text-main-light dark:bg-surface-dark dark:text-text-main-dark text-sm p-3 rounded-xl border border-border-light dark:border-white/5 focus:border-primary outline-none"
                            />
                        </div>
                    )}
                </div>

                {/* Summary Cards */}
                <div className="grid grid-cols-2 gap-4 px-4 mb-6 mt-2">
                    {/* Total Revenue */}
                    <div className="flex flex-col gap-1 rounded-xl bg-surface-light dark:bg-surface-dark p-5 shadow-sm border border-border-light dark:border-white/5 relative overflow-hidden">
                        <div className="absolute -top-4 -right-4 size-20 bg-primary/5 dark:bg-primary/10 rounded-full blur-xl" />
                        <div className="flex items-start justify-between relative z-10">
                            <div className="size-8 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                                <span className="material-symbols-outlined text-[18px]">attach_money</span>
                            </div>
                        </div>
                        <p className="text-text-sub-light dark:text-text-sub-dark text-xs font-medium mt-2 relative z-10">{t('sales.totalRevenue')}</p>
                        <p className="text-2xl font-bold tracking-tight relative z-10">${totalRevenue.toFixed(2)}</p>
                    </div>

                    {/* Total Items */}
                    <div className="flex flex-col gap-1 rounded-xl bg-surface-light dark:bg-surface-dark p-5 shadow-sm border border-border-light dark:border-white/5 relative overflow-hidden">
                        <div className="absolute -top-4 -right-4 size-20 bg-blue-500/5 dark:bg-blue-500/10 rounded-full blur-xl" />
                        <div className="flex items-start justify-between relative z-10">
                            <div className="size-8 rounded-full bg-blue-50 dark:bg-blue-900/20 flex items-center justify-center text-blue-500">
                                <span className="material-symbols-outlined text-[18px]">trending_up</span>
                            </div>
                        </div>
                        <p className="text-text-sub-light dark:text-text-sub-dark text-xs font-medium mt-2 relative z-10">{t('sales.volume')}</p>
                        <p className="text-2xl font-bold tracking-tight relative z-10">{totalItemsSold} u.</p>
                    </div>
                </div>

                {/* Revenue Chart Section */}
                <div className="px-4 mb-6">
                    <div className="flex items-center justify-between mb-3 px-1">
                        <div>
                            <h2 className="text-base font-bold">{t('sales.revenueTime')}</h2>
                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{t('sales.growthHistory')}</p>
                        </div>
                        <div className="flex bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-full p-0.5">
                            <button
                                onClick={() => setChartTimeFilter('7days')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${chartTimeFilter === '7days' ? 'bg-primary text-white shadow-sm' : 'text-text-sub-light dark:text-text-sub-dark'}`}
                            >
                                7D
                            </button>
                            <button
                                onClick={() => setChartTimeFilter('30days')}
                                className={`px-3 py-1 rounded-full text-xs font-bold transition-all ${chartTimeFilter === '30days' ? 'bg-primary text-white shadow-sm' : 'text-text-sub-light dark:text-text-sub-dark'}`}
                            >
                                30D
                            </button>
                        </div>
                    </div>
                    <div className="rounded-2xl p-5 bg-surface-light dark:bg-surface-dark shadow-sm border border-border-light dark:border-white/5 w-full overflow-hidden">
                        <div className="h-52 w-full" style={{ minWidth: 0, minHeight: 0 }}>
                            {chartData.some(d => d.revenue > 0) ? (
                                <ResponsiveContainer width="99%" height="100%">
                                    <AreaChart data={chartData} margin={{ top: 10, right: 5, left: -20, bottom: 0 }}>
                                        <defs>
                                            <linearGradient id="colorVentasSales" x1="0" y1="0" x2="0" y2="1">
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
                                            interval={chartTimeFilter === '30days' ? 4 : 0}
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
                                            fill="url(#colorVentasSales)"
                                            dot={false}
                                            activeDot={{ r: 5, stroke: '#ee6c2b', strokeWidth: 2, fill: '#fff' }}
                                        />
                                    </AreaChart>
                                </ResponsiveContainer>
                            ) : (
                                <div className="h-full w-full flex items-center justify-center text-text-sub-light dark:text-text-sub-dark text-sm font-medium">
                                    {t('sales.noData')}
                                </div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Top Selling Dishes Map */}
                <div className="px-4 mb-6">
                    <div className="flex flex-col rounded-xl bg-surface-light dark:bg-surface-dark p-5 shadow-sm border border-border-light dark:border-white/5">
                        <h2 className="text-base font-bold mb-6">{t('sales.topSellers')}</h2>
                        <div className="flex flex-col gap-4">
                            {topSellers.length > 0 ? (
                                topSellers.map((item, index) => {
                                    const colors = ['bg-[#ee6c2b]', 'bg-[#f4a261]', 'bg-[#2a9d8f]'];
                                    const dotColor = colors[index % colors.length];
                                    return (
                                        <div key={index} className="flex items-center justify-between w-full">
                                            <div className="flex items-center gap-3">
                                                <span className={`size-3 rounded-full ${dotColor}`}></span>
                                                <span className="text-sm font-medium">{item.name}</span>
                                            </div>
                                            <span className="text-sm font-bold">{item.count} {t('sales.soldCount')}</span>
                                        </div>
                                    )
                                })
                            ) : (
                                <div className="text-text-sub-light dark:text-text-sub-dark text-sm font-medium text-center">{t('sales.topSellersEmpty')}</div>
                            )}
                        </div>
                    </div>
                </div>

                {/* Recent Transactions List */}
                <div className="px-4 mb-20">
                    <div className="bg-surface-light dark:bg-surface-dark rounded-xl p-5 shadow-sm border border-border-light dark:border-white/5">
                        <div className="flex items-center justify-between mb-5">
                            <h2 className="text-base font-bold flex items-center gap-2">
                                <span className="material-symbols-outlined text-primary text-[20px]">receipt_long</span>
                                {t('sales.transactionList')}
                            </h2>
                        </div>

                        {loading ? (
                            <div className="flex justify-center p-6">
                                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                            </div>
                        ) : filteredSales.length === 0 ? (
                            <div className="text-center p-6 text-text-sub-light dark:text-text-sub-dark font-medium text-sm">
                                {t('sales.noSales')}
                            </div>
                        ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                {filteredSales.slice(0, 50).map((sale) => {
                                    const date = toDate(sale.timestamp);
                                    const timeString = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
                                    const dateString = date.toLocaleDateString([], { month: 'short', day: 'numeric', year: 'numeric' });

                                    // Summarize items for subtitle
                                    const itemsSummary = sale.items.map(i => `${i.quantity}x ${i.name}`).join(', ');

                                    return (
                                        <div key={sale.id} className="flex justify-between items-center group cursor-pointer border-b border-border-light dark:border-white/5 pb-4 last:border-0 last:pb-0">
                                            <div className="flex items-center gap-3 overflow-hidden">
                                                <div className="size-12 rounded-xl bg-background-light dark:bg-background-dark border border-border-light dark:border-white/5 flex items-center justify-center text-text-sub-light dark:text-text-sub-dark shrink-0 group-hover:bg-primary/10 group-hover:text-primary transition-colors">
                                                    <span className="material-symbols-outlined text-[20px]">receipt</span>
                                                </div>
                                                <div className="min-w-0 pr-2">
                                                    <p className="text-sm font-bold truncate">{t('sales.salePrefix')} #{sale.id.slice(-4).toUpperCase()}</p>
                                                    <p className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark truncate">{itemsSummary}</p>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end shrink-0">
                                                <p className="text-sm font-black">${sale.amount.toFixed(2)}</p>
                                                <p className="text-[10px] font-bold text-text-sub-light dark:text-text-sub-dark mt-0.5">{dateString} {timeString}</p>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {filteredSales.length > 50 && (
                            <div className="mt-6 text-center text-xs text-text-sub-light dark:text-text-sub-dark">
                                Mostrando 50 de {filteredSales.length} ventas. Exporta el PDF para ver el detalle completo.
                            </div>
                        )}
                    </div>
                </div>

            </main>

            {/* Payment feedback banner */}
            {paymentMsg && (
                <div className={`fixed top-20 left-4 right-4 z-[70] rounded-2xl px-4 py-3 shadow-lg flex items-center gap-3 animate-fade-in ${
                    paymentMsg.ok
                        ? 'bg-green-500 text-white'
                        : 'bg-red-500 text-white'
                }`}>
                    <span className="material-symbols-outlined text-[20px]">{paymentMsg.ok ? 'check_circle' : 'error'}</span>
                    <p className="font-bold text-sm flex-1">{paymentMsg.text}</p>
                </div>
            )}

            {/* Confirm Payment Modal */}
            {confirmingPaymentId && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
                        onClick={() => setConfirmingPaymentId(null)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark rounded-t-3xl z-[60] p-6 pb-safe shadow-2xl">
                        <div className="flex justify-center mb-5">
                            <div className="w-10 h-1.5 bg-slate-200 dark:bg-white/20 rounded-full"></div>
                        </div>
                        <h2 className="text-xl font-black mb-5">{t('sales.confirmPaymentTitle')}</h2>
                        <div className="flex flex-col gap-2 mb-6">
                            {[
                                { key: 'efectivo' as const, label: t('sale.cash'), sub: t('sale.cashSub'), icon: 'payments' },
                                { key: 'transferencia' as const, label: t('sale.transfer'), sub: t('sale.transferSub'), icon: 'account_balance' },
                                { key: 'mercadopago' as const, label: t('sale.mercadopago'), sub: t('sale.mercadopagoSub'), icon: 'qr_code_scanner' },
                            ].map(m => (
                                <button
                                    key={m.key}
                                    onClick={() => setConfirmPaymentMethod(m.key)}
                                    className={`flex items-center p-3 rounded-xl border-2 transition-all text-left ${
                                        confirmPaymentMethod === m.key
                                            ? 'border-primary bg-primary/10'
                                            : 'border-border-light dark:border-border-dark bg-background-light dark:bg-background-dark'
                                    }`}
                                >
                                    <span className={`material-symbols-outlined mr-3 text-[22px] ${confirmPaymentMethod === m.key ? 'text-primary' : 'text-text-sub-light dark:text-text-sub-dark'}`}>
                                        {m.icon}
                                    </span>
                                    <div className="flex-1">
                                        <span className="block text-sm font-bold">{m.label}</span>
                                        <span className="block text-xs text-text-sub-light dark:text-text-sub-dark">{m.sub}</span>
                                    </div>
                                    {confirmPaymentMethod === m.key && (
                                        <div className="w-5 h-5 rounded-full border-[5px] border-primary shrink-0" />
                                    )}
                                </button>
                            ))}
                        </div>
                        {paymentMsg && !paymentMsg.ok && (
                            <p className="text-red-500 text-sm font-semibold text-center mb-2">{paymentMsg.text}</p>
                        )}
                        <button
                            onClick={confirmPayment}
                            className="w-full bg-primary text-white font-black h-14 rounded-2xl shadow-lg shadow-primary/30 text-lg active:scale-[0.98] transition-all"
                        >
                            {t('sales.confirmPayment')}
                        </button>
                    </div>
                </>
            )}
        </div>
    );
}
