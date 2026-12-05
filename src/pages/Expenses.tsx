import { useState, useEffect, useMemo } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import {
    onSnapshot,
    addDoc,
    deleteDoc,
    updateDoc,
    increment,
    serverTimestamp,
    query,
    orderBy
} from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { TrendingDown, Plus, Package, X } from 'lucide-react';
import BackButton from '../components/BackButton';
import { formatCurrency } from '../utils/formatting';
import type { Expense, ExpenseCategory, Ingredient as InventoryItem } from '../types';

const CATEGORIES: ExpenseCategory[] = ['Ingredientes', 'Packaging', 'Servicios', 'Personal', 'Alquiler', 'Otro'];

const CATEGORY_COLORS: Record<ExpenseCategory, string> = {
    Ingredientes: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    Packaging:    'bg-blue-100 dark:bg-blue-900/30 text-blue-700 dark:text-blue-400',
    Servicios:    'bg-purple-100 dark:bg-purple-900/30 text-purple-700 dark:text-purple-400',
    Personal:     'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
    Alquiler:     'bg-red-100 dark:bg-red-900/30 text-red-700 dark:text-red-400',
    Otro:         'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
};

type PeriodFilter = 'thisMonth' | 'lastMonth' | 'all';

function getIsoToday(): string {
    const d = new Date();
    return d.toISOString().slice(0, 10);
}

