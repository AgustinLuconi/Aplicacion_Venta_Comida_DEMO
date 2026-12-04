import { useState, useEffect, useMemo } from 'react';
import {
    onSnapshot, addDoc,
    serverTimestamp, increment, writeBatch
} from 'firebase/firestore';
import { db } from '../firebase';
import { userCol, userDoc } from '../utils/db';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { AlertTriangle, CheckCircle2, FlaskConical } from 'lucide-react';

interface RecipeItem {
    ingredientId: string;
    quantity: number;
}

interface Product {
    id: string;
    name: string;
    price: number;
    recipe: RecipeItem[];
    recipeYield?: number;
}

interface Ingredient {
    id: string;
    name: string;
    unit: string;
    stock: number;
    cost: number;
}

interface PreviewRow {
    ingredientId: string;
    name: string;
    unit: string;
    required: number;
    available: number;
    hasEnough: boolean;
}

export default function Production() {
    const navigate = useNavigate();
    const { t } = useLanguage();

    const [products, setProducts] = useState<Product[]>([]);
    const [ingredients, setIngredients] = useState<Ingredient[]>([]);
    const [loading, setLoading] = useState(true);

    const [selectedProductId, setSelectedProductId] = useState<string>('');
    const [targetQty, setTargetQty] = useState(1);
    const [soldQty, setSoldQty] = useState(0);
    const [isProducing, setIsProducing] = useState(false);
    const [confirmOpen, setConfirmOpen] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);

    useEffect(() => {
        let loadedProducts = false;
        let loadedIngredients = false;
        const checkDone = () => { if (loadedProducts && loadedIngredients) setLoading(false); };

        const unsubProducts = onSnapshot(
            userCol('products'),
            (snap) => {
                const prods = snap.docs
                    .map(d => ({ id: d.id, ...d.data() } as Product))
                    .filter(p => p.recipe && p.recipe.length > 0);
                prods.sort((a, b) => a.name.localeCompare(b.name));
                setProducts(prods);
                setSelectedProductId(prev => prev || (prods.length > 0 ? prods[0].id : ''));
                loadedProducts = true;
                checkDone();
            },
            (error) => {
                console.error("Error loading products for production:", error);
                loadedProducts = true;
                checkDone();
            }
        );

        const unsubIngredients = onSnapshot(
            userCol('ingredients'),
            (snap) => {
                setIngredients(snap.docs.map(d => ({ id: d.id, ...d.data() } as Ingredient)));
                loadedIngredients = true;
                checkDone();
            },
            (error) => {
                console.error("Error loading ingredients for production:", error);
                loadedIngredients = true;
                checkDone();
            }
        );

        return () => { unsubProducts(); unsubIngredients(); };
    }, []);

    const selectedProduct = useMemo(
        () => products.find(p => p.id === selectedProductId) || null,
        [products, selectedProductId]
    );

    const preview = useMemo<PreviewRow[]>(() => {
        if (!selectedProduct) return [];
        const yieldBase = selectedProduct.recipeYield || 1;
        return selectedProduct.recipe.map(item => {
            const ing = ingredients.find(i => i.id === item.ingredientId);
            if (!ing) return null;
            const required = (item.quantity / yieldBase) * targetQty;
            return {
                ingredientId: item.ingredientId,
                name: ing.name,
                unit: ing.unit,
                required,
                available: ing.stock,
                hasEnough: ing.stock >= required,
            };
        }).filter(Boolean) as PreviewRow[];
    }, [selectedProduct, ingredients, targetQty]);

    const hasInsufficient = preview.some(r => !r.hasEnough);

    const handleConfirmProduction = async () => {
        if (!selectedProduct) return;
        setConfirmOpen(false);
        setIsProducing(true);
        try {
            const batch = writeBatch(db);

            const ingredientsUsed: { ingredientId: string; name: string; quantityUsed: number; unit: string }[] = [];

            for (const row of preview) {
                const ingRef = userDoc('ingredients', row.ingredientId);
                batch.update(ingRef, { stock: increment(-row.required) });
                ingredientsUsed.push({
                    ingredientId: row.ingredientId,
                    name: row.name,
                    quantityUsed: row.required,
                    unit: row.unit,
                });
            }

            await batch.commit();

            await addDoc(userCol('productionLogs'), {
                productId: selectedProduct.id,
                productName: selectedProduct.name,
                quantityProduced: targetQty,
                quantitySold: soldQty,
                ingredientsUsed,
                timestamp: serverTimestamp(),
            });

            if (soldQty > 0 && selectedProduct.price > 0) {
                await addDoc(userCol('sales'), {
                    amount: soldQty * selectedProduct.price,
                    items: [{ name: selectedProduct.name, quantity: soldQty, price: selectedProduct.price, productId: selectedProduct.id }],
                    paymentMethod: 'Efectivo',
                    timestamp: serverTimestamp(),
                    fromProduction: true,
                });
            }

            const leftover = targetQty - soldQty;
            if (soldQty > 0) {
                setSuccessMessage(`${t('prod.successWithSale')} · ${t('prod.leftover')}: ${leftover}`);
            } else {
                setSuccessMessage(t('prod.success'));
            }
            setTargetQty(1);
            setSoldQty(0);
        } catch (e) {
            console.error(e);
        } finally {
            setIsProducing(false);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
            </div>
        );
    }

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark font-display text-text-main-light dark:text-text-main-dark flex flex-col">

            {/* App Bar */}
            <div className="sticky top-0 z-30 bg-surface-light/80 dark:bg-surface-dark/80 backdrop-blur-md border-b border-border-light dark:border-border-dark pt-safe">
                <div className="flex items-center gap-3 p-4 h-16">
                    <button
                        onClick={() => navigate(-1)}
                        className="flex items-center justify-center text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5 rounded-full p-2 transition-colors"
                    >
                        <span className="material-symbols-outlined">arrow_back</span>
                    </button>
                    <div className="flex items-center gap-2 flex-1">
                        <FlaskConical size={20} className="text-primary" />
                        <h1 className="text-lg font-bold">{t('prod.title')}</h1>
                    </div>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 overflow-y-auto pb-32 px-4 pt-6 space-y-6">

                {/* Success banner */}
                {successMessage && (
                    <div className="flex items-center gap-3 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-2xl px-4 py-3 animate-fade-in">
                        <CheckCircle2 size={20} className="text-green-600 dark:text-green-400 shrink-0" />
                        <p className="text-sm font-semibold text-green-700 dark:text-green-300">{successMessage}</p>
                        <button onClick={() => setSuccessMessage(null)} className="ml-auto text-green-600 dark:text-green-400">
                            <span className="material-symbols-outlined text-[18px]">close</span>
                        </button>
                    </div>
                )}

                {products.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-20 gap-4 text-text-sub-light dark:text-text-sub-dark text-center">
                        <FlaskConical size={48} className="opacity-30" />
                        <p className="font-medium">{t('prod.noProducts')}</p>
                        <button
                            onClick={() => navigate('/cost-calculator')}
                            className="text-primary font-bold text-sm"
                        >
                            {t('prod.goCalculator')}
                        </button>
                    </div>
                ) : (
                    <>
                        {/* Product Selector */}
                        <div>
                            <label className="block text-sm font-bold mb-2">{t('prod.selectProduct')}</label>
                            <div className="relative">
                                <select
                                    value={selectedProductId}
                                    onChange={(e) => setSelectedProductId(e.target.value)}
                                    className="appearance-none w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-4 pl-4 pr-10 text-base font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary shadow-sm"
                                >
                                    {products.map(p => (
                                        <option key={p.id} value={p.id}>{p.name}</option>
                                    ))}
                                </select>
                                <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-primary">
                                    <span className="material-symbols-outlined">keyboard_arrow_down</span>
                                </div>
                            </div>
                            {selectedProduct && (
                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-1 px-1">
                                    Receta base rinde {selectedProduct.recipeYield || 1} unidad(es)
                                </p>
                            )}
                        </div>

                        {/* Quantity Input */}
                        <div>
                            <label className="block text-sm font-bold mb-2">{t('prod.quantity')}</label>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setTargetQty(q => Math.max(1, q - 1))}
                                    className="w-12 h-12 rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-xl font-bold flex items-center justify-center active:scale-95 transition-transform"
                                >
                                    −
                                </button>
                                <input
                                    type="number"
                                    min="1"
                                    value={targetQty}
                                    onChange={(e) => setTargetQty(Math.max(1, parseInt(e.target.value) || 1))}
                                    className="flex-1 text-center text-2xl font-bold bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-3 text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                                <button
                                    onClick={() => setTargetQty(q => q + 1)}
                                    className="w-12 h-12 rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-xl font-bold flex items-center justify-center active:scale-95 transition-transform"
                                >
                                    +
                                </button>
                            </div>
                        </div>

                        {/* Sold Quantity Input */}
                        <div>
                            <label className="block text-sm font-bold mb-2">{t('prod.soldQty')} <span className="text-text-sub-light dark:text-text-sub-dark font-normal text-xs">({t('prod.optional')})</span></label>
                            <div className="flex items-center gap-3">
                                <button
                                    onClick={() => setSoldQty(q => Math.max(0, q - 1))}
                                    className="w-12 h-12 rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-xl font-bold flex items-center justify-center active:scale-95 transition-transform"
                                >
                                    −
                                </button>
                                <input
                                    type="number"
                                    min="0"
                                    max={targetQty}
                                    value={soldQty}
                                    onChange={(e) => setSoldQty(Math.min(targetQty, Math.max(0, parseInt(e.target.value) || 0)))}
                                    className="flex-1 text-center text-2xl font-bold bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-3 text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary"
                                />
                                <button
                                    onClick={() => setSoldQty(q => Math.min(targetQty, q + 1))}
                                    className="w-12 h-12 rounded-xl bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-xl font-bold flex items-center justify-center active:scale-95 transition-transform"
                                >
                                    +
                                </button>
                            </div>
                            {soldQty > 0 && (
                                <p className="text-xs text-text-sub-light dark:text-text-sub-dark mt-1.5 px-1">
                                    {t('prod.leftover')}: <span className="font-bold text-amber-600 dark:text-amber-400">{targetQty - soldQty}</span> ud.
                                </p>
                            )}
                        </div>

                        {/* Ingredients Preview */}
                        {preview.length > 0 && (
                            <div>
                                <h3 className="text-sm font-bold mb-3">{t('prod.preview')}</h3>
                                <div className="bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark overflow-hidden shadow-sm">
                                    {/* Table header */}
                                    <div className="grid grid-cols-12 gap-2 px-4 py-2.5 bg-background-light dark:bg-background-dark text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">
                                        <div className="col-span-5">{t('prod.ingredient')}</div>
                                        <div className="col-span-3 text-center">{t('prod.required')}</div>
                                        <div className="col-span-3 text-center">{t('prod.available')}</div>
                                        <div className="col-span-1" />
                                    </div>

                                    {/* Rows */}
                                    <div className="divide-y divide-border-light dark:divide-border-dark">
                                        {preview.map(row => (
                                            <div key={row.ingredientId} className="grid grid-cols-12 gap-2 px-4 py-3 items-center">
                                                <div className="col-span-5">
                                                    <p className="text-sm font-semibold text-text-main-light dark:text-text-main-dark truncate">{row.name}</p>
                                                    <p className="text-[10px] text-text-sub-light dark:text-text-sub-dark uppercase">{row.unit}</p>
                                                </div>
                                                <div className="col-span-3 text-center">
                                                    <span className="text-sm font-bold text-text-main-light dark:text-text-main-dark">
                                                        {row.required % 1 === 0 ? row.required : row.required.toFixed(2)}
                                                    </span>
                                                </div>
                                                <div className="col-span-3 text-center">
                                                    <span className={`text-sm font-bold ${row.hasEnough ? 'text-green-600 dark:text-green-400' : 'text-red-500'}`}>
                                                        {row.available % 1 === 0 ? row.available : row.available.toFixed(2)}
                                                    </span>
                                                </div>
                                                <div className="col-span-1 flex justify-center">
                                                    {row.hasEnough
                                                        ? <CheckCircle2 size={16} className="text-green-500" />
                                                        : <AlertTriangle size={16} className="text-red-500" />
                                                    }
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                </div>

                                {/* Insufficient warning */}
                                {hasInsufficient && (
                                    <div className="flex items-start gap-2 mt-3 bg-red-50 dark:bg-red-900/20 border border-red-200 dark:border-red-800 rounded-xl px-4 py-3 animate-fade-in">
                                        <AlertTriangle size={16} className="text-red-500 shrink-0 mt-0.5" />
                                        <p className="text-xs text-red-600 dark:text-red-400 font-medium">{t('prod.insufficient')}</p>
                                    </div>
                                )}
                            </div>
                        )}
                    </>
                )}
            </div>

            {/* Confirm Button */}
            {selectedProduct && preview.length > 0 && (
                <div className="fixed bottom-0 left-0 right-0 p-4 bg-surface-light/90 dark:bg-surface-dark/90 backdrop-blur-md border-t border-border-light dark:border-border-dark pb-8">
                    <button
                        onClick={() => setConfirmOpen(true)}
                        disabled={isProducing}
                        className="w-full bg-primary text-white font-bold text-base py-4 rounded-2xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 hover:bg-orange-600 disabled:opacity-70 max-w-md mx-auto"
                    >
                        {isProducing ? (
                            <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white" />
                        ) : (
                            <>
                                <FlaskConical size={20} />
                                {t('prod.confirmTitle')} — {targetQty} ud.
                            </>
                        )}
                    </button>
                </div>
            )}

            <ConfirmDialog
                open={confirmOpen}
                title={t('prod.confirmTitle')}
                message={hasInsufficient ? t('prod.warningInsufficient') : undefined}
                confirmLabel={t('prod.confirmTitle')}
                variant={hasInsufficient ? 'danger' : 'primary'}
                onConfirm={handleConfirmProduction}
                onCancel={() => setConfirmOpen(false)}
            />
        </div>
    );
}
