import { useState, useEffect, useMemo } from 'react';
import {
    onSnapshot,
    query,
    where,
    Timestamp
} from 'firebase/firestore';
import { userCol } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft, FileDown, ShoppingCart } from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { Order, Product, Ingredient } from '../types';

interface ReportRow {
    ingredientId: string;
    name: string;
    unit: string;
    required: number;
    available: number;
    toPurchase: number;
    cost: number;
}

type PeriodKey = 'this-week' | 'next-week' | 'custom';

function getWeekBounds(offset: 0 | 1): { start: Date; end: Date } {
    const today = new Date();
    const dayOfWeek = today.getDay(); // 0=Sun
    const monday = new Date(today);
    monday.setDate(today.getDate() - ((dayOfWeek + 6) % 7) + offset * 7);
    monday.setHours(0, 0, 0, 0);
    const sunday = new Date(monday);
    sunday.setDate(monday.getDate() + 6);
    sunday.setHours(23, 59, 59, 999);
    return { start: monday, end: sunday };
}

export default function IngredientReport() {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [orders, setOrders] = useState<Order[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [ingredients, setIngredients] = useState<Ingredient[]>([]);
    const [period, setPeriod] = useState<PeriodKey>('this-week');
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [loadedBoundsKey, setLoadedBoundsKey] = useState<string | null>(null);

    // Compute time bounds
    const { startTs, endTs } = useMemo(() => {
        if (period === 'custom') {
            if (!startDate || !endDate) return { startTs: null, endTs: null };
            const s = new Date(startDate + 'T00:00:00');
            const e = new Date(endDate + 'T23:59:59');
            return { startTs: Timestamp.fromDate(s), endTs: Timestamp.fromDate(e) };
        }
        const { start, end } = getWeekBounds(period === 'this-week' ? 0 : 1);
        return { startTs: Timestamp.fromDate(start), endTs: Timestamp.fromDate(end) };
    }, [period, startDate, endDate]);

    // Firestore subscription for orders in period
    useEffect(() => {
        if (!startTs || !endTs) {
            return;
        }
        const boundsKey = `${startTs.toMillis()}_${endTs.toMillis()}`;
        const q = query(
            userCol('orders'),
            where('deliveryDate', '>=', startTs),
            where('deliveryDate', '<=', endTs),
        );
        const unsub = onSnapshot(
            q,
            (snap) => {
                const all = snap.docs.map(d => ({ id: d.id, ...d.data() } as Order));
                setOrders(all.filter(o => o.status !== 'delivered'));
                setLoadedBoundsKey(boundsKey);
            },
            (error) => {
                console.error("Error loading orders for report:", error);
                setLoadedBoundsKey(boundsKey);
            }
        );
        return () => unsub();
    }, [startTs, endTs]);

    const currentBoundsKey = startTs && endTs ? `${startTs.toMillis()}_${endTs.toMillis()}` : null;
    const isCustomIncomplete = period === 'custom' && (!startDate || !endDate);
    const isLoading = !isCustomIncomplete && currentBoundsKey !== loadedBoundsKey;
    const activeOrders = useMemo(() => (isCustomIncomplete ? [] : orders), [isCustomIncomplete, orders]);

    // Products and ingredients (static snapshots)
    useEffect(() => {
        const unsubP = onSnapshot(
            userCol('products'),
            (snap) => {
                setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
            },
            (error) => console.error("Error loading products for report:", error)
        );
        const unsubI = onSnapshot(
            userCol('ingredients'),
            (snap) => {
                setIngredients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Ingredient)));
            },
            (error) => console.error("Error loading ingredients for report:", error)
        );
        return () => { unsubP(); unsubI(); };
    }, []);

    // Calculate report
    const report = useMemo((): ReportRow[] => {
        const needed: Record<string, ReportRow> = {};

        activeOrders.forEach(order => {
            order.items.forEach(item => {
                const product = item.productId
                    ? products.find(p => p.id === item.productId)
                    : products.find(p => p.name.toLowerCase() === item.name.toLowerCase());
                if (!product?.recipe?.length) return;

                const yieldBase = product.recipeYield || 1;
                product.recipe.forEach(ri => {
                    const ing = ingredients.find(i => i.id === ri.ingredientId);
                    if (!ing) return;
                    const required = (ri.quantity / yieldBase) * item.quantity;
                    if (!needed[ri.ingredientId]) {
                        needed[ri.ingredientId] = {
                            ingredientId: ri.ingredientId,
                            name: ing.name,
                            unit: ing.unit,
                            required: 0,
                            available: ing.stock || 0,
                            toPurchase: 0,
                            cost: ing.cost,
                        };
                    }
                    needed[ri.ingredientId].required += required;
                });
            });
        });

        // Compute toPurchase
        return Object.values(needed)
            .map(row => ({
                ...row,
                toPurchase: Math.max(0, row.required - row.available),
            }))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [activeOrders, products, ingredients]);

    const periodLabel = (): string => {
        if (period === 'custom') return `${startDate} — ${endDate}`;
        const { start, end } = getWeekBounds(period === 'this-week' ? 0 : 1);
        return `${start.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })} — ${end.toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}`;
    };

    const handleExportPDF = () => {
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.text(t('ingReport.title') + ' — MyBurgers POS', 14, 20);
        doc.setFontSize(11);
        doc.text(`${t('ingReport.period')}: ${periodLabel()}`, 14, 30);
        doc.text(`Generado: ${new Date().toLocaleString('es-AR')}`, 14, 36);
        doc.text(`${activeOrders.length} pedido(s) activos`, 14, 42);

        const tableRows = report.map(row => [
            row.name,
            `${row.required.toFixed(2)} ${row.unit}`,
            `${row.available.toFixed(2)} ${row.unit}`,
            row.toPurchase > 0 ? `${row.toPurchase.toFixed(2)} ${row.unit}` : '—',
            row.toPurchase > 0 ? `$${(row.toPurchase * row.cost).toFixed(2)}` : '—',
        ]);

        autoTable(doc, {
            startY: 50,
            head: [[
                t('ingReport.ingredient'),
                t('ingReport.needed'),
                t('ingReport.available'),
                t('ingReport.toPurchase'),
                'Costo estimado',
            ]],
            body: tableRows,
            theme: 'striped',
            headStyles: { fillColor: [238, 108, 43] },
            styles: { fontSize: 9 },
            didParseCell: (data) => {
                if (data.section === 'body' && data.column.index === 3) {
                    const val = data.cell.raw as string;
                    if (val !== '—') {
                        data.cell.styles.textColor = [220, 38, 38];
                        data.cell.styles.fontStyle = 'bold';
                    }
                }
            }
        });

        doc.save(`compras_${period}_${new Date().toISOString().slice(0, 10)}.pdf`);
    };

    const PERIOD_OPTIONS: { key: PeriodKey; label: string }[] = [
        { key: 'this-week', label: t('ingReport.thisWeek') },
        { key: 'next-week', label: t('ingReport.nextWeek') },
        { key: 'custom', label: t('ingReport.custom') },
    ];

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col">

            {/* Header */}
            <header className="sticky top-0 z-20 flex items-center justify-between px-4 pt-safe pb-4 bg-background-light dark:bg-background-dark border-b border-border-light dark:border-border-dark">
                <div className="flex items-center gap-3">
                    <button
                        onClick={() => navigate(-1)}
                        className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-text-main-light dark:text-text-main-dark"
                    >
                        <ArrowLeft size={22} />
                    </button>
                    <div>
                        <h1 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('ingReport.title')}</h1>
                        <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{periodLabel()}</p>
                    </div>
                </div>
                {report.length > 0 && (
                    <button
                        onClick={handleExportPDF}
                        className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary font-bold text-sm transition-colors hover:bg-primary/15 active:scale-95"
                    >
                        <FileDown size={16} />
                        PDF
                    </button>
                )}
            </header>

            {/* Period selector */}
            <div className="px-4 pt-4 pb-2">
                <div className="flex gap-2">
                    {PERIOD_OPTIONS.map(opt => (
                        <button
                            key={opt.key}
                            onClick={() => setPeriod(opt.key)}
                            className={`flex-1 py-2 rounded-xl text-sm font-bold transition-colors active:scale-95 ${
                                period === opt.key
                                    ? 'bg-primary text-white shadow-sm shadow-primary/30'
                                    : 'bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-text-main-light dark:text-text-main-dark'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>

                {/* Custom date range */}
                {period === 'custom' && (
                    <div className="grid grid-cols-2 gap-3 mt-3">
                        <div>
                            <label className="block text-xs font-bold text-text-sub-light dark:text-text-sub-dark mb-1">{t('ingReport.from')}</label>
                            <input
                                type="date"
                                value={startDate}
                                onChange={e => setStartDate(e.target.value)}
                                className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-2 text-sm text-text-main-light dark:text-text-main-dark outline-none focus:ring-2 focus:ring-primary"
                            />
                        </div>
                        <div>
                            <label className="block text-xs font-bold text-text-sub-light dark:text-text-sub-dark mb-1">{t('ingReport.to')}</label>
                            <input
                                type="date"
                                value={endDate}
                                onChange={e => setEndDate(e.target.value)}
                                className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-2 text-sm text-text-main-light dark:text-text-main-dark outline-none focus:ring-2 focus:ring-primary"
                            />
                        </div>
                    </div>
                )}
            </div>

            {/* Summary chips */}
            {!isLoading && report.length > 0 && (
                <div className="px-4 pb-2 flex gap-2 flex-wrap">
                    <div className="bg-primary/10 text-primary px-3 py-1 rounded-full text-xs font-bold">
                        {activeOrders.length} pedido{activeOrders.length !== 1 ? 's' : ''}
                    </div>
                    <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark px-3 py-1 rounded-full text-xs font-bold text-text-sub-light dark:text-text-sub-dark">
                        {report.length} ingrediente{report.length !== 1 ? 's' : ''}
                    </div>
                    {report.filter(r => r.toPurchase > 0).length > 0 && (
                        <div className="bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1">
                            <ShoppingCart size={12} />
                            {report.filter(r => r.toPurchase > 0).length} a comprar
                        </div>
                    )}
                </div>
            )}

            {/* Main content */}
            <div className="flex-1 overflow-y-auto px-4 pb-10">
                {isLoading ? (
                    <div className="flex justify-center pt-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                    </div>
                ) : period === 'custom' && (!startDate || !endDate) ? (
                    <div className="flex flex-col items-center justify-center pt-20 gap-3 text-text-sub-light dark:text-text-sub-dark">
                        <ShoppingCart size={40} className="opacity-30" />
                        <p className="text-sm">Seleccioná un rango de fechas</p>
                    </div>
                ) : report.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-20 gap-3 text-text-sub-light dark:text-text-sub-dark">
                        <ShoppingCart size={40} className="opacity-30" />
                        <p className="text-sm font-medium text-center">{t('ingReport.noOrders')}</p>
                    </div>
                ) : (
                    <div className="space-y-2 mt-2">
                        {/* Header row */}
                        <div className="grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-1">
                            <span className="text-xs font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">{t('ingReport.ingredient')}</span>
                            <span className="text-xs font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider text-right">{t('ingReport.needed')}</span>
                            <span className="text-xs font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider text-right">{t('ingReport.available')}</span>
                            <span className="text-xs font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider text-right">{t('ingReport.toPurchase')}</span>
                        </div>

                        {report.map(row => {
                            const ok = row.toPurchase === 0;
                            return (
                                <div
                                    key={row.ingredientId}
                                    className={`grid grid-cols-[1fr_auto_auto_auto] gap-2 px-3 py-3 rounded-xl border transition-colors ${
                                        ok
                                            ? 'bg-green-50/60 dark:bg-green-900/10 border-green-200 dark:border-green-800/40'
                                            : 'bg-red-50/60 dark:bg-red-900/10 border-red-200 dark:border-red-800/40'
                                    }`}
                                >
                                    <div>
                                        <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark">{row.name}</p>
                                        {!ok && (
                                            <p className="text-xs text-red-600 dark:text-red-400 mt-0.5">
                                                Faltan {row.toPurchase.toFixed(2)} {row.unit}
                                            </p>
                                        )}
                                    </div>
                                    <span className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark text-right self-center">
                                        {row.required.toFixed(2)}<br />
                                        <span className="text-[10px]">{row.unit}</span>
                                    </span>
                                    <span className={`text-xs font-medium text-right self-center ${ok ? 'text-green-600 dark:text-green-400' : 'text-text-sub-light dark:text-text-sub-dark'}`}>
                                        {row.available.toFixed(2)}<br />
                                        <span className="text-[10px]">{row.unit}</span>
                                    </span>
                                    <span className={`text-xs font-bold text-right self-center ${ok ? 'text-green-600 dark:text-green-400' : 'text-red-600 dark:text-red-400'}`}>
                                        {ok ? '✓' : `${row.toPurchase.toFixed(2)}`}
                                        {!ok && <><br /><span className="text-[10px]">{row.unit}</span></>}
                                    </span>
                                </div>
                            );
                        })}

                        {/* Cost summary */}
                        {report.some(r => r.toPurchase > 0) && (
                            <div className="mt-4 p-4 bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark">
                                <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">Resumen de compras estimado</p>
                                {report.filter(r => r.toPurchase > 0).map(row => (
                                    <div key={row.ingredientId} className="flex justify-between text-xs py-1 border-b border-border-light dark:border-border-dark last:border-0">
                                        <span className="text-text-sub-light dark:text-text-sub-dark">{row.name} ({row.toPurchase.toFixed(2)} {row.unit})</span>
                                        <span className="font-bold text-red-600 dark:text-red-400">${(row.toPurchase * row.cost).toFixed(2)}</span>
                                    </div>
                                ))}
                                <div className="flex justify-between text-sm font-bold mt-2 pt-2 border-t border-border-light dark:border-border-dark">
                                    <span className="text-text-main-light dark:text-text-main-dark">Total estimado</span>
                                    <span className="text-primary">
                                        ${report.filter(r => r.toPurchase > 0).reduce((s, r) => s + r.toPurchase * r.cost, 0).toFixed(2)}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