export default function Expenses() {
    const { t } = useLanguage();

    const [expenses, setExpenses] = useState<Expense[]>([]);
    const [inventoryItems, setInventoryItems] = useState<InventoryItem[]>([]);
    const [loading, setLoading] = useState(true);
    const [period, setPeriod] = useState<PeriodFilter>('thisMonth');
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; id: string }>({ open: false, id: '' });

    const [formData, setFormData] = useState({
        amount: '',
        category: 'Otro' as ExpenseCategory,
        description: '',
        date: getIsoToday(),
    });
    const [stockUpdates, setStockUpdates] = useState<{ id: string; qty: string }[]>([]);

    useEffect(() => {
        const q = query(userCol('expenses'), orderBy('createdAt', 'desc'));
        const unsub = onSnapshot(
            q,
            (snap) => {
                setExpenses(snap.docs.map(d => ({ id: d.id, ...d.data() } as Expense)));
                setLoading(false);
            },
            (error) => {
                console.error("Error loading expenses in Expenses.tsx:", error);
                setLoading(false);
            }
        );
        const unsubInv = onSnapshot(
            userCol('ingredients'),
            (snap) => {
                const items = snap.docs.map(d => ({ id: d.id, ...d.data() } as InventoryItem));
                items.sort((a, b) => a.name.localeCompare(b.name));
                setInventoryItems(items);
            },
            (error) => console.error("Error loading ingredients in Expenses.tsx:", error)
        );
        return () => { unsub(); unsubInv(); };
    }, []);

    const filteredExpenses = useMemo(() => {
        const now = new Date();
        return expenses.filter(e => {
            if (period === 'all') return true;
            const eDate = new Date(e.date + 'T00:00:00');
            if (period === 'thisMonth') {
                return eDate.getFullYear() === now.getFullYear() && eDate.getMonth() === now.getMonth();
            }
            // lastMonth
            const last = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            return eDate.getFullYear() === last.getFullYear() && eDate.getMonth() === last.getMonth();
        });
    }, [expenses, period]);

    // Group by category
    const grouped = useMemo(() => {
        const map = new Map<ExpenseCategory, Expense[]>();
        for (const cat of CATEGORIES) map.set(cat, []);
        filteredExpenses.forEach(e => {
            const list = map.get(e.category);
            if (list) list.push(e);
        });
        // remove empty categories
        const result: { cat: ExpenseCategory; items: Expense[]; subtotal: number }[] = [];
        map.forEach((items, cat) => {
            if (items.length > 0) {
                result.push({ cat, items, subtotal: items.reduce((s, i) => s + i.amount, 0) });
            }
        });
        return result;
    }, [filteredExpenses]);

    const totalExpenses = useMemo(() => filteredExpenses.reduce((s, e) => s + e.amount, 0), [filteredExpenses]);

    const openForm = () => {
        setFormData({ amount: '', category: 'Otro', description: '', date: getIsoToday() });
        setStockUpdates([{ id: '', qty: '' }]);
        setIsFormOpen(true);
    };

    const stockCategories: ExpenseCategory[] = ['Ingredientes', 'Packaging'];
    const showStockSection = stockCategories.includes(formData.category);

    const filteredInventory = inventoryItems;

    const handleSave = async () => {
        if (!formData.amount || !formData.date) return;
        setIsSaving(true);
        try {
            await addDoc(userCol('expenses'), {
                amount: parseFloat(formData.amount),
                category: formData.category,
                description: formData.description.trim(),
                date: formData.date,
                createdAt: serverTimestamp(),
            });
            // Update stock for all linked inventory items
            if (showStockSection && stockUpdates.length > 0) {
                const promises = stockUpdates
                    .filter(item => item.id && item.qty && parseFloat(item.qty) > 0)
                    .map(item =>
                        updateDoc(userDoc('ingredients', item.id), {
                            stock: increment(parseFloat(item.qty))
                        })
                    );
                if (promises.length > 0) {
                    try {
                        await Promise.all(promises);
                    } catch (e) {
                        console.warn('Stock update failed:', e);
                    }
                }
            }
            setIsFormOpen(false);
        } catch (e) {
            console.error(e);
        } finally {
            setIsSaving(false);
        }
    };

    const confirmDeleteExpense = async () => {
        await deleteDoc(userDoc('expenses', confirmDelete.id));
        setConfirmDelete({ open: false, id: '' });
    };

    const periodOptions: { key: PeriodFilter; label: string }[] = [
        { key: 'thisMonth', label: t('expenses.thisMonth') },
        { key: 'lastMonth', label: t('expenses.lastMonth') },
        { key: 'all', label: t('expenses.all') },
    ];

    const { requestClose, dialog: discardDialog } = useUnsavedChanges(isFormOpen, { formData, stockUpdates }, () => setIsFormOpen(false));

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col relative overflow-x-hidden pb-safe">

            {/* Header */}
            <header className="flex items-center justify-between p-4 pt-safe pb-2 bg-background-light dark:bg-background-dark z-10 sticky top-0">
                <div className="flex items-center gap-2">
                    <BackButton className="-ml-2" />
                    <TrendingDown size={22} className="text-red-500" />
                    <h2 className="text-xl font-bold leading-tight tracking-tight text-text-main-light dark:text-text-main-dark">
                        {t('expenses.title')}
                    </h2>
                </div>
                {/* Total del período */}
                <div className="text-right">
                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{t('expenses.total')}</p>
                    <p className="text-base font-bold text-red-500">{formatCurrency(totalExpenses)}</p>
                </div>
            </header>

            {/* Period Filter Chips */}
            <div className="px-4 py-3 flex gap-2">
                {periodOptions.map(opt => (
                    <button
                        key={opt.key}
                        onClick={() => setPeriod(opt.key)}
                        className={`px-4 py-2 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 ${period === opt.key
                            ? 'bg-primary text-white shadow-sm shadow-primary/20'
                            : 'bg-surface-light dark:bg-surface-dark text-text-sub-light dark:text-text-sub-dark border border-border-light dark:border-border-dark hover:border-primary/50'
                            }`}
                    >
                        {opt.label}
                    </button>
                ))}
            </div>

            {/* Expense List */}
            <main className="flex-1 overflow-y-auto pb-32 px-4 space-y-4 pt-2 md:grid md:grid-cols-2 md:gap-4 md:space-y-0 md:items-start md:content-start md:[&>*:only-child]:col-span-2">
                {loading ? (
                    <div className="flex justify-center p-10">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                    </div>
                ) : grouped.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-16 text-text-sub-light dark:text-text-sub-dark gap-3">
                        <TrendingDown size={48} className="opacity-30" />
                        <p className="font-medium text-sm">{t('expenses.noExpenses')}</p>
                        <button onClick={openForm} className="text-primary font-bold text-sm">{t('expenses.newExpense')}</button>
                    </div>
                ) : (
                    grouped.map(({ cat, items, subtotal }) => (
                        <div key={cat} className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark overflow-hidden">
                            {/* Category header */}
                            <div className="flex items-center justify-between px-4 py-3 border-b border-border-light dark:border-border-dark">
                                <span className={`text-xs font-bold px-3 py-1 rounded-full ${CATEGORY_COLORS[cat]}`}>
                                    {t(`expenses.cat.${cat}`)}
                                </span>
                                <span className="text-sm font-bold text-red-500">−{formatCurrency(subtotal)}</span>
                            </div>
                            {/* Items */}
                            <div className="divide-y divide-border-light dark:divide-border-dark">
                                {items.map(exp => (
                                    <div key={exp.id} className="flex items-center gap-3 px-4 py-3">
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-semibold text-text-main-light dark:text-text-main-dark truncate">
                                                {exp.description || t(`expenses.cat.${exp.category}`)}
                                            </p>
                                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">
                                                {new Date(exp.date + 'T00:00:00').toLocaleDateString('es-AR', { day: 'numeric', month: 'short' })}
                                            </p>
                                        </div>
                                        <span className="text-base font-bold text-text-main-light dark:text-text-main-dark shrink-0">
                                            {formatCurrency(exp.amount)}
                                        </span>
                                        <button
                                            onClick={() => setConfirmDelete({ open: true, id: exp.id })}
                                            className="p-1.5 text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-900/20 rounded-lg transition-colors shrink-0"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">delete</span>
                                        </button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    ))
                )}
            </main>

            {/* FAB */}
            <div className="fixed bottom-24 right-5 z-20">
                <button
                    onClick={openForm}
                    className="flex w-14 h-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30 transition-transform hover:scale-105 active:scale-95"
                >
                    <Plus size={28} />
                </button>
            </div>

            {/* Bottom Sheet Form */}
            {isFormOpen && (
                <>
                    <div className="fixed inset-0 bg-black/60 z-[60]" onClick={requestClose} />
                    <div className="fixed bottom-0 left-0 right-0 z-[70] bg-background-light dark:bg-background-dark rounded-t-3xl shadow-2xl animate-fade-in max-h-[90vh] flex flex-col pb-safe">
                        {/* Drag handle + title (fixed) */}
                        <div className="flex justify-center pt-3 pb-1 shrink-0">
                            <div className="w-10 h-1 rounded-full bg-slate-300 dark:bg-slate-600" />
                        </div>
                        <div className="px-4 pb-2 shrink-0">
                            <h3 className="text-lg font-black text-text-main-light dark:text-text-main-dark">{t('expenses.newExpense')}</h3>
                        </div>

                        {/* Scrollable form fields */}
                        <div className="flex-1 overflow-y-auto px-4 py-2 space-y-4">
                            {/* Amount */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('expenses.amount')}</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-sub-light dark:text-text-sub-dark font-bold">$</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        placeholder="0.00"
                                        value={formData.amount}
                                        onChange={(e) => setFormData({ ...formData, amount: e.target.value })}
                                        className="w-full pl-7 pr-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                    />
                                </div>
                            </div>

                            {/* Category */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('expenses.category')}</label>
                                <div className="flex flex-wrap gap-2">
                                    {CATEGORIES.map(cat => (
                                        <button
                                            key={cat}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, category: cat })}
                                            className={`px-3 py-2 rounded-xl text-xs font-bold transition-all ${formData.category === cat
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-text-sub-light dark:text-text-sub-dark'
                                                }`}
                                        >
                                            {t(`expenses.cat.${cat}`)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Description */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('expenses.description')}</label>
                                <input
                                    type="text"
                                    placeholder="Ej: Harina, gas, sueldos..."
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                    className="w-full px-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                />
                            </div>

                            {/* Date */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('expenses.date')}</label>
                                <input
                                    type="date"
                                    value={formData.date}
                                    onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                                    className="w-full px-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                />
                            </div>

                            {/* Stock update — only for Ingredientes / Packaging */}
                            {showStockSection && filteredInventory.length > 0 && (
                                <div className="bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl p-3 space-y-3">
                                    <div className="flex items-center gap-2">
                                        <Package size={15} className="text-primary" />
                                        <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark">
                                            {t('expenses.updateStock') || '¿Sumar al stock? (opcional)'}
                                        </p>
                                    </div>

                                    {stockUpdates.map((item, idx) => (
                                        <div key={idx} className="flex gap-2 items-start">
                                            <div className="flex-1 space-y-2">
                                                <select
                                                    value={item.id}
                                                    onChange={(e) => {
                                                        const next = [...stockUpdates];
                                                        next[idx] = { ...next[idx], id: e.target.value };
                                                        setStockUpdates(next);
                                                    }}
                                                    className="w-full px-3 py-3 bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                                >
                                                    <option value="">{t('expenses.selectItem') || '— Sin actualizar stock —'}</option>
                                                    {filteredInventory.map(i => (
                                                        <option key={i.id} value={i.id}>{i.name} ({i.unit})</option>
                                                    ))}
                                                </select>
                                                {item.id && (
                                                    <input
                                                        type="number"
                                                        min="0"
                                                        step="any"
                                                        placeholder={`Cantidad (${filteredInventory.find(i => i.id === item.id)?.unit || ''})`}
                                                        value={item.qty}
                                                        onChange={(e) => {
                                                            const next = [...stockUpdates];
                                                            next[idx] = { ...next[idx], qty: e.target.value };
                                                            setStockUpdates(next);
                                                        }}
                                                        className="w-full px-4 py-3 bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-sm"
                                                    />
                                                )}
                                            </div>
                                            {stockUpdates.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => setStockUpdates(stockUpdates.filter((_, i) => i !== idx))}
                                                    className="p-2 text-slate-400 hover:text-red-500 mt-1 shrink-0"
                                                >
                                                    <X size={16} />
                                                </button>
                                            )}
                                        </div>
                                    ))}

                                    <button
                                        type="button"
                                        onClick={() => setStockUpdates([...stockUpdates, { id: '', qty: '' }])}
                                        className="text-primary text-xs font-bold flex items-center gap-1"
                                    >
                                        <Plus size={14} /> Añadir otro producto
                                    </button>
                                </div>
                            )}
                        </div>

                        {/* Save button (always visible) */}
                        <div className="p-4 border-t border-border-light dark:border-border-dark shrink-0 mb-4 bg-background-light dark:bg-background-dark">
                            <button
                                onClick={handleSave}
                                disabled={isSaving || !formData.amount}
                                className="w-full bg-primary text-white font-bold text-base py-4 rounded-2xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 hover:bg-orange-600 disabled:opacity-60"
                            >
                                {isSaving ? (
                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                                ) : (
                                    <>
                                        <span className="material-symbols-outlined">check</span>
                                        {t('inv.save')}
                                    </>
                                )}
                            </button>
                        </div>
                    </div>
                </>
            )}

            <ConfirmDialog
                open={confirmDelete.open}
                title={t('expenses.deleteConfirm')}
                onConfirm={confirmDeleteExpense}
                onCancel={() => setConfirmDelete({ open: false, id: '' })}
            />
            {discardDialog}
        </div>
    );
}
