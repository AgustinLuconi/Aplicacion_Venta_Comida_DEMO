import { X, Banknote, CreditCard, Landmark, ChevronUp, Minus, Plus, ShoppingBag, Clock, CheckCircle2, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { onSnapshot, addDoc, getDoc, updateDoc, increment, serverTimestamp, query, orderBy } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import type { Product, Client, PaymentMethod } from '../types';

const CATEGORIES = ['Todos', 'Burgers', 'Salads', 'Beverages', 'Sides', 'Desserts'] as const;

interface PaymentOption {
    key: PaymentMethod;
    icon: React.ReactNode;
    labelKey: string;
    subKey: string;
    activeBorder: string;
    activeBg: string;
    activeIconBg: string;
    dotBorder: string;
}

export default function NewSale() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [activeCategory, setActiveCategory] = useState<string>('Todos');
    const [cart, setCart] = useState<{ [productId: string]: number }>({});
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [isProcessing, setIsProcessing] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');
    const [toastMsg, setToastMsg] = useState<{ ok: boolean; text: string } | null>(null);

    // Checkout state
    const [isCheckoutOpen, setIsCheckoutOpen] = useState(false);
    const [isCartPreviewOpen, setIsCartPreviewOpen] = useState(false);
    const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('efectivo');

    // Client state
    const [clients, setClients] = useState<Client[]>([]);
    const [selectedClientId, setSelectedClientId] = useState<string>('');
    const selectedClient = clients.find(c => c.id === selectedClientId);

    // Fetch real-time products from Firebase
    useEffect(() => {
        const productsRef = userCol('products');
        const unsubscribe = onSnapshot(
            productsRef,
            (snapshot) => {
                const fetchedProducts = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Product[];
                setProducts(fetchedProducts);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading products in NewSale.tsx:", error);
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, []);

    // Fetch clients
    useEffect(() => {
        const q = query(userCol('clients'), orderBy('name', 'asc'));
        const unsubscribe = onSnapshot(
            q,
            (snapshot) => {
                const fetchedClients = snapshot.docs.map(doc => ({
                    id: doc.id,
                    name: doc.data().name as string,
                })) as Client[];
                setClients(fetchedClients);
            },
            (error) => console.error("Error loading clients in NewSale.tsx:", error)
        );
        return () => unsubscribe();
    }, []);

    // Filter products based on selected category + search
    const filteredProducts = products.filter(p => {
        const matchCategory = activeCategory === 'Todos' || p.category === activeCategory;
        const matchSearch = searchTerm === '' ||
            p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.description ?? '').toLowerCase().includes(searchTerm.toLowerCase());
        return matchCategory && matchSearch;
    });

    // Cart operations
    const updateCart = (productId: string, delta: number) => {
        setCart(prev => {
            const currentQty = prev[productId] || 0;
            const newQty = Math.max(0, currentQty + delta);
            const updated = { ...prev };

            if (newQty === 0) {
                delete updated[productId];
            } else {
                updated[productId] = newQty;
            }

            return updated;
        });
    };

    // Derived state
    const totalItems = Object.values(cart).reduce((sum, qty) => sum + qty, 0);
    const totalPrice = Object.entries(cart).reduce((total, [id, qty]) => {
        const product = products.find(p => p.id === id);
        return total + ((product?.price || 0) * qty);
    }, 0);

    const cartItems = Object.entries(cart).map(([id, quantity]) => {
        const prod = products.find(p => p.id === id);
        return { id, quantity, product: prod };
    }).filter(item => item.product);

    const processSale = async () => {
        if (totalItems === 0) return;
        setIsProcessing(true);

        try {
            const saleItems = Object.entries(cart).map(([id, quantity]) => {
                const prod = products.find(p => p.id === id);
                return {
                    productId: id,
                    name: prod?.name || t('sale.unknown'),
                    price: prod?.price || 0,
                    quantity
                };
            });

            const isPending = paymentMethod === 'pendiente';
            const saleRecord = {
                amount: totalPrice,
                items: saleItems,
                timestamp: serverTimestamp(),
                account: 'Ingresos de Ventas',
                type: 'income',
                paymentMethod,
                status: isPending ? 'pending' : 'completed',
                ...(selectedClient && {
                    clientId: selectedClient.id,
                    clientName: selectedClient.name
                })
            };

            await addDoc(userCol('sales'), saleRecord);

            // Auto-deduct inventory stock
            try {
                for (const [prodId, qty] of Object.entries(cart)) {
                    const prodDoc = await getDoc(userDoc('products', prodId));
                    if (prodDoc.exists()) {
                        const prodData = prodDoc.data();
                        const recipe = prodData.recipe as { ingredientId: string; quantity: number }[] | undefined;
                        const recipeYield = (prodData.recipeYield as number) || 1;

                        if (recipe && recipe.length > 0) {
                            for (const item of recipe) {
                                const deductAmount = (item.quantity / recipeYield) * qty;
                                if (deductAmount > 0) {
                                    try {
                                        await updateDoc(userDoc('ingredients', item.ingredientId), {
                                            stock: increment(-deductAmount)
                                        });
                                    } catch {
                                        // Ingredient might not exist, skip
                                    }
                                }
                            }
                        }

                        // Deduct packaging items from stock
                        const packagingItems = prodData.packagingItems as { ingredientId: string; quantity: number }[] | undefined;
                        if (packagingItems && packagingItems.length > 0) {
                            for (const item of packagingItems) {
                                const deductAmount = (item.quantity / recipeYield) * qty;
                                if (deductAmount > 0) {
                                    try {
                                        await updateDoc(userDoc('ingredients', item.ingredientId), {
                                            stock: increment(-deductAmount)
                                        });
                                    } catch {
                                        // Packaging item might not exist, skip
                                    }
                                }
                            }
                        }
                    }
                }
            } catch (stockError) {
                console.warn('Stock deduction partial/failed:', stockError);
            }

            setCart({});
            setIsCheckoutOpen(false);
            setIsCartPreviewOpen(false);
            setPaymentMethod('efectivo');
            setSelectedClientId('');

            setToastMsg({
                ok: true,
                text: isPending ? t('sale.pendingRegistered') : t('sale.success')
            });
            setTimeout(() => setToastMsg(null), 3500);

        } catch (error) {
            console.error("Error processing sale: ", error);
            setToastMsg({ ok: false, text: t('sale.error') });
            setTimeout(() => setToastMsg(null), 4000);
        } finally {
            setIsProcessing(false);
        }
    };

    const paymentOptions: PaymentOption[] = [
        {
            key: 'efectivo',
            icon: <Banknote size={20} />,
            labelKey: 'sale.cash',
            subKey: 'sale.cashSub',
            activeBorder: 'border-primary',
            activeBg: 'bg-primary/10',
            activeIconBg: 'bg-primary',
            dotBorder: 'border-primary',
        },
        {
            key: 'transferencia',
            icon: <Landmark size={20} />,
            labelKey: 'sale.transfer',
            subKey: 'sale.transferSub',
            activeBorder: 'border-primary',
            activeBg: 'bg-primary/10',
            activeIconBg: 'bg-primary',
            dotBorder: 'border-primary',
        },
        {
            key: 'mercadopago',
            icon: <CreditCard size={20} />,
            labelKey: 'sale.mercadopago',
            subKey: 'sale.mercadopagoSub',
            activeBorder: 'border-sky-500',
            activeBg: 'bg-sky-500/10',
            activeIconBg: 'bg-sky-500',
            dotBorder: 'border-sky-500',
        },
        {
            key: 'pendiente',
            icon: <Clock size={20} />,
            labelKey: 'sale.pending',
            subKey: 'sale.pendingSub',
            activeBorder: 'border-amber-500',
            activeBg: 'bg-amber-500/10',
            activeIconBg: 'bg-amber-500',
            dotBorder: 'border-amber-500',
        },
    ];

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col">

            {/* Notification Toast */}
            {toastMsg && (
                <div className={`fixed top-4 left-4 right-4 z-[90] rounded-2xl px-4 py-3 shadow-xl flex items-center gap-3 animate-fade-in ${
                    toastMsg.ok ? 'bg-green-600 text-white' : 'bg-red-600 text-white'
                }`}>
                    {toastMsg.ok ? <CheckCircle2 size={20} /> : <AlertCircle size={20} />}
                    <p className="font-bold text-sm flex-1">{toastMsg.text}</p>
                </div>
            )}

            {/* Top Navigation */}
            <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm border-b border-border-light dark:border-border-dark px-4 pt-safe pb-3 flex items-center justify-between shadow-sm">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-text-main-light dark:text-text-main-dark flex"
                >
                    <span className="material-symbols-outlined">arrow_back</span>
                </button>
                <h1 className="text-lg font-bold text-center flex-1 text-text-main-light dark:text-text-main-dark">{t('sale.title')}</h1>
                <button
                    onClick={() => navigate(-1)}
                    className="text-primary font-semibold text-sm px-2"
                >
                    {t('sale.cancel')}
                </button>
            </header>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto px-4 py-2 pb-32">
                {/* Search Products */}
                <div className="py-2">
                    <div className="relative flex items-center w-full">
                        <span className="absolute left-3 text-slate-400 material-symbols-outlined pointer-events-none text-[20px]">search</span>
                        <input
                            className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-2.5 pl-10 pr-10 text-text-main-light dark:text-text-main-dark placeholder-slate-400 focus:ring-2 focus:ring-primary/50 shadow-sm text-sm"
                            placeholder={t('sale.searchPlaceholder')}
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className="absolute right-3 text-slate-400">
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Categories Filters */}
                <div className="pb-2 w-full overflow-x-auto no-scrollbar bg-background-light dark:bg-background-dark -mx-4 px-4 sticky top-[60px] z-40 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm">
                    <div className="flex gap-2 pr-4 min-w-max pt-2">
                        {CATEGORIES.map(category => {
                            const isActive = activeCategory === category;
                            return (
                                <button
                                    key={category}
                                    onClick={() => setActiveCategory(category)}
                                    className={`px-5 py-2 rounded-full text-sm font-medium whitespace-nowrap transition-transform active:scale-95 ${isActive
                                        ? 'bg-primary text-white shadow-sm shadow-primary/30'
                                        : 'bg-surface-light dark:bg-surface-dark text-text-sub-light dark:text-text-sub-dark border border-border-light dark:border-border-dark hover:border-primary/50 hover:text-primary transition-colors'
                                        }`}
                                >
                                    {t(`cat.${category}`)}
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Loading State */}
                {loading && (
                    <div className="flex flex-col items-center justify-center p-10 opacity-60">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4"></div>
                        <p className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">{t('sale.loadingCatalog')}</p>
                    </div>
                )}

                {/* Product Grid */}
                {!loading && (
                    <div className="grid grid-cols-2 gap-3 pb-4 pt-2">
                        {filteredProducts.map(product => {
                            const qty = cart[product.id] || 0;
                            const hasItems = qty > 0;

                            return (
                                <div
                                    key={product.id}
                                    className={`group bg-surface-light dark:bg-surface-dark rounded-2xl p-2 shadow-sm border relative active:scale-[0.98] transition-all duration-100 ${hasItems
                                        ? 'border-primary ring-2 ring-primary ring-offset-2 ring-offset-background-light dark:ring-offset-background-dark'
                                        : 'border-border-light dark:border-border-dark'
                                        }`}
                                >
                                    {/* Active Badge */}
                                    {hasItems && (
                                        <div className="absolute -top-2 -right-2 bg-primary text-white text-xs font-bold px-2 py-0.5 rounded-full z-10 shadow-md">
                                            {qty}
                                        </div>
                                    )}

                                    {/* Image Area */}
                                    <div className="relative aspect-[4/3] rounded-xl overflow-hidden mb-2 bg-slate-100 dark:bg-white/10">
                                        <img
                                            alt={product.name}
                                            className="w-full h-full object-cover"
                                            src={product.image}
                                            onError={(e) => {
                                                (e.target as HTMLImageElement).src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect fill="%23f1f5f9" width="100" height="100"/><text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="30">🍔</text></svg>';
                                            }}
                                        />
                                        {/* Price Tag */}
                                        <div className="absolute top-2 right-2 bg-surface-light/90 dark:bg-surface-dark/90 backdrop-blur-sm rounded-lg px-2 py-0.5 text-xs font-bold text-text-main-light dark:text-text-main-dark shadow-sm">
                                            ${product.price.toFixed(2)}
                                        </div>
                                    </div>

                                    {/* Info & Actions */}
                                    <div className="flex justify-between items-end px-1 pb-1">
                                        <div className="flex-1 pr-1 overflow-hidden">
                                            <h3 className="font-semibold text-text-main-light dark:text-text-main-dark text-sm leading-tight mb-0.5 truncate">{product.name}</h3>
                                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark truncate">{product.description}</p>
                                        </div>

                                        {/* Action Buttons */}
                                        {hasItems ? (
                                            <div className="flex items-center gap-1.5 bg-primary rounded-full px-1.5 py-1 shadow-sm shrink-0">
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); updateCart(product.id, -1); }}
                                                    className="size-6 rounded-full bg-white/20 text-white flex items-center justify-center hover:bg-white/30"
                                                >
                                                    <Minus size={14} />
                                                </button>
                                                <span className="text-white text-sm font-bold w-4 text-center leading-none">
                                                    {qty}
                                                </span>
                                                <button
                                                    onClick={(e) => { e.stopPropagation(); updateCart(product.id, 1); }}
                                                    className="size-6 rounded-full bg-white text-primary flex items-center justify-center hover:bg-white/90"
                                                >
                                                    <Plus size={14} />
                                                </button>
                                            </div>
                                        ) : (
                                            <button
                                                onClick={(e) => { e.stopPropagation(); updateCart(product.id, 1); }}
                                                className="size-8 rounded-full bg-primary/10 text-primary flex items-center justify-center hover:bg-primary hover:text-white transition-colors shadow-sm shrink-0"
                                            >
                                                <Plus size={18} />
                                            </button>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </main>

            {/* Bottom Action Bar */}
            {totalItems > 0 && (
                <footer className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark border-t border-border-light dark:border-border-dark pb-6 pt-3 px-4 shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.05)] z-40">
                    <div className="w-full max-w-md mx-auto flex flex-col gap-2">
                        {/* Cart Preview Toggle */}
                        <button
                            onClick={() => setIsCartPreviewOpen(!isCartPreviewOpen)}
                            className="flex items-center justify-center gap-2 text-text-sub-light dark:text-text-sub-dark text-sm font-medium w-full pb-1 hover:text-primary transition-colors"
                        >
                            <ShoppingBag size={16} className="text-primary" />
                            <span className="bg-primary/10 text-primary px-2 py-0.5 rounded-full text-xs font-bold">{totalItems}</span>
                            <span>{t('sale.viewCart')}</span>
                            <ChevronUp size={16} className={`transition-transform ${isCartPreviewOpen ? 'rotate-180' : ''}`} />
                        </button>

                        {/* Inline Cart Preview */}
                        {isCartPreviewOpen && (
                            <div className="bg-background-light dark:bg-background-dark rounded-xl p-3 max-h-40 overflow-y-auto space-y-2 mb-1 animate-fade-in border border-border-light dark:border-border-dark">
                                {cartItems.map(({ id, quantity, product }) => (
                                    <div key={id} className="flex items-center justify-between">
                                        <div className="flex items-center gap-2 flex-1 min-w-0">
                                            <div className="w-7 h-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center text-xs font-bold shrink-0">
                                                x{quantity}
                                            </div>
                                            <span className="text-sm font-medium truncate">{product?.name}</span>
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <span className="text-sm font-bold">${((product?.price || 0) * quantity).toFixed(2)}</span>
                                            <button
                                                onClick={() => updateCart(id, -quantity)}
                                                className="text-red-400 hover:text-red-600 p-1"
                                            >
                                                <X size={14} />
                                            </button>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        )}

                        <div className="flex gap-4 items-center">
                            {/* Total Display */}
                            <div className="flex flex-col min-w-[90px]">
                                <span className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">{t('sale.total')}</span>
                                <span className="text-3xl font-bold text-text-main-light dark:text-text-main-dark tracking-tight">${totalPrice.toFixed(2)}</span>
                            </div>

                            {/* Main CTA */}
                            <button
                                onClick={() => setIsCheckoutOpen(true)}
                                className="flex-1 bg-primary hover:bg-primary/90 text-white rounded-xl h-14 flex items-center justify-between px-6 font-bold text-lg shadow-lg shadow-primary/25 transition-all active:scale-[0.99] active:shadow-sm"
                            >
                                <span>{t('sale.charge')}</span>
                                <div className="flex items-center gap-2">
                                    <span className="text-primary bg-white/20 rounded-lg p-1 flex">
                                        <span className="material-symbols-outlined text-white text-[20px]">receipt_long</span>
                                    </span>
                                    <span className="material-symbols-outlined block">arrow_forward</span>
                                </div>
                            </button>
                        </div>
                    </div>
                </footer>
            )}

            {/* Checkout Drawer */}
            {isCheckoutOpen && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 transition-opacity animate-fade-in"
                        onClick={() => !isProcessing && setIsCheckoutOpen(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 max-h-[85vh] bg-surface-light dark:bg-surface-dark rounded-t-3xl z-50 flex flex-col shadow-2xl pb-safe animate-slide-up">
                        <div className="w-full flex justify-center pt-3 pb-2" onClick={() => !isProcessing && setIsCheckoutOpen(false)}>
                            <div className="w-12 h-1.5 bg-border-light dark:bg-border-dark rounded-full"></div>
                        </div>

                        <div className="flex items-center justify-between px-6 pb-4 border-b border-border-light dark:border-border-dark">
                            <div>
                                <h2 className="text-xl font-black tracking-tight">{t('sale.confirmCharge')}</h2>
                                <p className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">
                                    {totalItems} producto{totalItems > 1 ? 's' : ''}
                                    {selectedClient && ` • Cliente: ${selectedClient.name}`}
                                </p>
                            </div>
                            <button
                                onClick={() => !isProcessing && setIsCheckoutOpen(false)}
                                className="h-10 w-10 flex items-center justify-center rounded-full bg-border-light dark:bg-border-dark text-text-sub-light dark:text-text-sub-dark hover:text-primary transition-colors"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <div className="flex-1 overflow-y-auto px-6 py-4">
                            <h3 className="text-xs font-black uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3">{t('sale.orderSummary')}</h3>
                            <div className="space-y-3">
                                {cartItems.map(({ id, quantity, product }) => (
                                    <div key={id} className="flex items-center justify-between">
                                        <div className="flex items-center gap-3">
                                            <div className="w-8 h-8 rounded-lg bg-border-light dark:bg-border-dark flex items-center justify-center text-xs font-black text-text-sub-light dark:text-text-sub-dark">
                                                x{quantity}
                                            </div>
                                            <span className="text-sm font-bold">{product?.name}</span>
                                        </div>
                                        <span className="text-sm font-black">${((product?.price || 0) * quantity).toFixed(2)}</span>
                                    </div>
                                ))}
                            </div>
                            <div className="mt-4 pt-4 border-t border-border-light dark:border-border-dark flex justify-between items-center">
                                <span className="font-bold text-text-sub-light dark:text-text-sub-dark">{t('sale.totalToCharge')}</span>
                                <span className="text-2xl font-black text-primary">${totalPrice.toFixed(2)}</span>
                            </div>

                            {/* Client Selection in Checkout */}
                            <div className="mt-8">
                                <h3 className="text-xs font-black uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3">{t('sale.optionalClient')}</h3>
                                <div className="relative">
                                    <select
                                        value={selectedClientId}
                                        onChange={(e) => setSelectedClientId(e.target.value)}
                                        className="w-full bg-background-light dark:bg-background-dark border-2 border-border-light dark:border-border-dark rounded-xl py-3 px-4 text-sm font-bold text-text-main-light dark:text-text-main-dark focus:border-primary/50 focus:ring-0 appearance-none"
                                    >
                                        <option value="">{t('sale.finalConsumer')}</option>
                                        {clients.map(client => (
                                            <option key={client.id} value={client.id}>{client.name}</option>
                                        ))}
                                    </select>
                                    <div className="absolute inset-y-0 right-0 flex items-center px-4 pointer-events-none text-slate-400">
                                        <ChevronUp size={20} className="rotate-180" />
                                    </div>
                                </div>
                            </div>

                            {/* Payment Methods */}
                            <div className="mt-6">
                                <h3 className="text-xs font-black uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3">{t('sale.paymentMethod')}</h3>
                                <div className="grid grid-cols-1 gap-2">
                                    {paymentOptions.map(method => {
                                        const isSelected = paymentMethod === method.key;
                                        return (
                                            <button
                                                key={method.key}
                                                onClick={() => setPaymentMethod(method.key)}
                                                className={`flex items-center p-3 rounded-xl border-2 transition-all ${
                                                    isSelected
                                                        ? `${method.activeBorder} ${method.activeBg}`
                                                        : 'border-border-light dark:border-border-dark bg-background-light dark:bg-background-dark'
                                                }`}
                                            >
                                                <div className={`w-10 h-10 rounded-full flex items-center justify-center mr-3 ${
                                                    isSelected
                                                        ? `${method.activeIconBg} text-white`
                                                        : 'bg-border-light dark:bg-border-dark text-text-sub-light dark:text-text-sub-dark'
                                                }`}>
                                                    {method.icon}
                                                </div>
                                                <div className="text-left flex-1">
                                                    <span className="block text-sm font-bold">{t(method.labelKey)}</span>
                                                    <span className="block text-xs font-medium text-text-sub-light dark:text-text-sub-dark">{t(method.subKey)}</span>
                                                </div>
                                                {isSelected && (
                                                    <div className={`w-5 h-5 rounded-full border-[5px] ${method.dotBorder} mr-1`} />
                                                )}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-4 bg-surface-light dark:bg-surface-dark border-t border-border-light dark:border-border-dark">
                            <button
                                onClick={processSale}
                                disabled={isProcessing}
                                className={`w-full text-white font-black text-lg h-14 rounded-2xl shadow-lg transition-all active:scale-[0.98] flex items-center justify-center gap-2 ${
                                    paymentMethod === 'mercadopago' ? 'bg-sky-500 hover:bg-sky-600 shadow-sky-500/30'
                                    : paymentMethod === 'pendiente' ? 'bg-amber-500 hover:bg-amber-600 shadow-amber-500/30'
                                    : 'bg-primary hover:bg-orange-600 shadow-primary/30'
                                }`}
                            >
                                {isProcessing ? (
                                    <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
                                ) : paymentMethod === 'pendiente' ? (
                                    <><Clock size={20} className="mr-1" />{t('sale.registerPending')}</>
                                ) : (
                                    t('sale.confirmCharge')
                                )}
                            </button>
                        </div>
                    </div>
                </>
            )}

            <style>{`
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>
        </div>
    );
}
