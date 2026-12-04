import { useState, useEffect, useMemo, useRef } from 'react';
import { onSnapshot, updateDoc } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useNavigate, useParams } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { BookOpen, ChevronDown, ChevronUp } from 'lucide-react';
import type { Product, Ingredient, Recipe as RecipeBook } from '../types';

export default function CostCalculator() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const { productId } = useParams<{ productId: string }>();

    const [products, setProducts] = useState<Product[]>([]);
    const [ingredients, setIngredients] = useState<Ingredient[]>([]);
    const [selectedProductId, setSelectedProductId] = useState<string | null>(null);
    const [margin, setMargin] = useState(30);
    const [recipe, setRecipe] = useState<{ ingredientId: string, quantity: number }[]>([]);
    const [packagingItems, setPackagingItems] = useState<{ ingredientId: string, quantity: number }[]>([]);
    const [recipeYieldStr, setRecipeYieldStr] = useState('1');
    const [targetQtyStr, setTargetQtyStr] = useState('1');
    const [otherExpenses, setOtherExpenses] = useState(0);

    // UI state
    const [loading, setLoading] = useState(true);
    const [isSaving, setIsSaving] = useState(false);
    const [saveFeedback, setSaveFeedback] = useState<'idle' | 'saved' | 'error'>('idle');
    const [isAdding, setIsAdding] = useState(false);
    const [isAddingPkg, setIsAddingPkg] = useState(false);
    const [addError, setAddError] = useState<string | null>(null);
    const [addPkgError, setAddPkgError] = useState<string | null>(null);
    const [confirmSyncPrice, setConfirmSyncPrice] = useState(false);
    const [isSummaryExpanded, setIsSummaryExpanded] = useState(true);

    // Recipe import state
    const [isRecipeSheetOpen, setIsRecipeSheetOpen] = useState(false);
    const [recipesBook, setRecipesBook] = useState<RecipeBook[]>([]);
    const [importSummary, setImportSummary] = useState<string | null>(null);

    // New ingredient form
    const [newIngId, setNewIngId] = useState('');
    const [newIngQty, setNewIngQty] = useState('');
    const [newPkgId, setNewPkgId] = useState('');
    const [newPkgQty, setNewPkgQty] = useState('');

    const selectedProductIdRef = useRef<string | null>(null);

    const handleSelectProduct = (id: string, productList: Product[] = products) => {
        setSelectedProductId(id);
        selectedProductIdRef.current = id;
        const prod = productList.find(p => p.id === id);
        if (prod) {
            setRecipe(prod.recipe || []);
            setPackagingItems(prod.packagingItems || []);
            setMargin(prod.targetMargin !== undefined ? prod.targetMargin : 30);
            setRecipeYieldStr(String(prod.recipeYield || 1));
            setOtherExpenses(prod.otherExpenses || 0);
            setTargetQtyStr('1');
        }
    };

    useEffect(() => {
        // Fetch ingredients
        const unsubsIngredients = onSnapshot(
            userCol('ingredients'),
            (snapshot) => {
                const ings = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Ingredient));
                ings.sort((a, b) => a.name.localeCompare(b.name));
                setIngredients(ings);
                if (ings.length > 0) setNewIngId(ings[0].id);
                const firstPkg = ings.find(i => i.category === 'Packaging');
                if (firstPkg) setNewPkgId(firstPkg.id);
            },
            (error) => console.error("Error loading ingredients in CostCalculator:", error)
        );

        // Fetch products
        const unsubsProducts = onSnapshot(
            userCol('products'),
            (snapshot) => {
                const prods = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as Product));
                prods.sort((a, b) => a.name.localeCompare(b.name));
                setProducts(prods);

                const currentSelected = selectedProductIdRef.current;
                if (!currentSelected) {
                    // Set initial selected product
                    const initialId = productId || (prods.length > 0 ? prods[0].id : null);
                    if (initialId) {
                        handleSelectProduct(initialId, prods);
                    }
                } else {
                    // Product is already selected. Verify if still in list
                    const stillExists = prods.some(p => p.id === currentSelected);
                    if (!stillExists && prods.length > 0) {
                        handleSelectProduct(prods[0].id, prods);
                    }
                }
                setLoading(false);
            },
            (error) => {
                console.error("Error loading products in CostCalculator:", error);
                setLoading(false);
            }
        );

        // Fetch recipe book
        const unsubsRecipes = onSnapshot(
            userCol('recipes'),
            (snapshot) => {
                const recs = snapshot.docs.map(d => ({ id: d.id, ...d.data() } as RecipeBook));
                recs.sort((a, b) => a.name.localeCompare(b.name));
                setRecipesBook(recs);
            },
            (error) => console.error("Error loading recipes in CostCalculator:", error)
        );

        return () => {
            unsubsIngredients();
            unsubsProducts();
            unsubsRecipes();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const parseIngredientText = (text: string): { qty: number; name: string } => {
        const match = text.trim().match(/^([\d.,]+)\s*(?:[a-zA-ZáéíóúgGkKlLmMuU]{1,5})?\s+(.+)$/);
        if (match) return { qty: parseFloat(match[1].replace(',', '.')), name: match[2].trim() };
        return { qty: 1, name: text.trim() };
    };

    const parseAndImport = (recipeBook: RecipeBook) => {
        let matched = 0;

        // Import ingredients safely
        const newItems: { ingredientId: string; quantity: number }[] = [];
        (recipeBook.ingredients || []).forEach(text => {
            const { qty, name } = parseIngredientText(text);
            const found = ingredients.find(i =>
                i.category !== 'Packaging' && (
                    i.name.toLowerCase().includes(name.toLowerCase()) ||
                    name.toLowerCase().includes(i.name.toLowerCase())
                )
            );
            if (found) {
                newItems.push({ ingredientId: found.id, quantity: qty });
                matched++;
            }
        });
        setRecipe(newItems);

        // Import packaging items safely
        const pkgItems: { ingredientId: string; quantity: number }[] = [];
        (recipeBook.packaging || []).forEach(text => {
            const { qty, name } = parseIngredientText(text);
            const found = ingredients.find(i =>
                i.category === 'Packaging' && (
                    i.name.toLowerCase().includes(name.toLowerCase()) ||
                    name.toLowerCase().includes(i.name.toLowerCase())
                )
            );
            if (found) {
                pkgItems.push({ ingredientId: found.id, quantity: qty });
                matched++;
            }
        });
        setPackagingItems(pkgItems);

        // Import service costs
        if (recipeBook.servicesCost && recipeBook.servicesCost > 0) {
            setOtherExpenses(recipeBook.servicesCost);
        }

        // Import servings as recipe yield
        if (recipeBook.servings && recipeBook.servings > 0) {
            setRecipeYieldStr(String(recipeBook.servings));
        }

        setIsRecipeSheetOpen(false);
        setImportSummary(t('calc.importedSummary').replace('{n}', String(matched)));
        setTimeout(() => setImportSummary(null), 4000);
    };

    // Derived logic
    const productionCost = recipe.reduce((total, item) => {
        const ing = ingredients.find(i => i.id === item.ingredientId);
        return total + (ing ? ing.cost * item.quantity : 0);
    }, 0);

    const packagingProductionCost = useMemo(() => packagingItems.reduce((total, item) => {
        const ing = ingredients.find(i => i.id === item.ingredientId);
        return total + (ing ? ing.cost * item.quantity : 0);
    }, 0), [packagingItems, ingredients]);

    const recipeYield = Math.max(1, parseInt(recipeYieldStr) || 1);
    const targetQty = Math.max(1, parseInt(targetQtyStr) || 1);
    const safeYield = recipeYield;
    const ingredientCostPerUnit = productionCost / safeYield;
    const packagingCostPerUnit = packagingProductionCost / safeYield;
    const costPerUnit = ingredientCostPerUnit + packagingCostPerUnit + otherExpenses;
    const totalScaledCost = costPerUnit * targetQty;
    const targetPrice = margin === 100 ? 0 : costPerUnit / (1 - (margin / 100));

    const packagingIngredients = useMemo(() => ingredients.filter(i => i.category === 'Packaging'), [ingredients]);

    // Get currently selected product to access its actual selling price
    const currentProductParams = products.find(p => p.id === selectedProductId);
    const actualPrice = currentProductParams?.price || 0;
    // targetPrice is price per unit

    // Actions
    const handleRemoveIngredient = (index: number) => {
        const newR = [...recipe];
        newR.splice(index, 1);
        setRecipe(newR);
    };

    const handleAddIngredient = () => {
        if (!newIngId || !newIngQty || isNaN(parseFloat(newIngQty))) {
            setAddError(t('calc.addIngredientError'));
            return;
        }
        setAddError(null);
        setRecipe([...recipe, { ingredientId: newIngId, quantity: parseFloat(newIngQty) }]);
        setIsAdding(false);
        setNewIngQty('');
    };

    const handleRemovePackagingItem = (index: number) => {
        const updated = [...packagingItems];
        updated.splice(index, 1);
        setPackagingItems(updated);
    };

    const handleAddPackagingItem = () => {
        if (!newPkgId || !newPkgQty || isNaN(parseFloat(newPkgQty))) {
            setAddPkgError(t('calc.addIngredientError'));
            return;
        }
        setAddPkgError(null);
        setPackagingItems([...packagingItems, { ingredientId: newPkgId, quantity: parseFloat(newPkgQty) }]);
        setIsAddingPkg(false);
        setNewPkgQty('');
    };

    const handleSave = async () => {
        if (!selectedProductId) return;
        setIsSaving(true);
        try {
            await updateDoc(userDoc('products', selectedProductId), {
                recipe,
                packagingItems,
                targetMargin: margin,
                recipeYield,
                packagingCost: packagingCostPerUnit,
                otherExpenses,
            });
            setSaveFeedback('saved');
            setTimeout(() => setSaveFeedback('idle'), 2500);
        } catch (error) {
            console.error(error);
            setSaveFeedback('error');
            setTimeout(() => setSaveFeedback('idle'), 3000);
        } finally {
            setIsSaving(false);
        }
    };

    const handleUpdateMenuPrice = () => {
        if (!selectedProductId) return;
        setConfirmSyncPrice(true);
    };

    const confirmSync = async () => {
        setConfirmSyncPrice(false);
        if (!selectedProductId) return;
        try {
            await updateDoc(userDoc('products', selectedProductId), {
                price: parseFloat(targetPrice.toFixed(2))
            });
        } catch (e) {
            console.error(e);
        }
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="font-display bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark min-h-screen flex flex-col">
            {/* Top App Bar */}
            <div className="sticky top-0 z-30 bg-surface-light/80 dark:bg-surface-dark/80 backdrop-blur-md border-b border-border-light dark:border-border-dark pt-safe">
                <div className="flex items-center justify-between p-4 h-16">
                    <button
                        onClick={() => navigate(-1)}
                        className="flex items-center justify-center text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5 rounded-full p-2 transition-colors"
                    >
                        <span className="material-symbols-outlined">arrow_back</span>
                    </button>
                    <h1 className="text-lg font-bold leading-tight tracking-tight flex-1 text-center">{t('calc.title')}</h1>
                    <button
                        onClick={handleSave}
                        disabled={isSaving}
                        className={`font-bold text-base transition-colors px-2 ${
                            saveFeedback === 'saved'
                                ? 'text-green-500'
                                : saveFeedback === 'error'
                                ? 'text-red-500'
                                : 'text-primary hover:text-primary/80 disabled:opacity-50'
                        }`}
                    >
                        {isSaving
                            ? '...'
                            : saveFeedback === 'saved'
                            ? t('calc.saved')
                            : saveFeedback === 'error'
                            ? t('calc.saveError')
                            : t('calc.save')}
                    </button>
                </div>
            </div>

            {/* Main Scrollable Content */}
            <div className="flex-1 overflow-y-auto pb-[26rem]">
                {/* Meal Selector Section */}
                <div className="px-4 pt-6 pb-2">
                    <label className="block text-sm font-medium text-text-sub-light dark:text-text-sub-dark mb-2">{t('calc.selectDish')}</label>
                    <div className="relative">
                        <select
                            value={selectedProductId || ''}
                            onChange={(e) => handleSelectProduct(e.target.value)}
                            className="appearance-none w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-4 pl-4 pr-10 text-base font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent shadow-sm"
                        >
                            {products.length === 0 && <option disabled>Cargando productos...</option>}
                            {products.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
                        </select>
                        <div className="pointer-events-none absolute inset-y-0 right-0 flex items-center px-4 text-primary">
                            <span className="material-symbols-outlined">keyboard_arrow_down</span>
                        </div>
                    </div>
                </div>

                {/* Import from Recipe Book */}
                <div className="px-4 pt-2 pb-1">
                    <button
                        onClick={() => setIsRecipeSheetOpen(true)}
                        className="w-full flex items-center justify-center gap-2 py-2.5 border border-border-light dark:border-border-dark rounded-xl text-sm font-semibold text-text-sub-light dark:text-text-sub-dark hover:border-primary hover:text-primary transition-all"
                    >
                        <BookOpen size={16} />
                        {t('calc.loadFromRecipe')}
                    </button>
                    {importSummary && (
                        <div className="mt-2 flex items-center gap-2 bg-green-50 dark:bg-green-900/20 border border-green-200 dark:border-green-800 rounded-xl px-3 py-2 animate-fade-in">
                            <span className="material-symbols-outlined text-green-600 dark:text-green-400 text-[18px]">check_circle</span>
                            <p className="text-sm font-semibold text-green-700 dark:text-green-400">{importSummary}</p>
                        </div>
                    )}
                </div>

                {/* Margin Control */}
                <div className="px-4 py-4">
                    <div className="bg-surface-light dark:bg-surface-dark rounded-xl p-5 border border-border-light dark:border-border-dark shadow-sm">
                        <div className="flex justify-between items-end mb-4">
                            <div>
                                <p className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">{t('calc.targetMargin')}</p>
                                <p className="text-2xl font-bold text-text-main-light dark:text-text-main-dark mt-1">{margin}%</p>
                            </div>
                            <div className="bg-primary/10 dark:bg-primary/20 text-primary px-3 py-1 rounded-full text-xs font-bold uppercase tracking-wide">
                                {t('calc.profitTarget')}
                            </div>
                        </div>

                        {/* Custom Range Slider Representation */}
                        <div className="relative w-full mb-2 h-6 flex items-center">
                            <input
                                type="range"
                                min="0"
                                max="100"
                                step="1"
                                value={margin}
                                onChange={(e) => setMargin(Number(e.target.value))}
                                className="absolute w-full h-full opacity-0 cursor-pointer z-20"
                            />
                            <div className="w-full h-2 bg-border-light dark:bg-border-dark rounded-full overflow-hidden absolute z-0 pointer-events-none">
                                <div className="h-full bg-primary rounded-full" style={{ width: `${margin}%` }}></div>
                            </div>
                            <div
                                className="absolute w-6 h-6 bg-surface-light dark:bg-surface-dark border-4 border-primary rounded-full shadow-md transform -translate-x-1/2 pointer-events-none z-10 transition-transform"
                                style={{ left: `${margin}%` }}
                            ></div>
                        </div>
                        <div className="flex justify-between mt-2 text-xs text-text-sub-light dark:text-text-sub-dark font-medium">
                            <span>0%</span>
                            <span>50%</span>
                            <span>100%</span>
                        </div>

                        {/* Yield + TargetQty row */}
                        <div className="flex gap-3 mt-4 pt-4 border-t border-border-light dark:border-border-dark">
                            <div className="flex-1">
                                <label className="block text-xs font-semibold text-text-sub-light dark:text-text-sub-dark mb-1.5">{t('calc.yield')}</label>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={recipeYieldStr}
                                    onChange={(e) => setRecipeYieldStr(e.target.value)}
                                    onBlur={() => setRecipeYieldStr(String(Math.max(1, parseInt(recipeYieldStr) || 1)))}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm font-bold text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-center"
                                />
                            </div>
                            <div className="flex-1">
                                <label className="block text-xs font-semibold text-text-sub-light dark:text-text-sub-dark mb-1.5">{t('calc.targetQty')}</label>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={targetQtyStr}
                                    onChange={(e) => setTargetQtyStr(e.target.value)}
                                    onBlur={() => setTargetQtyStr(String(Math.max(1, parseInt(targetQtyStr) || 1)))}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm font-bold text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-center"
                                />
                            </div>
                        </div>

                        {/* Other Expenses (services) */}
                        <div className="mt-3 pt-3 border-t border-border-light dark:border-border-dark">
                            <label className="block text-xs font-semibold text-text-sub-light dark:text-text-sub-dark mb-1.5">{t('calc.otherExpenses') || 'Otros gastos — gas, luz, etc. ($/ud.)'}</label>
                            <input
                                type="number"
                                min="0"
                                step="any"
                                value={otherExpenses || ''}
                                onChange={(e) => setOtherExpenses(parseFloat(e.target.value) || 0)}
                                placeholder="0.00"
                                className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-lg px-3 py-2 text-sm font-bold text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary text-center"
                            />
                        </div>
                    </div>
                </div>

                {/* Ingredients Section */}
                <div className="mt-2">
                    <div className="flex justify-between items-center px-4 mb-3">
                        <h3 className="text-lg font-bold text-text-main-light dark:text-text-main-dark">{t('calc.ingredients')}</h3>
                        <span className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark bg-border-light/50 dark:bg-border-dark/50 px-2 py-1 rounded">{recipe.length} {t('calc.items')}</span>
                    </div>

                    {/* Table Header */}
                    <div className="grid grid-cols-12 gap-2 px-4 py-2 text-xs font-semibold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">
                        <div className="col-span-5">{t('calc.item')}</div>
                        <div className="col-span-3 text-center">{t('calc.qty')}</div>
                        <div className="col-span-3 text-right">{t('calc.cost')}</div>
                        <div className="col-span-1"></div>
                    </div>

                    {/* Recipe Rows */}
                    <div className="space-y-3">
                        {recipe.map((item, idx) => {
                            const ing = ingredients.find(i => i.id === item.ingredientId);
                            if (!ing) return null;
                            const itemCost = ing.cost * item.quantity;

                            return (
                                <div key={idx} className="group relative mx-4 mb-3 bg-surface-light dark:bg-surface-dark p-3 rounded-xl border border-transparent hover:border-primary/30 shadow-sm transition-all">
                                    <div className="grid grid-cols-12 gap-2 items-center">
                                        <div className="col-span-5 flex flex-col justify-center">
                                            <p className="font-semibold text-[13px] text-text-main-light dark:text-text-main-dark truncate">{ing.name}</p>
                                            <p className="text-[10px] text-text-sub-light dark:text-text-sub-dark uppercase">${ing.cost.toFixed(2)}/{ing.unit}</p>
                                        </div>
                                        <div className="col-span-3 flex justify-center">
                                            <div className="bg-background-light dark:bg-background-dark rounded px-2 py-1 text-sm font-medium text-center min-w-[3rem]">
                                                {item.quantity} {ing.unit}
                                            </div>
                                        </div>
                                        <div className="col-span-3 text-right">
                                            <p className="font-bold text-text-main-light dark:text-text-main-dark">${itemCost.toFixed(2)}</p>
                                        </div>
                                        <div className="col-span-1 flex justify-end">
                                            <button
                                                onClick={() => handleRemoveIngredient(idx)}
                                                className="text-text-sub-light dark:text-text-sub-dark hover:text-red-500 transition-colors"
                                            >
                                                <span className="material-symbols-outlined text-[20px]">remove_circle_outline</span>
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Add Button OR Add Form */}
                    <div className="px-4 mt-2">
                        {!isAdding ? (
                            <button
                                onClick={() => setIsAdding(true)}
                                className="w-full py-3 border-2 border-dashed border-primary/30 hover:border-primary text-primary hover:bg-primary/5 rounded-xl flex items-center justify-center gap-2 transition-all font-medium"
                            >
                                <span className="material-symbols-outlined">add</span>
                                {t('calc.addIngredient')}
                            </button>
                        ) : (
                            <div className="bg-surface-light dark:bg-surface-dark border border-primary/30 rounded-xl p-4 shadow-sm animate-fade-in mt-2 mb-8">
                                <h4 className="text-xs font-bold uppercase text-primary tracking-wider mb-3">{t('calc.addToRecipe')}</h4>
                                <div className="space-y-3">
                                    <div>
                                        <select
                                            value={newIngId}
                                            onChange={(e) => setNewIngId(e.target.value)}
                                            className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent"
                                        >
                                            {ingredients.map(ing => (
                                                <option key={ing.id} value={ing.id}>{ing.name} (${ing.cost}/{ing.unit})</option>
                                            ))}
                                        </select>
                                    </div>
                                    <div className="flex gap-2">
                                        <div className="relative flex-1">
                                            <input
                                                type="number" step="any"
                                                placeholder="Cantidad..."
                                                value={newIngQty}
                                                onChange={(e) => setNewIngQty(e.target.value)}
                                                className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium placeholder-text-sub-light focus:outline-none focus:ring-2 focus:ring-primary"
                                            />
                                            <span className="absolute right-4 top-1/2 -translate-y-1/2 text-text-sub-light text-xs font-bold">
                                                {ingredients.find(i => i.id === newIngId)?.unit}
                                            </span>
                                        </div>
                                        <button
                                            onClick={handleAddIngredient}
                                            className="bg-primary hover:bg-primary/90 text-white rounded-xl px-5 font-bold flex items-center justify-center transition-colors shadow-sm"
                                        >
                                            {t('calc.add')}
                                        </button>
                                    </div>
                                    {addError && (
                                        <p className="text-xs text-red-500 font-medium text-center">{addError}</p>
                                    )}
                                    <button
                                        onClick={() => { setIsAdding(false); setAddError(null); }}
                                        className="w-full text-center text-xs font-medium text-text-sub-light hover:text-primary transition-colors py-1 mt-1"
                                    >
                                        {t('calc.cancel')}
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                </div>

                {/* Packaging Section */}
                <div className="mt-4 pb-4">
                    <div className="flex justify-between items-center px-4 mb-3">
                        <h3 className="text-lg font-bold text-text-main-light dark:text-text-main-dark">{t('calc.packaging') || 'Packaging'}</h3>
                        <span className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark bg-border-light/50 dark:bg-border-dark/50 px-2 py-1 rounded">
                            {packagingItems.length} {t('calc.items')} · ${packagingCostPerUnit.toFixed(2)}/{t('calc.unit') || 'ud'}
                        </span>
                    </div>

                    {packagingIngredients.length === 0 ? (
                        <div className="mx-4 px-4 py-3 bg-amber-50 dark:bg-amber-900/20 border border-amber-200 dark:border-amber-800 rounded-xl">
                            <p className="text-xs text-amber-700 dark:text-amber-400 font-medium">
                                {t('calc.noPackagingIngredients') || 'Agregá items de categoría "Packaging" en el Inventario para poder vincularlos aquí.'}
                            </p>
                        </div>
                    ) : (
                        <>
                            <div className="grid grid-cols-12 gap-2 px-4 py-2 text-xs font-semibold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">
                                <div className="col-span-5">{t('calc.item')}</div>
                                <div className="col-span-3 text-center">{t('calc.qty')}</div>
                                <div className="col-span-3 text-right">{t('calc.cost')}</div>
                                <div className="col-span-1"></div>
                            </div>

                            <div className="space-y-3">
                                {packagingItems.map((item, idx) => {
                                    const ing = ingredients.find(i => i.id === item.ingredientId);
                                    if (!ing) return null;
                                    const itemCost = ing.cost * item.quantity;
                                    return (
                                        <div key={idx} className="group relative mx-4 mb-3 bg-surface-light dark:bg-surface-dark p-3 rounded-xl border border-transparent hover:border-purple-300 dark:hover:border-purple-700 shadow-sm transition-all">
                                            <div className="grid grid-cols-12 gap-2 items-center">
                                                <div className="col-span-5 flex flex-col justify-center">
                                                    <p className="font-semibold text-[13px] text-text-main-light dark:text-text-main-dark truncate">{ing.name}</p>
                                                    <p className="text-[10px] text-text-sub-light dark:text-text-sub-dark uppercase">${ing.cost.toFixed(2)}/{ing.unit}</p>
                                                </div>
                                                <div className="col-span-3 flex justify-center">
                                                    <div className="bg-background-light dark:bg-background-dark rounded px-2 py-1 text-sm font-medium text-center min-w-[3rem]">
                                                        {item.quantity} {ing.unit}
                                                    </div>
                                                </div>
                                                <div className="col-span-3 text-right">
                                                    <p className="font-bold text-text-main-light dark:text-text-main-dark">${itemCost.toFixed(2)}</p>
                                                </div>
                                                <div className="col-span-1 flex justify-end">
                                                    <button onClick={() => handleRemovePackagingItem(idx)} className="text-text-sub-light dark:text-text-sub-dark hover:text-red-500 transition-colors">
                                                        <span className="material-symbols-outlined text-[20px]">remove_circle_outline</span>
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>

                            <div className="px-4 mt-2 mb-4">
                                {!isAddingPkg ? (
                                    <button
                                        onClick={() => setIsAddingPkg(true)}
                                        className="w-full py-3 border-2 border-dashed border-purple-300 dark:border-purple-700 hover:border-purple-500 text-purple-600 dark:text-purple-400 hover:bg-purple-50 dark:hover:bg-purple-900/20 rounded-xl flex items-center justify-center gap-2 transition-all font-medium"
                                    >
                                        <span className="material-symbols-outlined">add</span>
                                        {t('calc.addPackaging') || 'Agregar packaging'}
                                    </button>
                                ) : (
                                    <div className="bg-surface-light dark:bg-surface-dark border border-purple-300 dark:border-purple-700 rounded-xl p-4 shadow-sm animate-fade-in mt-2">
                                        <h4 className="text-xs font-bold uppercase text-purple-600 dark:text-purple-400 tracking-wider mb-3">{t('calc.addPackaging') || 'Agregar packaging'}</h4>
                                        <div className="space-y-3">
                                            <select
                                                value={newPkgId}
                                                onChange={(e) => setNewPkgId(e.target.value)}
                                                className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-3 py-3 text-sm font-medium text-text-main-light dark:text-text-main-dark focus:outline-none focus:ring-2 focus:ring-purple-400"
                                            >
                                                {packagingIngredients.map(ing => (
                                                    <option key={ing.id} value={ing.id}>{ing.name} (${ing.cost}/{ing.unit})</option>
                                                ))}
                                            </select>
                                            <div className="flex gap-2">
                                                <div className="relative flex-1">
                                                    <input
                                                        type="number" step="any"
                                                        placeholder="Cantidad..."
                                                        value={newPkgQty}
                                                        onChange={(e) => setNewPkgQty(e.target.value)}
                                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-sm font-medium focus:outline-none focus:ring-2 focus:ring-purple-400"
                                                    />
                                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 text-text-sub-light text-xs font-bold">
                                                        {packagingIngredients.find(i => i.id === newPkgId)?.unit}
                                                    </span>
                                                </div>
                                                <button onClick={handleAddPackagingItem} className="bg-purple-600 hover:bg-purple-700 text-white rounded-xl px-5 font-bold transition-colors shadow-sm">
                                                    {t('calc.add')}
                                                </button>
                                            </div>
                                            {addPkgError && <p className="text-xs text-red-500 font-medium text-center">{addPkgError}</p>}
                                            <button onClick={() => { setIsAddingPkg(false); setAddPkgError(null); }} className="w-full text-center text-xs font-medium text-text-sub-light hover:text-primary transition-colors py-1">
                                                {t('calc.cancel')}
                                            </button>
                                        </div>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </div>
            </div>

            {/* Recipe Book selector sheet */}
            {isRecipeSheetOpen && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-[60]"
                        onClick={() => setIsRecipeSheetOpen(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark rounded-t-3xl z-[60] p-6 pb-safe shadow-2xl max-h-[70vh] flex flex-col">
                        <div className="flex justify-center mb-4">
                            <div className="w-10 h-1.5 bg-slate-200 dark:bg-white/20 rounded-full"></div>
                        </div>
                        <h2 className="text-xl font-black mb-4">{t('calc.selectRecipe')}</h2>
                        {recipesBook.length === 0 ? (
                            <p className="text-center text-text-sub-light dark:text-text-sub-dark text-sm py-6">{t('calc.noRecipesBook')}</p>
                        ) : (
                            <div className="overflow-y-auto flex-1 space-y-2">
                                {recipesBook.map(r => (
                                    <button
                                        key={r.id}
                                        onClick={() => parseAndImport(r)}
                                        className="w-full flex items-center gap-3 p-3 bg-background-light dark:bg-background-dark rounded-xl border border-border-light dark:border-border-dark hover:border-primary/40 text-left transition-all active:scale-[0.98]"
                                    >
                                        <BookOpen size={18} className="text-primary shrink-0" />
                                        <div className="flex-1 min-w-0">
                                            <p className="text-sm font-bold text-text-main-light dark:text-text-main-dark truncate">{r.name}</p>
                                            <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{(r.ingredients || []).length} ingredientes</p>
                                        </div>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </>
            )}

            <ConfirmDialog
                open={confirmSyncPrice}
                title={t('calc.syncConfirmTitle')}
                message={`$${targetPrice.toFixed(2)}`}
                confirmLabel={t('calc.syncPrice')}
                variant="primary"
                onConfirm={confirmSync}
                onCancel={() => setConfirmSyncPrice(false)}
            />

            {/* Fixed Bottom Summary Card */}
            <div className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark border-t border-border-light dark:border-border-dark shadow-[0_-4px_6px_-1px_rgba(0,0,0,0.1)] z-20">
                {/* Toggle handle */}
                <button
                    onClick={() => setIsSummaryExpanded(v => !v)}
                    className="w-full flex items-center justify-between px-4 pt-3 pb-2"
                >
                    <span className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">
                        {t('calc.suggestedPrice')}
                    </span>
                    <div className="flex items-center gap-2">
                        <span className="text-xl font-bold text-primary">${targetPrice.toFixed(2)}</span>
                        {isSummaryExpanded
                            ? <ChevronDown size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                            : <ChevronUp size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                        }
                    </div>
                </button>

                {/* Expandable detail */}
                {isSummaryExpanded && (
                    <div className="px-4 pb-8 space-y-2">
                        <div className="w-full h-px bg-border-light dark:bg-border-dark mb-3"></div>

                        {/* Recipe base cost */}
                        <div className="flex justify-between items-center">
                            <p className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">{t('calc.prodCost')}</p>
                            <p className="text-base font-semibold text-text-main-light dark:text-text-main-dark">${productionCost.toFixed(2)}</p>
                        </div>

                        {/* Packaging cost */}
                        <div className="flex justify-between items-center">
                            <p className="text-sm font-medium text-purple-500 dark:text-purple-400">{t('calc.packagingCost')}</p>
                            <p className="text-sm font-semibold text-purple-500 dark:text-purple-400">+${packagingCostPerUnit.toFixed(2)}</p>
                        </div>

                        {/* Other expenses */}
                        <div className="flex justify-between items-center">
                            <p className="text-sm font-medium text-amber-500 dark:text-amber-400">{t('calc.otherExpenses').split('—')[0].trim()}</p>
                            <p className="text-sm font-semibold text-amber-500 dark:text-amber-400">+${otherExpenses.toFixed(2)}</p>
                        </div>

                        {/* Cost per unit */}
                        <div className="flex justify-between items-center">
                            <p className="text-sm font-medium text-text-sub-light dark:text-text-sub-dark">{t('calc.costPerUnit')}</p>
                            <p className="text-base font-bold text-text-main-light dark:text-text-main-dark">${costPerUnit.toFixed(2)}</p>
                        </div>

                        {/* Total scaled cost */}
                        {targetQty > 1 && (
                            <div className="flex justify-between items-center bg-primary/8 dark:bg-primary/15 rounded-xl px-3 py-2">
                                <p className="text-sm font-bold text-primary">{t('calc.totalScaledCost').replace('N', String(targetQty))}</p>
                                <p className="text-base font-bold text-primary">${totalScaledCost.toFixed(2)}</p>
                            </div>
                        )}

                        {/* Margin badge */}
                        <div className="flex justify-between items-center pt-1">
                            <span className={`text-xs font-bold px-2 py-0.5 rounded ${margin >= 50 ? 'bg-green-100 dark:bg-green-900/30 text-green-700 dark:text-green-400' : 'bg-orange-100 dark:bg-orange-900/30 text-orange-700 dark:text-orange-400'}`}>
                                {margin >= 50 ? t('calc.highMargin') : t('calc.standardMargin')}
                            </span>
                            <p className="text-[10px] text-text-sub-light dark:text-text-sub-dark">por unidad</p>
                        </div>

                        {/* Warning / Apply button if price mismatches */}
                        {Math.abs(actualPrice - targetPrice) > 0.05 && (
                            <div className="bg-primary/5 rounded-xl p-3 border border-primary/20 flex items-center justify-between animate-fade-in transition-all">
                                <div className="flex flex-col pr-2">
                                    <span className="text-[10px] font-semibold text-primary/80 uppercase tracking-widest">{t('calc.currentMenuPrice')}</span>
                                    <span className="text-sm font-bold text-text-main-light dark:text-text-main-dark line-through opacity-70 mb-0.5">${actualPrice.toFixed(2)}</span>
                                </div>
                                <button
                                    onClick={handleUpdateMenuPrice}
                                    className="bg-primary hover:bg-primary/90 text-white text-xs font-bold px-3 py-2 rounded-lg shadow-sm transition-all active:scale-95 whitespace-nowrap flex items-center gap-1"
                                >
                                    <span className="material-symbols-outlined text-[16px]">sync</span>
                                    {t('calc.syncPrice')}
                                </button>
                            </div>
                        )}
                    </div>
                )}
            </div>
        </div>
    );
}
