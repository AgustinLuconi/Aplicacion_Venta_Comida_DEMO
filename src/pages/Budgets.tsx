import { useState, useEffect, useMemo } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import {
    onSnapshot,
    addDoc,
    updateDoc,
    deleteDoc,
    orderBy,
    query,
    serverTimestamp,
    Timestamp
} from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import ConfirmDialog from '../components/ConfirmDialog';
import { FileText, Plus, X, Trash2, ChevronDown } from 'lucide-react';
import { formatDate } from '../utils/formatting';
import type { Budget, BudgetItem, Product } from '../types';

const STATUS_STYLES: Record<Budget['status'], string> = {
    draft: 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400',
    accepted: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    rejected: 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400',
};

export default function Budgets() {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [budgets, setBudgets] = useState<Budget[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);
    const [isConverting, setIsConverting] = useState<string | null>(null);

    // Form state
    const [formState, setFormState] = useState({
        eventName: '',
        clientName: '',
        clientPhone: '',
        eventDate: '',
        notes: '',
        discount: '0',
    });
    const [formItems, setFormItems] = useState<BudgetItem[]>([]);
    const [addingItem, setAddingItem] = useState(false);
    const [selectedProductId, setSelectedProductId] = useState('');
    const [newItemQty, setNewItemQty] = useState('1');
    const [newItemPrice, setNewItemPrice] = useState('');
    const [formError, setFormError] = useState<string | null>(null);

    // Confirm delete
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; id: string }>({ open: false, id: '' });
    // Confirm convert
    const [confirmConvert, setConfirmConvert] = useState<{ open: boolean; id: string }>({ open: false, id: '' });

    useEffect(() => {
        const q = query(userCol('budgets'), orderBy('createdAt', 'desc'));
        const unsubBudgets = onSnapshot(
            q,
            (snap) => {
                setBudgets(snap.docs.map(d => ({ id: d.id, ...d.data() } as Budget)));
                setLoading(false);
            },
            (error) => {
                console.error("Error loading budgets in Budgets.tsx:", error);
                setLoading(false);
            }
        );
        const unsubProducts = onSnapshot(
            userCol('products'),
            (snap) => {
                setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
            },
            (error) => console.error("Error loading products in Budgets.tsx:", error)
        );
        return () => { unsubBudgets(); unsubProducts(); };
    }, []);

    const resetForm = () => {
        setFormState({ eventName: '', clientName: '', clientPhone: '', eventDate: '', notes: '', discount: '0' });
        setFormItems([]);
        setAddingItem(false);
        setSelectedProductId('');
        setNewItemQty('1');
        setNewItemPrice('');
        setFormError(null);
    };

    const openForm = () => { resetForm(); setIsFormOpen(true); };

    const handleSelectProduct = (productId: string) => {
        setSelectedProductId(productId);
        const p = products.find(x => x.id === productId);
        if (p) setNewItemPrice(p.price.toString());
        else setNewItemPrice('');
    };

    const handleAddItem = () => {
        if (!selectedProductId || !newItemPrice || isNaN(parseFloat(newItemPrice))) return;
        const p = products.find(x => x.id === selectedProductId);
        if (!p) return;
        const qty = parseInt(newItemQty) || 1;
        setFormItems(prev => [...prev, {
            productId: p.id,
            productName: p.name,
            quantity: qty,
            unitPrice: parseFloat(newItemPrice),
        }]);
        setSelectedProductId('');
        setNewItemQty('1');
        setNewItemPrice('');
        setAddingItem(false);
    };

    const handleRemoveItem = (idx: number) => {
        setFormItems(prev => prev.filter((_, i) => i !== idx));
    };

    const subtotal = useMemo(
        () => formItems.reduce((s, i) => s + i.unitPrice * i.quantity, 0),
        [formItems]
    );

    const handleSave = async () => {
        if (!formState.eventName.trim() || !formState.clientName.trim() || !formState.eventDate || formItems.length === 0) {
            setFormError(t('budget.validationError'));
            return;
        }
        setIsSaving(true);
        try {
            const discount = parseFloat(formState.discount) || 0;
            await addDoc(userCol('budgets'), {
                eventName: formState.eventName.trim(),
                clientName: formState.clientName.trim(),
                clientPhone: formState.clientPhone.trim(),
                eventDate: Timestamp.fromDate(new Date(formState.eventDate + 'T12:00:00')),
                items: formItems,
                subtotal,
                discount,
                total: subtotal - discount,
                notes: formState.notes.trim(),
                status: 'draft',
                createdAt: serverTimestamp(),
            });
            setIsFormOpen(false);
        } catch (e) {
            console.error(e);
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdateStatus = async (id: string, status: Budget['status']) => {
        await updateDoc(userDoc('budgets', id), { status });
    };

    const handleDelete = async () => {
        await deleteDoc(userDoc('budgets', confirmDelete.id));
        setConfirmDelete({ open: false, id: '' });
    };

    const handleConvert = async () => {
        const budget = budgets.find(b => b.id === confirmConvert.id);
        if (!budget) return;
        setIsConverting(confirmConvert.id);
        setConfirmConvert({ open: false, id: '' });
        try {
            const orderRef = await addDoc(userCol('orders'), {
                clientName: budget.clientName,
                clientPhone: budget.clientPhone || '',
                deliveryDate: budget.eventDate,
                items: budget.items.map(i => ({
                    name: i.productName,
                    quantity: i.quantity,
                    price: i.unitPrice,
                    productId: i.productId,
                })),
                totalAmount: budget.total,
                deposit: 0,
                status: 'pending',
                notes: `Presupuesto: ${budget.eventName}${budget.notes ? '\n' + budget.notes : ''}`,
                createdAt: serverTimestamp(),
            });
            await updateDoc(userDoc('budgets', budget.id), {
                convertedOrderId: orderRef.id,
                status: 'accepted',
            });
            navigate('/orders');
        } catch (e) {
            console.error(e);
        } finally {
            setIsConverting(null);
        }
    };

    const { requestClose, dialog: discardDialog } = useUnsavedChanges(isFormOpen, { formState, formItems, selectedProductId, newItemQty, newItemPrice }, () => setIsFormOpen(false));

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col">

            {/* Header */}
            <header className="sticky top-0 z-20 flex items-center justify-between px-4 pt-safe pb-4 bg-background-light dark:bg-background-dark">
                <div className="flex items-center gap-2">
                    <BackButton className="-ml-2" />
                    <FileText size={22} className="text-violet-500" />
                    <div>
                        <h1 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('budget.title')}</h1>
                        <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{t('budget.subtitle')}</p>
                    </div>
                </div>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-y-auto pb-32 px-4 space-y-3 md:grid md:grid-cols-2 md:gap-3 md:space-y-0 md:items-start md:content-start md:[&>*:only-child]:col-span-2">
                {loading ? (
                    <div className="flex justify-center pt-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                    </div>
                ) : budgets.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-20 gap-4 text-text-sub-light dark:text-text-sub-dark">
                        <FileText size={48} className="opacity-30" />
                        <p className="font-medium">{t('budget.noBudgets')}</p>
                    </div>
                ) : (
                    budgets.map(budget => (
                        <div key={budget.id} className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark p-4 shadow-sm space-y-3">
                            {/* Header row */}
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                    <p className="font-bold text-text-main-light dark:text-text-main-dark truncate">{budget.eventName}</p>
                                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{budget.clientName}</p>
                                </div>
                                <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_STYLES[budget.status]}`}>
                                    {t(`budget.status.${budget.status}`)}
                                </span>
                            </div>

                            {/* Date & total */}
                            <div className="flex items-center justify-between text-sm">
                                <span className="text-text-sub-light dark:text-text-sub-dark">{formatDate(budget.eventDate)}</span>
                                <span className="font-bold text-text-main-light dark:text-text-main-dark">${budget.total.toFixed(2)}</span>
                            </div>

                            {/* Items summary */}
                            {budget.items.length > 0 && (
                                <div className="text-xs text-text-sub-light dark:text-text-sub-dark space-y-0.5">
                                    {budget.items.slice(0, 3).map((item, i) => (
                                        <div key={i} className="flex justify-between">
                                            <span>{item.quantity}× {item.productName}</span>
                                            <span>${(item.unitPrice * item.quantity).toFixed(2)}</span>
                                        </div>
                                    ))}
                                    {budget.items.length > 3 && (
                                        <p className="text-primary text-xs">+{budget.items.length - 3} más...</p>
                                    )}
                                </div>
                            )}

                            {budget.notes ? (
                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark italic">"{budget.notes}"</p>
                            ) : null}

                            {/* Status change + actions */}
                            <div className="flex gap-2 flex-wrap">
                                {budget.status !== 'accepted' && (
                                    <button
                                        onClick={() => handleUpdateStatus(budget.id, 'accepted')}
                                        className="flex-1 min-w-0 py-2 rounded-xl bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400 font-bold text-xs transition-colors active:scale-95"
                                    >
                                        {t('budget.markAccepted')}
                                    </button>
                                )}
                                {budget.status !== 'rejected' && (
                                    <button
                                        onClick={() => handleUpdateStatus(budget.id, 'rejected')}
                                        className="flex-1 min-w-0 py-2 rounded-xl bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400 font-bold text-xs transition-colors active:scale-95"
                                    >
                                        {t('budget.markRejected')}
                                    </button>
                                )}
                                {budget.status !== 'draft' && (
                                    <button
                                        onClick={() => handleUpdateStatus(budget.id, 'draft')}
                                        className="flex-1 min-w-0 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 font-bold text-xs transition-colors active:scale-95"
                                    >
                                        {t('budget.markDraft')}
                                    </button>
                                )}
                            </div>

                            {/* Convert to order (only accepted, not already converted) */}
                            {budget.status === 'accepted' && !budget.convertedOrderId && (
                                <button
                                    onClick={() => setConfirmConvert({ open: true, id: budget.id })}
                                    disabled={isConverting === budget.id}
                                    className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-sm transition-colors active:scale-95 disabled:opacity-60"
                                >
                                    {isConverting === budget.id ? '...' : t('budget.convert')}
                                </button>
                            )}
                            {budget.convertedOrderId && (
                                <button
                                    onClick={() => navigate('/orders')}
                                    className="w-full py-2 rounded-xl bg-green-50 dark:bg-green-900/20 text-green-700 dark:text-green-400 font-bold text-xs transition-colors active:scale-95"
                                >
                                    ✓ Ver pedido generado
                                </button>
                            )}

                            {/* Delete */}
                            <button
                                onClick={() => setConfirmDelete({ open: true, id: budget.id })}
                                className="flex items-center gap-1 text-xs text-red-500 hover:text-red-600 transition-colors"
                            >
                                <Trash2 size={12} /> {t('budget.deleteConfirm').replace('¿', '').replace('?', '')}
                            </button>
                        </div>
                    ))
                )}
            </div>

            {/* FAB */}
            <button
                onClick={openForm}
                className="fixed bottom-24 right-5 z-20 flex w-14 h-14 items-center justify-center rounded-2xl bg-violet-500 text-white shadow-lg shadow-violet-500/30 transition-transform hover:scale-105 active:scale-95"
            >
                <Plus size={28} />
            </button>

            {/* New Budget Bottom Sheet */}
            {isFormOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end animate-fade-in">
                    <div className="relative w-full md:max-w-xl md:mx-auto bg-surface-light dark:bg-surface-dark rounded-t-3xl shadow-2xl max-h-[95vh] flex flex-col animate-slide-up">
                        <div className="w-10 h-1 bg-border-light dark:bg-border-dark rounded-full mx-auto mt-3 shrink-0" />

                        <div className="flex items-center justify-between px-5 py-3 shrink-0">
                            <h2 className="text-lg font-bold text-text-main-light dark:text-text-main-dark">{t('budget.newBudget')}</h2>
                            <button onClick={requestClose} className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
                                <X size={20} className="text-text-sub-light dark:text-text-sub-dark" />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-4">
                            {formError && (
                                <div className="bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 text-sm text-red-600 dark:text-red-400">
                                    {formError}
                                </div>
                            )}

                            {/* Event name */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.eventName')} *</label>
                                <input
                                    type="text"
                                    value={formState.eventName}
                                    onChange={e => setFormState(s => ({ ...s, eventName: e.target.value }))}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none transition-all"
                                    placeholder="Ej: Casamiento García"
                                />
                            </div>

                            {/* Client */}
                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.clientName')} *</label>
                                    <input
                                        type="text"
                                        value={formState.clientName}
                                        onChange={e => setFormState(s => ({ ...s, clientName: e.target.value }))}
                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none transition-all"
                                        placeholder="Nombre"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.clientPhone')}</label>
                                    <input
                                        type="tel"
                                        value={formState.clientPhone}
                                        onChange={e => setFormState(s => ({ ...s, clientPhone: e.target.value }))}
                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none transition-all"
                                        placeholder="Teléfono"
                                    />
                                </div>
                            </div>

                            {/* Event date */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.eventDate')} *</label>
                                <input
                                    type="date"
                                    value={formState.eventDate}
                                    onChange={e => setFormState(s => ({ ...s, eventDate: e.target.value }))}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none transition-all"
                                />
                            </div>

                            {/* Products */}
                            <div>
                                <div className="flex items-center justify-between mb-2">
                                    <label className="text-sm font-bold text-text-main-light dark:text-text-main-dark">{t('orders.items')} *</label>
                                    {!addingItem && (
                                        <button
                                            onClick={() => setAddingItem(true)}
                                            className="text-xs font-bold text-violet-500 flex items-center gap-1"
                                        >
                                            <Plus size={14} /> {t('budget.addProduct')}
                                        </button>
                                    )}
                                </div>

                                {/* Existing items */}
                                {formItems.length > 0 && (
                                    <div className="space-y-1.5 mb-3">
                                        {formItems.map((item, i) => (
                                            <div key={i} className="flex items-center justify-between bg-background-light dark:bg-background-dark rounded-xl px-3 py-2 border border-border-light dark:border-border-dark">
                                                <div className="text-sm text-text-main-light dark:text-text-main-dark min-w-0">
                                                    <span className="font-bold">{item.quantity}× </span>
                                                    <span className="truncate">{item.productName}</span>
                                                </div>
                                                <div className="flex items-center gap-2 shrink-0">
                                                    <span className="text-sm font-bold text-text-main-light dark:text-text-main-dark">${(item.unitPrice * item.quantity).toFixed(2)}</span>
                                                    <button onClick={() => handleRemoveItem(i)} className="text-red-500 p-1">
                                                        <X size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {/* Add item form */}
                                {addingItem && (
                                    <div className="bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl p-3 space-y-3">
                                        <div className="relative">
                                            <select
                                                value={selectedProductId}
                                                onChange={e => handleSelectProduct(e.target.value)}
                                                className="w-full appearance-none bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-2.5 text-text-main-light dark:text-text-main-dark text-sm focus:ring-2 focus:ring-violet-500 outline-none"
                                            >
                                                <option value="">{t('prod.selectProduct')}</option>
                                                {products.map(p => (
                                                    <option key={p.id} value={p.id}>{p.name} — ${p.price.toFixed(2)}</option>
                                                ))}
                                            </select>
                                            <ChevronDown size={16} className="absolute right-3 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark pointer-events-none" />
                                        </div>
                                        <div className="grid grid-cols-2 gap-2">
                                            <div>
                                                <label className="block text-xs font-bold text-text-sub-light dark:text-text-sub-dark mb-1">{t('budget.quantity')}</label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    value={newItemQty}
                                                    onChange={e => setNewItemQty(e.target.value)}
                                                    className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-2 text-text-main-light dark:text-text-main-dark text-sm outline-none focus:ring-2 focus:ring-violet-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-xs font-bold text-text-sub-light dark:text-text-sub-dark mb-1">{t('budget.unitPrice')}</label>
                                                <input
                                                    type="number"
                                                    value={newItemPrice}
                                                    onChange={e => setNewItemPrice(e.target.value)}
                                                    className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-2 text-text-main-light dark:text-text-main-dark text-sm outline-none focus:ring-2 focus:ring-violet-500"
                                                    placeholder="0.00"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={() => setAddingItem(false)}
                                                className="flex-1 py-2 rounded-xl bg-border-light dark:bg-border-dark text-text-sub-light dark:text-text-sub-dark font-bold text-sm transition-colors active:scale-95"
                                            >
                                                {t('orders.cancel')}
                                            </button>
                                            <button
                                                onClick={handleAddItem}
                                                className="flex-1 py-2 rounded-xl bg-violet-500 text-white font-bold text-sm transition-colors active:scale-95"
                                            >
                                                {t('calc.add')}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Discount */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.discount')}</label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">$</span>
                                    <input
                                        type="number"
                                        value={formState.discount}
                                        onChange={e => setFormState(s => ({ ...s, discount: e.target.value }))}
                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl pl-8 pr-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>

                            {/* Totals */}
                            {formItems.length > 0 && (
                                <div className="bg-background-light dark:bg-background-dark rounded-xl p-3 space-y-1.5 border border-border-light dark:border-border-dark">
                                    <div className="flex justify-between text-sm">
                                        <span className="text-text-sub-light dark:text-text-sub-dark">{t('budget.subtotal')}</span>
                                        <span className="font-bold text-text-main-light dark:text-text-main-dark">${subtotal.toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm">
                                        <span className="text-text-sub-light dark:text-text-sub-dark">{t('budget.discount')}</span>
                                        <span className="font-medium text-red-500">-${(parseFloat(formState.discount) || 0).toFixed(2)}</span>
                                    </div>
                                    <div className="flex justify-between text-sm border-t border-border-light dark:border-border-dark pt-1.5 mt-1">
                                        <span className="font-bold text-text-main-light dark:text-text-main-dark">{t('budget.total')}</span>
                                        <span className="font-bold text-violet-600 dark:text-violet-400">${(subtotal - (parseFloat(formState.discount) || 0)).toFixed(2)}</span>
                                    </div>
                                </div>
                            )}

                            {/* Notes */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('budget.notes')}</label>
                                <textarea
                                    value={formState.notes}
                                    onChange={e => setFormState(s => ({ ...s, notes: e.target.value }))}
                                    rows={2}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-violet-500 focus:border-transparent outline-none resize-none placeholder:text-gray-400 text-sm"
                                    placeholder="Detalles adicionales..."
                                />
                            </div>

                            {/* Save button */}
                            <button
                                onClick={handleSave}
                                disabled={isSaving}
                                className="w-full py-3.5 rounded-2xl bg-violet-500 hover:bg-violet-600 text-white font-bold text-base transition-colors active:scale-95 disabled:opacity-60"
                            >
                                {isSaving ? '...' : t('orders.save')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Delete confirm */}
            <ConfirmDialog
                open={confirmDelete.open}
                title={t('budget.deleteConfirm')}
                confirmLabel={t('menu.delete')}
                onConfirm={handleDelete}
                onCancel={() => setConfirmDelete({ open: false, id: '' })}
            />

            {/* Convert confirm */}
            <ConfirmDialog
                open={confirmConvert.open}
                title={t('budget.convertConfirm')}
                confirmLabel={t('budget.convert')}
                onConfirm={handleConvert}
                onCancel={() => setConfirmConvert({ open: false, id: '' })}
            />
            {discardDialog}
        </div>
    );
}
