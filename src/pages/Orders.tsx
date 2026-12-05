import { useState, useEffect, useMemo } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import {
    onSnapshot,
    addDoc,
    updateDoc,
    orderBy,
    query,
    serverTimestamp,
    Timestamp
} from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { ClipboardList, Plus, X, Trash2, ShoppingCart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { toDate } from '../utils/formatting';
import type { Order, OrderItem, Client, Product } from '../types';

const STATUS_COLORS: Record<string, string> = {
    pending: 'bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400',
    ready: 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400',
    delivered: 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400',
};

function toDateOnly(ts: Timestamp | null): Date | null {
    if (!ts) return null;
    const d = toDate(ts);
    d.setHours(0, 0, 0, 0);
    return d;
}

function formatDeliveryDate(ts: Timestamp): string {
    const d = toDate(ts);
    return d.toLocaleDateString('es-AR', { weekday: 'short', day: 'numeric', month: 'short' });
}

export default function Orders() {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [orders, setOrders] = useState<Order[]>([]);
    const [clients, setClients] = useState<Client[]>([]);
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [isSaving, setIsSaving] = useState(false);

    // Form state
    const [clientNameInput, setClientNameInput] = useState('');
    const [clientPhone, setClientPhone] = useState('');
    const [deliveryDate, setDeliveryDate] = useState('');
    const [deposit, setDeposit] = useState('');
    const [notes, setNotes] = useState('');
    const [formItems, setFormItems] = useState<OrderItem[]>([]);
    const [addingItem, setAddingItem] = useState(false);
    const [newItemName, setNewItemName] = useState('');
    const [newItemQty, setNewItemQty] = useState('1');
    const [newItemPrice, setNewItemPrice] = useState('');
    const [formError, setFormError] = useState<string | null>(null);

    // Confirm dialogs
    const [confirmReady, setConfirmReady] = useState<{ open: boolean; orderId: string }>({ open: false, orderId: '' });
    const [confirmDelivered, setConfirmDelivered] = useState<{ open: boolean; orderId: string }>({ open: false, orderId: '' });

    useEffect(() => {
        const q = query(userCol('orders'), orderBy('deliveryDate', 'asc'));
        const unsubOrders = onSnapshot(
            q,
            (snap) => {
                setOrders(snap.docs.map(d => ({ id: d.id, ...d.data() } as Order)));
                setLoading(false);
            },
            (error) => {
                console.error("Error loading orders in Orders.tsx:", error);
                setLoading(false);
            }
        );
        const unsubClients = onSnapshot(
            userCol('clients'),
            (snap) => {
                setClients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Client)));
            },
            (error) => console.error("Error loading clients in Orders.tsx:", error)
        );
        const unsubProducts = onSnapshot(
            userCol('products'),
            (snap) => {
                setProducts(snap.docs.map(d => ({ id: d.id, ...d.data() } as Product)));
            },
            (error) => console.error("Error loading products in Orders.tsx:", error)
        );
        return () => { unsubOrders(); unsubClients(); unsubProducts(); };
    }, []);

    // Group orders by urgency
    const { overdue, today, upcoming } = useMemo(() => {
        const now = new Date();
        now.setHours(0, 0, 0, 0);
        const tomorrow = new Date(now); tomorrow.setDate(tomorrow.getDate() + 1);

        const overdue: Order[] = [];
        const today: Order[] = [];
        const upcoming: Order[] = [];

        for (const o of orders) {
            if (o.status === 'delivered') continue;
            const d = toDateOnly(o.deliveryDate);
            if (!d) { upcoming.push(o); continue; }
            if (d < now) overdue.push(o);
            else if (d.getTime() === now.getTime()) today.push(o);
            else upcoming.push(o);
        }
        // Also include delivered in upcoming (show at bottom)
        const delivered = orders.filter(o => o.status === 'delivered');
        return { overdue, today, upcoming: [...upcoming, ...delivered] };
    }, [orders]);

    const resetForm = () => {
        setClientNameInput('');
        setClientPhone('');
        setDeliveryDate('');
        setDeposit('');
        setNotes('');
        setFormItems([]);
        setAddingItem(false);
        setNewItemName('');
        setNewItemQty('1');
        setNewItemPrice('');
        setFormError(null);
    };

    const openForm = () => { resetForm(); setIsFormOpen(true); };

    const handleAddItem = () => {
        if (!newItemName.trim() || !newItemPrice || isNaN(parseFloat(newItemPrice))) return;
        const qty = parseInt(newItemQty) || 1;
        setFormItems(prev => [...prev, { name: newItemName.trim(), quantity: qty, price: parseFloat(newItemPrice) }]);
        setNewItemName('');
        setNewItemQty('1');
        setNewItemPrice('');
        setAddingItem(false);
    };

    const handleRemoveItem = (idx: number) => {
        setFormItems(prev => prev.filter((_, i) => i !== idx));
    };

    const handleSelectProduct = (productId: string) => {
        const p = products.find(x => x.id === productId);
        if (p) {
            setNewItemName(p.name);
            setNewItemPrice(p.price.toString());
        }
    };

    const handleSave = async () => {
        if (!clientNameInput.trim() || !deliveryDate || formItems.length === 0) {
            setFormError(t('orders.validationError'));
            return;
        }
        setIsSaving(true);
        try {
            const totalAmount = formItems.reduce((sum, i) => sum + i.price * i.quantity, 0);
            await addDoc(userCol('orders'), {
                clientName: clientNameInput.trim(),
                clientPhone: clientPhone.trim(),
                deliveryDate: Timestamp.fromDate(new Date(deliveryDate + 'T12:00:00')),
                items: formItems,
                totalAmount,
                deposit: parseFloat(deposit) || 0,
                status: 'pending',
                notes: notes.trim(),
                createdAt: serverTimestamp(),
            });
            setIsFormOpen(false);
        } catch (e) {
            console.error(e);
        } finally {
            setIsSaving(false);
        }
    };

    const markReady = async () => {
        await updateDoc(userDoc('orders', confirmReady.orderId), { status: 'ready' });
        setConfirmReady({ open: false, orderId: '' });
    };

    const markDelivered = async () => {
        await updateDoc(userDoc('orders', confirmDelivered.orderId), { status: 'delivered' });
        setConfirmDelivered({ open: false, orderId: '' });
    };

    const renderOrderCard = (order: Order) => {
        const balance = order.totalAmount - (order.deposit || 0);
        return (
            <div key={order.id} className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark p-4 shadow-sm space-y-3">
                {/* Top row */}
                <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                        <p className="font-bold text-text-main-light dark:text-text-main-dark truncate">{order.clientName}</p>
                        {order.clientPhone && (
                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{order.clientPhone}</p>
                        )}
                    </div>
                    <span className={`shrink-0 px-2.5 py-0.5 rounded-full text-xs font-bold ${STATUS_COLORS[order.status]}`}>
                        {t(`orders.status.${order.status}`)}
                    </span>
                </div>

                {/* Delivery date */}
                <div className="flex items-center gap-1.5 text-sm text-text-sub-light dark:text-text-sub-dark">
                    <span className="material-symbols-outlined text-[16px]">calendar_today</span>
                    <span className="font-medium">{formatDeliveryDate(order.deliveryDate)}</span>
                </div>

                {/* Items summary */}
                <div className="text-xs text-text-sub-light dark:text-text-sub-dark space-y-0.5">
                    {order.items.slice(0, 3).map((item, i) => (
                        <div key={i} className="flex justify-between">
                            <span>{item.quantity}× {item.name}</span>
                            <span>${(item.price * item.quantity).toFixed(2)}</span>
                        </div>
                    ))}
                    {order.items.length > 3 && (
                        <p className="text-primary text-xs">+{order.items.length - 3} más...</p>
                    )}
                </div>

                {/* Amounts */}
                <div className="bg-background-light dark:bg-background-dark rounded-xl p-3 space-y-1.5">
                    <div className="flex justify-between text-sm">
                        <span className="text-text-sub-light dark:text-text-sub-dark">{t('orders.total')}</span>
                        <span className="font-bold text-text-main-light dark:text-text-main-dark">${order.totalAmount.toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm">
                        <span className="text-text-sub-light dark:text-text-sub-dark">{t('orders.deposit')}</span>
                        <span className="font-medium text-green-600 dark:text-green-400">${(order.deposit || 0).toFixed(2)}</span>
                    </div>
                    <div className="flex justify-between text-sm border-t border-border-light dark:border-border-dark pt-1.5 mt-1">
                        <span className="font-bold text-text-main-light dark:text-text-main-dark">{t('orders.balance')}</span>
                        <span className="font-bold text-primary">${balance.toFixed(2)}</span>
                    </div>
                </div>

                {order.notes && (
                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark italic">"{order.notes}"</p>
                )}

                {/* Action buttons */}
                {order.status === 'pending' && (
                    <button
                        onClick={() => setConfirmReady({ open: true, orderId: order.id })}
                        className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white font-bold text-sm transition-colors active:scale-95"
                    >
                        {t('orders.markReady')}
                    </button>
                )}
                {order.status === 'ready' && (
                    <button
                        onClick={() => setConfirmDelivered({ open: true, orderId: order.id })}
                        className="w-full py-2.5 rounded-xl bg-primary hover:bg-primary/90 text-white font-bold text-sm transition-colors active:scale-95"
                    >
                        {t('orders.markDelivered')}
                    </button>
                )}
            </div>
        );
    };

    const renderGroup = (label: string, color: string, items: Order[]) => {
        if (items.length === 0) return null;
        return (
            <div className="mb-6">
                <div className="flex items-center gap-2 px-4 mb-3">
                    <span className={`w-2.5 h-2.5 rounded-full ${color}`} />
                    <h2 className="text-sm font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">{label}</h2>
                    <span className="text-xs font-bold bg-border-light dark:bg-border-dark text-text-sub-light dark:text-text-sub-dark px-2 py-0.5 rounded-full">{items.length}</span>
                </div>
                <div className="px-4 grid grid-cols-1 md:grid-cols-2 gap-3">
                    {items.map(renderOrderCard)}
                </div>
            </div>
        );
    };

    const totalOrders = overdue.length + today.length + upcoming.length;

    const { requestClose, dialog: discardDialog } = useUnsavedChanges(isFormOpen, { clientNameInput, clientPhone, deliveryDate, deposit, notes, formItems, newItemName, newItemQty, newItemPrice }, () => setIsFormOpen(false));

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col">

            {/* Header */}
            <header className="sticky top-0 z-20 flex items-center justify-between px-4 pt-safe pb-4 bg-background-light dark:bg-background-dark">
                <div className="flex items-center gap-2">
                    <BackButton className="-ml-2" />
                    <ClipboardList size={22} className="text-primary" />
                    <h1 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">{t('orders.title')}</h1>
                </div>
                <button
                    onClick={() => navigate('/ingredient-report')}
                    className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary hover:bg-primary/15 dark:hover:bg-primary/30 transition-colors text-xs font-bold"
                >
                    <ShoppingCart size={14} />
                    {t('ingReport.purchaseReport')}
                </button>
            </header>

            {/* Content */}
            <div className="flex-1 overflow-y-auto pb-32">
                {loading ? (
                    <div className="flex justify-center pt-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
                    </div>
                ) : totalOrders === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-20 gap-4 text-text-sub-light dark:text-text-sub-dark">
                        <ClipboardList size={48} className="opacity-30" />
                        <p className="font-medium">{t('orders.noOrders')}</p>
                    </div>
                ) : (
                    <>
                        {renderGroup(t('orders.overdue'), 'bg-red-500', overdue)}
                        {renderGroup(t('orders.today'), 'bg-amber-400', today)}
                        {renderGroup(t('orders.upcoming'), 'bg-slate-400', upcoming)}
                    </>
                )}
            </div>

            {/* FAB */}
            <button
                onClick={openForm}
                className="fixed bottom-24 right-5 z-20 flex w-14 h-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30 transition-transform hover:scale-105 active:scale-95"
            >
                <Plus size={28} />
            </button>

            {/* New Order Bottom Sheet */}
            {isFormOpen && (
                <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-end animate-fade-in">
                    <div className="relative w-full md:max-w-xl md:mx-auto bg-surface-light dark:bg-surface-dark rounded-t-3xl shadow-2xl max-h-[92vh] flex flex-col animate-slide-up">
                        {/* Drag handle */}
                        <div className="w-10 h-1 bg-border-light dark:bg-border-dark rounded-full mx-auto mt-3 shrink-0" />

                        {/* Sheet header */}
                        <div className="flex items-center justify-between px-5 py-3 shrink-0">
                            <h2 className="text-lg font-bold text-text-main-light dark:text-text-main-dark">{t('orders.newOrder')}</h2>
                            <button onClick={requestClose} className="p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors">
                                <X size={20} className="text-text-sub-light dark:text-text-sub-dark" />
                            </button>
                        </div>

                        {/* Scrollable form body */}
                        <div className="flex-1 overflow-y-auto px-5 pb-6 space-y-4">
                            {/* Client name */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.client')}</label>
                                {clients.length > 0 ? (
                                    <div className="space-y-2">
                                        <select
                                            className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                            value=""
                                            onChange={(e) => {
                                                const c = clients.find(x => x.id === e.target.value);
                                                if (c) { setClientNameInput(c.name); setClientPhone(c.phone || ''); }
                                            }}
                                        >
                                            <option value="">— Seleccionar cliente —</option>
                                            {clients.map(c => (
                                                <option key={c.id} value={c.id}>{c.name}</option>
                                            ))}
                                        </select>
                                        <input
                                            type="text"
                                            placeholder={t('orders.client')}
                                            value={clientNameInput}
                                            onChange={(e) => setClientNameInput(e.target.value)}
                                            className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary placeholder-text-sub-light dark:placeholder-text-sub-dark"
                                        />
                                    </div>
                                ) : (
                                    <input
                                        type="text"
                                        placeholder={t('orders.client')}
                                        value={clientNameInput}
                                        onChange={(e) => setClientNameInput(e.target.value)}
                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary placeholder-text-sub-light dark:placeholder-text-sub-dark"
                                    />
                                )}
                            </div>

                            {/* Phone */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.phone')}</label>
                                <input
                                    type="tel"
                                    placeholder="11 1234-5678"
                                    value={clientPhone}
                                    onChange={(e) => setClientPhone(e.target.value)}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary placeholder-text-sub-light dark:placeholder-text-sub-dark"
                                />
                            </div>

                            {/* Delivery date */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.deliveryDate')}</label>
                                <input
                                    type="date"
                                    value={deliveryDate}
                                    onChange={(e) => setDeliveryDate(e.target.value)}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                            </div>

                            {/* Items */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.items')}</label>
                                {formItems.length > 0 && (
                                    <div className="space-y-2 mb-3">
                                        {formItems.map((item, i) => (
                                            <div key={i} className="flex items-center justify-between bg-background-light dark:bg-background-dark rounded-xl px-3 py-2.5 border border-border-light dark:border-border-dark">
                                                <div className="min-w-0">
                                                    <p className="text-sm font-semibold text-text-main-light dark:text-text-main-dark truncate">{item.quantity}× {item.name}</p>
                                                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark">${(item.price * item.quantity).toFixed(2)}</p>
                                                </div>
                                                <button onClick={() => handleRemoveItem(i)} className="shrink-0 text-text-sub-light dark:text-text-sub-dark hover:text-red-500 ml-2">
                                                    <Trash2 size={16} />
                                                </button>
                                            </div>
                                        ))}
                                    </div>
                                )}

                                {addingItem ? (
                                    <div className="bg-background-light dark:bg-background-dark border border-primary/30 rounded-xl p-3 space-y-2">
                                        {products.length > 0 && (
                                            <select
                                                className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                                value=""
                                                onChange={(e) => handleSelectProduct(e.target.value)}
                                            >
                                                <option value="">— Producto del menú —</option>
                                                {products.map(p => (
                                                    <option key={p.id} value={p.id}>{p.name} (${p.price})</option>
                                                ))}
                                            </select>
                                        )}
                                        <input
                                            type="text"
                                            placeholder={t('orders.itemName')}
                                            value={newItemName}
                                            onChange={(e) => setNewItemName(e.target.value)}
                                            className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary placeholder-text-sub-light dark:placeholder-text-sub-dark"
                                        />
                                        <div className="flex gap-2">
                                            <input
                                                type="number"
                                                min="1"
                                                placeholder={t('orders.itemQty')}
                                                value={newItemQty}
                                                onChange={(e) => setNewItemQty(e.target.value)}
                                                className="w-20 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                            />
                                            <div className="relative flex-1">
                                                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark font-bold text-sm">$</span>
                                                <input
                                                    type="number"
                                                    step="any"
                                                    placeholder={t('orders.itemPrice')}
                                                    value={newItemPrice}
                                                    onChange={(e) => setNewItemPrice(e.target.value)}
                                                    className="w-full pl-7 pr-3 py-2 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-lg text-sm text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                                />
                                            </div>
                                        </div>
                                        <div className="flex gap-2">
                                            <button
                                                onClick={handleAddItem}
                                                className="flex-1 bg-primary text-white font-bold text-sm py-2 rounded-lg active:scale-95 transition-transform"
                                            >
                                                + {t('orders.addItem')}
                                            </button>
                                            <button
                                                onClick={() => setAddingItem(false)}
                                                className="px-4 text-text-sub-light dark:text-text-sub-dark text-sm font-medium hover:text-text-main-light dark:hover:text-text-main-dark"
                                            >
                                                {t('orders.cancel')}
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => setAddingItem(true)}
                                        className="w-full py-2.5 border-2 border-dashed border-primary/30 hover:border-primary text-primary rounded-xl flex items-center justify-center gap-2 text-sm font-medium transition-all"
                                    >
                                        <Plus size={16} />
                                        {t('orders.addItem')}
                                    </button>
                                )}
                            </div>

                            {/* Deposit */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.deposit')}</label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-bold text-text-sub-light dark:text-text-sub-dark">$</span>
                                    <input
                                        type="number"
                                        step="any"
                                        placeholder="0"
                                        value={deposit}
                                        onChange={(e) => setDeposit(e.target.value)}
                                        className="w-full pl-8 pr-4 py-3 bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                    />
                                </div>
                                {/* Total preview */}
                                {formItems.length > 0 && (
                                    <div className="mt-2 flex justify-between text-xs text-text-sub-light dark:text-text-sub-dark px-1">
                                        <span>{t('orders.total')}: <strong className="text-text-main-light dark:text-text-main-dark">${formItems.reduce((s, i) => s + i.price * i.quantity, 0).toFixed(2)}</strong></span>
                                        <span>{t('orders.balance')}: <strong className="text-primary">${Math.max(0, formItems.reduce((s, i) => s + i.price * i.quantity, 0) - (parseFloat(deposit) || 0)).toFixed(2)}</strong></span>
                                    </div>
                                )}
                            </div>

                            {/* Notes */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">{t('orders.notes')}</label>
                                <textarea
                                    rows={2}
                                    placeholder="Sin gluten, sin cebolla..."
                                    value={notes}
                                    onChange={(e) => setNotes(e.target.value)}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary resize-none placeholder-text-sub-light dark:placeholder-text-sub-dark"
                                />
                            </div>

                            {formError && (
                                <p className="text-sm text-red-500 font-medium text-center">{formError}</p>
                            )}

                            {/* Save button */}
                            <button
                                onClick={handleSave}
                                disabled={isSaving}
                                className="w-full bg-primary text-white font-bold text-base py-4 rounded-2xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 hover:bg-orange-600 disabled:opacity-70"
                            >
                                {isSaving ? (
                                    <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                                ) : t('orders.save')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <ConfirmDialog
                open={confirmReady.open}
                title={t('orders.confirmReadyTitle')}
                confirmLabel={t('orders.markReady')}
                variant="primary"
                onConfirm={markReady}
                onCancel={() => setConfirmReady({ open: false, orderId: '' })}
            />
            <ConfirmDialog
                open={confirmDelivered.open}
                title={t('orders.confirmDelivered')}
                confirmLabel={t('orders.markDelivered')}
                variant="primary"
                onConfirm={markDelivered}
                onCancel={() => setConfirmDelivered({ open: false, orderId: '' })}
            />
            {discardDialog}
        </div>
    );
}
