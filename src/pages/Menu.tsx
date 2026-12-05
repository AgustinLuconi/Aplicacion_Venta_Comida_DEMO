import { useState, useEffect, useRef, useMemo } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { onSnapshot, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';
import { userCol, userDoc } from '../utils/db';
import { Search, X, Calculator, Edit2, Trash2, ArrowUpDown, ImagePlus, Check, BookOpen, ArrowLeft, ChevronRight, Plus, AlertCircle } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { useLanguage } from '../contexts/LanguageContext';
import { validateImageFile } from '../utils/formatting';
import ConfirmDialog from '../components/ConfirmDialog';
import type { Product, Ingredient } from '../types';

interface RecipeOption {
    id: string;
    name: string;
    image: string;
    description?: string;
    category?: string;
}

type SortOption = 'default' | 'name-asc' | 'price-asc' | 'price-desc';

export default function Menu() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [products, setProducts] = useState<Product[]>([]);
    const [loading, setLoading] = useState(true);
    const [activeCategory, setActiveCategory] = useState('Todos');
    const [isSearching, setIsSearching] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    const [sortBy, setSortBy] = useState<SortOption>('default');
    const [showSortPanel, setShowSortPanel] = useState(false);

    // Form state
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        price: '',
        category: 'Burgers',
        description: '',
    });
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);
    const [existingImage, setExistingImage] = useState<string>('');
    const [uploadProgress, setUploadProgress] = useState(0);
    const [isSaving, setIsSaving] = useState(false);
    const fileInputRef = useRef<HTMLInputElement>(null);

    // Recipe import state
    const [isRecipePickerOpen, setIsRecipePickerOpen] = useState(false);
    const [recipeOptions, setRecipeOptions] = useState<RecipeOption[]>([]);

    // Context menu state
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);

    // Delete confirmation
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; productId: string }>({ open: false, productId: '' });
    const [formError, setFormError] = useState<string | null>(null);

    const [ingredients, setIngredients] = useState<Ingredient[]>([]);

    useEffect(() => {
        const unsubProducts = onSnapshot(
            userCol('products'),
            (snapshot) => {
                const fetched = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Product[];
                setProducts(fetched);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading products:", error);
                setLoading(false);
            }
        );
        const unsubIngredients = onSnapshot(
            userCol('ingredients'),
            (snapshot) => {
                setIngredients(snapshot.docs.map(d => ({ id: d.id, ...d.data() } as Ingredient)));
            },
            (error) => console.error("Error loading ingredients for menu:", error)
        );
        return () => { unsubProducts(); unsubIngredients(); };
    }, []);

    useEffect(() => {
        if (!isRecipePickerOpen) return;
        const unsub = onSnapshot(
            userCol('recipes'),
            (snap) => {
                setRecipeOptions(snap.docs.map(d => ({ id: d.id, ...d.data() } as RecipeOption)));
            },
            (error) => console.error("Error loading recipes for menu:", error)
        );
        return () => unsub();
    }, [isRecipePickerOpen]);

    const handleImportRecipe = (recipe: RecipeOption) => {
        setFormData(prev => ({
            ...prev,
            name: recipe.name,
            description: recipe.description ?? '',
            category: recipe.category ?? prev.category,
        }));
        setExistingImage(recipe.image ?? '');
        setImageFile(null);
        setImagePreview(null);
        setIsRecipePickerOpen(false);
    };

    const dynamicCategories = ['Todos', ...Array.from(new Set(products.map(p => p.category)))];

    const filteredProducts = useMemo(() => products
        .filter(p => {
            const matchesCategory = activeCategory === 'Todos' || p.category === activeCategory;
            const matchesSearch = p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
                (p.description ?? '').toLowerCase().includes(searchQuery.toLowerCase());
            return matchesCategory && matchesSearch;
        })
        .sort((a, b) => {
            if (sortBy === 'name-asc') return a.name.localeCompare(b.name);
            if (sortBy === 'price-asc') return a.price - b.price;
            if (sortBy === 'price-desc') return b.price - a.price;
            return 0;
        }), [products, activeCategory, searchQuery, sortBy]);

    // Calculate product margin map
    const marginMap = useMemo(() => {
        const map: Record<string, { cost: number; margin: number } | null> = {};
        products.forEach(p => {
            if (!p.recipe || p.recipe.length === 0) {
                map[p.id] = null;
                return;
            }
            const ingCost = p.recipe.reduce((acc, item) => {
                const ing = ingredients.find(i => i.id === item.ingredientId);
                return acc + (ing ? ing.cost * item.quantity : 0);
            }, 0);
            const pkgCost = (p.packagingItems || []).reduce((acc, item) => {
                const ing = ingredients.find(i => i.id === item.ingredientId);
                return acc + (ing ? ing.cost * item.quantity : 0);
            }, 0);
            const yieldVal = p.recipeYield || 1;
            const unitCost = (ingCost + pkgCost) / yieldVal + (p.otherExpenses || 0);
            if (p.price <= 0) {
                map[p.id] = null;
            } else {
                const margin = ((p.price - unitCost) / p.price) * 100;
                map[p.id] = { cost: unitCost, margin };
            }
        });
        return map;
    }, [products, ingredients]);

    const handleImageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file) return;
        const error = validateImageFile(file);
        if (error) {
            setFormError(error);
            e.target.value = '';
            return;
        }
        setFormError(null);
        setImageFile(file);
        setImagePreview(URL.createObjectURL(file));
    };

    const openFormNew = () => {
        setEditingId(null);
        setFormData({ name: '', price: '', category: 'Burgers', description: '' });
        setImageFile(null);
        setImagePreview(null);
        setExistingImage('');
        setUploadProgress(0);
        setFormError(null);
        setIsRecipePickerOpen(false);
        setIsFormOpen(true);
    };

    const openFormEdit = (p: Product) => {
        setEditingId(p.id);
        setFormData({
            name: p.name,
            price: p.price.toString(),
            category: p.category,
            description: p.description,
        });
        setImageFile(null);
        setImagePreview(null);
        setExistingImage(p.image || '');
        setUploadProgress(0);
        setFormError(null);
        setIsFormOpen(true);
        setOpenMenuId(null);
    };

    const handleDelete = (id: string) => {
        setConfirmDelete({ open: true, productId: id });
        setOpenMenuId(null);
    };

    const confirmDeleteProduct = async () => {
        await deleteDoc(userDoc('products', confirmDelete.productId));
        setConfirmDelete({ open: false, productId: '' });
    };

    const handleSave = async () => {
        if (!formData.name.trim() || !formData.price || !formData.category) {
            setFormError(t('menu.validationError') || 'Completá nombre, precio y categoría');
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            let imageUrl = existingImage;
            if (imageFile) {
                try {
                    const fileRef = ref(storage, `products/${Date.now()}_${imageFile.name}`);
                    const uploadTask = uploadBytesResumable(fileRef, imageFile);
                    await new Promise<void>((resolve, reject) => {
                        uploadTask.on(
                            'state_changed',
                            (snap) => setUploadProgress(Math.round((snap.bytesTransferred / snap.totalBytes) * 100)),
                            reject,
                            async () => {
                                imageUrl = await getDownloadURL(uploadTask.snapshot.ref);
                                resolve();
                            }
                        );
                    });
                } catch (storageErr) {
                    console.warn("Storage upload failed, continuing with fallback image:", storageErr);
                    if (!imageUrl) {
                        imageUrl = 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?q=80&w=500&auto=format&fit=crop';
                    }
                }
            }

            const payload = {
                name: formData.name.trim(),
                price: parseFloat(formData.price) || 0,
                category: formData.category,
                description: formData.description.trim(),
                image: imageUrl,
            };

            if (editingId) {
                await updateDoc(userDoc('products', editingId), payload);
            } else {
                await addDoc(userCol('products'), payload);
            }
            setIsFormOpen(false);
        } catch (error) {
            console.error("Error saving product:", error);
            setFormError(t('menu.saveError') || 'Error al guardar el producto');
        } finally {
            setIsSaving(false);
            setUploadProgress(0);
        }
    };

    const SORT_OPTIONS: { key: SortOption; label: string }[] = [
        { key: 'default', label: t('menu.sortDefault') },
        { key: 'name-asc', label: t('menu.sortName') },
        { key: 'price-asc', label: t('menu.sortPriceAsc') },
        { key: 'price-desc', label: t('menu.sortPriceDesc') },
    ];

    const currentImageDisplay = imagePreview || existingImage;

    const { requestClose, dialog: discardDialog } = useUnsavedChanges(isFormOpen, { editingId, formData, newImage: !!imageFile, existingImage }, () => setIsFormOpen(false));

    return (
        <div className="bg-background-light dark:bg-background-dark font-display antialiased min-h-screen flex flex-col relative overflow-hidden">
            {/* Overlay to close sort panel */}
            {showSortPanel && (
                <div
                    className="fixed inset-0 z-40"
                    onClick={() => setShowSortPanel(false)}
                />
            )}

            {/* Header */}
            <header className={`sticky top-0 ${showSortPanel ? 'z-50' : 'z-20'} bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm transition-colors duration-300 pt-safe`}>
                <div className="px-4 py-2 flex items-center justify-between min-h-[56px]">
                    {!isSearching ? (
                        <>
                            <div className="flex items-center gap-2">
                                <BackButton className="-ml-2" />
                                <div>
                                    <h1 className="text-text-main-light dark:text-text-main-dark text-2xl font-bold tracking-tight">
                                        {t('menu.catalogTitle')}
                                    </h1>
                                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark font-medium">
                                        {filteredProducts.length} {t('menu.productsCount')}
                                    </p>
                                </div>
                            </div>
                            <div className="flex items-center gap-1.5">
                                <button
                                    onClick={openFormNew}
                                    className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-primary text-white text-xs font-bold shadow-md shadow-primary/20 hover:bg-primary/90 active:scale-95 transition-all"
                                >
                                    <Plus size={16} />
                                    <span>{t('menu.newProduct')}</span>
                                </button>
                                <button
                                    onClick={() => setIsSearching(true)}
                                    className="p-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-text-main-light dark:text-text-main-dark transition-colors"
                                >
                                    <Search size={22} />
                                </button>
                                <div className="relative z-50">
                                    <button
                                        onClick={() => setShowSortPanel(!showSortPanel)}
                                        className={`p-2 rounded-full transition-colors ${
                                            sortBy !== 'default'
                                                ? 'bg-primary/10 text-primary'
                                                : 'hover:bg-black/5 dark:hover:bg-white/10 text-text-main-light dark:text-text-main-dark'
                                        }`}
                                    >
                                        <ArrowUpDown size={22} />
                                    </button>
                                    {showSortPanel && (
                                        <div className="absolute top-12 right-0 bg-surface-light dark:bg-surface-dark rounded-2xl shadow-xl border border-border-light dark:border-border-dark overflow-hidden w-52 animate-fade-in origin-top-right">
                                            <p className="px-4 pt-3 pb-2 text-xs font-bold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">
                                                {t('menu.sortBy')}
                                            </p>
                                            {SORT_OPTIONS.map(option => (
                                                <button
                                                    key={option.key}
                                                    onClick={() => { setSortBy(option.key); setShowSortPanel(false); }}
                                                    className={`w-full text-left px-4 py-3 text-sm flex items-center justify-between transition-colors ${
                                                        sortBy === option.key
                                                            ? 'text-primary font-bold bg-primary/5'
                                                            : 'text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5'
                                                    }`}
                                                >
                                                    {option.label}
                                                    {sortBy === option.key && <Check size={16} className="text-primary" />}
                                                </button>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </>
                    ) : (
                        <div className="flex items-center w-full gap-2">
                            <div className="flex-1 flex items-center bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-full px-4 py-2">
                                <Search size={20} className="text-text-sub-light dark:text-text-sub-dark mr-2 shrink-0" />
                                <input
                                    autoFocus
                                    type="text"
                                    placeholder={t('menu.searchPlaceholder')}
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="bg-transparent border-none outline-none w-full text-base font-medium text-text-main-light dark:text-text-main-dark"
                                />
                            </div>
                            <button
                                onClick={() => { setIsSearching(false); setSearchQuery(''); }}
                                className="p-2 shrink-0 rounded-full hover:bg-black/5 dark:hover:bg-white/10 text-text-main-light dark:text-text-main-dark transition-colors"
                            >
                                <X size={24} />
                            </button>
                        </div>
                    )}
                </div>

                {/* Category Chips */}
                <div className="flex gap-2 px-4 py-2 overflow-x-auto no-scrollbar pb-4">
                    {dynamicCategories.map(category => (
                        <button
                            key={category}
                            onClick={() => setActiveCategory(category)}
                            className={`flex shrink-0 items-center gap-1.5 rounded-full px-4 py-2 text-sm font-semibold transition-all active:scale-95 ${
                                activeCategory === category
                                    ? 'bg-primary text-white shadow-md shadow-primary/30'
                                    : 'bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-text-main-light dark:text-text-main-dark hover:border-primary/40 hover:text-primary'
                            }`}
                        >
                            {t(`cat.${category}`)}
                        </button>
                    ))}
                </div>
            </header>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto px-4 pb-28 pt-2">
                {loading ? (
                    <div className="flex flex-col items-center justify-center pt-20">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary mb-4" />
                        <p className="text-sm font-bold text-text-sub-light dark:text-text-sub-dark">{t('menu.loading')}</p>
                    </div>
                ) : filteredProducts.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-16 pb-12 gap-3 text-center px-4 animate-fade-in">
                        <div className="w-16 h-16 rounded-3xl bg-primary/10 flex items-center justify-center mb-1 text-primary">
                            <span className="material-symbols-outlined text-4xl">restaurant_menu</span>
                        </div>
                        <p className="font-bold text-lg text-text-main-light dark:text-text-main-dark">{t('menu.noProducts')}</p>
                        <p className="text-sm text-text-sub-light dark:text-text-sub-dark max-w-xs">{t('menu.noProductsCategory')}</p>
                        <button
                            onClick={openFormNew}
                            className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-white text-sm font-bold shadow-lg shadow-primary/25 active:scale-95 transition-all"
                        >
                            <Plus size={18} />
                            {t('menu.newProduct')}
                        </button>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-4 gap-3">
                        {filteredProducts.map((product, index) => (
                            <div
                                key={product.id}
                                className="group bg-surface-light dark:bg-surface-dark rounded-2xl overflow-hidden
                                    shadow-sm border border-border-light dark:border-border-dark flex flex-col
                                    transition-all duration-300 ease-out
                                    hover:-translate-y-1.5 hover:shadow-xl hover:shadow-black/10 dark:hover:shadow-black/40
                                    hover:border-primary/25 dark:hover:border-primary/30
                                    active:scale-[0.97] active:shadow-sm
                                    animate-fade-in-up cursor-pointer"
                                style={{ animationDelay: `${Math.min(index * 55, 300)}ms` }}
                            >
                                {/* Image with gradient overlay */}
                                <div className="relative w-full aspect-[4/3] overflow-hidden bg-gray-100 dark:bg-gray-800">
                                    {product.image ? (
                                        <img
                                            src={product.image}
                                            alt={product.name}
                                            loading="lazy"
                                            className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-110"
                                        />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <span className="material-symbols-outlined text-4xl text-gray-300 dark:text-gray-600">image</span>
                                        </div>
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-black/10 to-transparent
                                        transition-opacity duration-300 group-hover:from-black/70" />

                                    {/* Price badge */}
                                    <div className="absolute bottom-2 left-2">
                                        <span className="bg-primary text-white text-xs font-bold px-2.5 py-1 rounded-xl shadow-lg
                                            transition-all duration-300 group-hover:scale-110 group-hover:shadow-primary/50 group-hover:shadow-md inline-block">
                                            ${product.price.toFixed(2)}
                                        </span>
                                    </div>

                                    {/* Options button */}
                                    <div className="absolute top-2 right-2">
                                        <button
                                            onClick={() => setOpenMenuId(openMenuId === product.id ? null : product.id)}
                                            className="w-8 h-8 rounded-full bg-black/40 backdrop-blur-sm flex items-center justify-center text-white shadow-sm
                                                transition-all duration-200 hover:bg-black/65 hover:scale-110 active:scale-90"
                                        >
                                            <span className="material-symbols-outlined text-[18px]">more_horiz</span>
                                        </button>
                                        {openMenuId === product.id && (
                                            <div className="absolute top-10 right-0 bg-surface-light dark:bg-surface-dark rounded-xl shadow-xl border border-border-light dark:border-border-dark overflow-hidden w-44 animate-fade-in origin-top-right z-30">
                                                <button
                                                    onClick={() => navigate(`/cost-calculator/${product.id}`)}
                                                    className="w-full text-left px-3 py-2.5 text-sm font-bold text-text-main-light dark:text-text-main-dark hover:text-primary hover:bg-primary/10 flex items-center gap-2"
                                                >
                                                    <Calculator size={14} /> {t('menu.calcCost')}
                                                </button>
                                                <button
                                                    onClick={() => openFormEdit(product)}
                                                    className="w-full text-left px-3 py-2.5 text-sm font-bold text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5 flex items-center gap-2"
                                                >
                                                    <Edit2 size={14} /> {t('menu.edit')}
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(product.id)}
                                                    className="w-full text-left px-3 py-2.5 text-sm font-bold text-red-500 hover:bg-red-50 dark:hover:bg-red-900/10 flex items-center gap-2"
                                                >
                                                    <Trash2 size={14} /> {t('menu.delete')}
                                                </button>
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* Card content */}
                                <div className="p-3 flex flex-col gap-0.5 flex-1">
                                    <h3 className="font-bold text-sm text-text-main-light dark:text-text-main-dark leading-tight line-clamp-2
                                        transition-colors duration-200 group-hover:text-primary">
                                        {product.name}
                                    </h3>
                                    <span className="text-xs text-text-sub-light dark:text-text-sub-dark transition-colors duration-200">
                                        {t(`cat.${product.category}`)}
                                    </span>
                                    {product.id in marginMap && (
                                        marginMap[product.id] === null
                                            ? <span className="text-[10px] text-text-sub-light dark:text-text-sub-dark mt-0.5">{t('menu.noCosting')}</span>
                                            : <span className={`mt-0.5 self-start text-[10px] font-bold px-1.5 py-0.5 rounded-full ${
                                                marginMap[product.id]!.margin >= 50
                                                    ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                                    : marginMap[product.id]!.margin >= 30
                                                        ? 'bg-amber-100 text-amber-700 dark:bg-amber-900/30 dark:text-amber-400'
                                                        : 'bg-red-100 text-red-700 dark:bg-red-900/30 dark:text-red-400'
                                            }`}>
                                                {marginMap[product.id]!.margin.toFixed(0)}% {t('menu.margin')}
                                            </span>
                                    )}
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </main>

            {/* Floating Action Button */}
            <div className="fixed bottom-24 right-6 z-30">
                <button
                    onClick={openFormNew}
                    className="group flex h-14 w-14 items-center justify-center rounded-full bg-primary shadow-lg shadow-primary/40 transition-all hover:scale-105 active:scale-95"
                >
                    <span className="material-symbols-outlined text-white text-3xl transition-transform group-hover:rotate-90">add</span>
                </button>
            </div>

            {/* Delete Confirmation */}
            <ConfirmDialog
                open={confirmDelete.open}
                title={t('menu.deleteConfirmFull')}
                confirmLabel={t('menu.delete')}
                onConfirm={confirmDeleteProduct}
                onCancel={() => setConfirmDelete({ open: false, productId: '' })}
            />

            {/* Product Form Side Panel */}
            {isFormOpen && (
                <div className="fixed inset-0 z-50">
                    <div className="relative bg-surface-light dark:bg-surface-dark w-full h-full md:max-w-2xl md:mx-auto md:shadow-2xl flex flex-col overflow-hidden">
                        <header className="flex items-center justify-between px-4 py-3 bg-background-light dark:bg-background-dark border-b border-border-light dark:border-border-dark shrink-0">
                            <button
                                onClick={requestClose}
                                className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-gray-200 dark:hover:bg-gray-800 text-text-main-light dark:text-text-main-dark transition-colors"
                            >
                                <X size={22} />
                            </button>
                            <h1 className="text-base font-bold text-text-main-light dark:text-text-main-dark">
                                {editingId ? t('menu.editProduct') : t('menu.newProduct')}
                            </h1>
                            <button
                                onClick={handleSave}
                                disabled={isSaving}
                                className="text-primary font-bold text-sm px-2 py-1 disabled:opacity-50"
                            >
                                {isSaving
                                    ? (uploadProgress > 0 && uploadProgress < 100 ? `${uploadProgress}%` : '...')
                                    : t('menu.save')
                                }
                            </button>
                        </header>

                        {/* Recipe Picker Overlay */}
                        {isRecipePickerOpen && (
                            <div className="absolute inset-0 bg-surface-light dark:bg-surface-dark z-10 flex flex-col">
                                <div className="flex items-center gap-3 px-4 py-3 border-b border-border-light dark:border-border-dark shrink-0">
                                    <button
                                        onClick={() => setIsRecipePickerOpen(false)}
                                        className="p-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors"
                                    >
                                        <ArrowLeft size={20} />
                                    </button>
                                    <h2 className="text-base font-bold">Importar desde receta</h2>
                                </div>
                                <div className="flex-1 overflow-y-auto p-4 space-y-3">
                                    {recipeOptions.length === 0 ? (
                                        <div className="flex flex-col items-center justify-center py-16 gap-3 text-center">
                                            <BookOpen size={36} className="text-slate-300 dark:text-slate-600" />
                                            <p className="text-sm text-text-sub-light dark:text-text-sub-dark font-medium">No hay recetas guardadas</p>
                                        </div>
                                    ) : recipeOptions.map(recipe => (
                                        <button
                                            key={recipe.id}
                                            onClick={() => handleImportRecipe(recipe)}
                                            className="w-full flex items-center gap-3 p-3 rounded-xl bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark hover:border-primary/40 active:scale-[0.98] transition-all text-left"
                                        >
                                            <div className="w-14 h-14 rounded-xl overflow-hidden bg-slate-100 dark:bg-slate-800 shrink-0">
                                                {recipe.image ? (
                                                    <img src={recipe.image} alt={recipe.name} className="w-full h-full object-cover" />
                                                ) : (
                                                    <div className="w-full h-full flex items-center justify-center">
                                                        <BookOpen size={20} className="text-slate-400" />
                                                    </div>
                                                )}
                                            </div>
                                            <div className="flex-1 min-w-0">
                                                <p className="font-bold text-sm text-text-main-light dark:text-text-main-dark truncate">{recipe.name}</p>
                                                {recipe.category && (
                                                    <p className="text-xs text-text-sub-light dark:text-text-sub-dark">{t(`cat.${recipe.category}`)}</p>
                                                )}
                                            </div>
                                            <ChevronRight size={16} className="text-text-sub-light dark:text-text-sub-dark shrink-0" />
                                        </button>
                                    ))}
                                </div>
                            </div>
                        )}

                        <div className="flex-1 overflow-y-auto p-4 space-y-5 pb-28 pb-safe">
                            {formError && (
                                <div className="p-3.5 bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold rounded-xl flex items-center gap-2.5 animate-fade-in">
                                    <AlertCircle size={18} className="shrink-0" />
                                    <span>{formError}</span>
                                </div>
                            )}

                            {/* Import from recipe */}
                            <button
                                onClick={() => setIsRecipePickerOpen(true)}
                                className="w-full flex items-center justify-center gap-2 py-2.5 rounded-xl border border-dashed border-primary/50 text-primary text-sm font-bold hover:bg-primary/5 active:scale-[0.98] transition-all"
                            >
                                <BookOpen size={16} />
                                Importar desde receta
                            </button>

                            {/* Image Picker */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">
                                    {t('menu.photo')}
                                </label>
                                <input
                                    ref={fileInputRef}
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={handleImageChange}
                                />
                                {currentImageDisplay ? (
                                    <div className="relative rounded-2xl overflow-hidden aspect-video border border-border-light dark:border-border-dark">
                                        <img
                                            src={currentImageDisplay}
                                            alt="Preview"
                                            className="w-full h-full object-cover"
                                        />
                                        <button
                                            onClick={() => fileInputRef.current?.click()}
                                            className="absolute inset-0 flex items-center justify-center bg-black/40 opacity-0 hover:opacity-100 transition-opacity"
                                        >
                                            <div className="bg-white/90 rounded-xl px-3 py-2 flex items-center gap-1.5">
                                                <ImagePlus size={16} className="text-slate-700" />
                                                <span className="text-sm font-bold text-slate-700">{t('menu.changePhoto')}</span>
                                            </div>
                                        </button>
                                    </div>
                                ) : (
                                    <button
                                        onClick={() => fileInputRef.current?.click()}
                                        className="w-full aspect-video rounded-2xl border-2 border-dashed border-border-light dark:border-border-dark bg-background-light dark:bg-background-dark flex flex-col items-center justify-center gap-2 transition-colors hover:border-primary hover:bg-primary/5"
                                    >
                                        <ImagePlus size={28} className="text-text-sub-light dark:text-text-sub-dark" />
                                        <span className="text-sm font-semibold text-text-sub-light dark:text-text-sub-dark">
                                            {t('menu.addPhoto')}
                                        </span>
                                    </button>
                                )}
                                {isSaving && uploadProgress > 0 && uploadProgress < 100 && (
                                    <div className="mt-2">
                                        <div className="h-1.5 bg-gray-200 dark:bg-gray-700 rounded-full overflow-hidden">
                                            <div
                                                className="h-full bg-primary rounded-full transition-all duration-300"
                                                style={{ width: `${uploadProgress}%` }}
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Name */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">
                                    {t('menu.name')}
                                </label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={e => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder:text-gray-400"
                                    placeholder={t('menu.namePlaceholder')}
                                />
                            </div>

                            {/* Price + Category */}
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">
                                        {t('menu.price')}
                                    </label>
                                    <div className="relative">
                                        <span className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400 font-bold">$</span>
                                        <input
                                            type="number"
                                            value={formData.price}
                                            onChange={e => setFormData({ ...formData, price: e.target.value })}
                                            className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl pl-8 pr-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                                            placeholder="0.00"
                                        />
                                    </div>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">
                                        {t('menu.category')}
                                    </label>
                                    <input
                                        type="text"
                                        value={formData.category}
                                        onChange={e => setFormData({ ...formData, category: e.target.value })}
                                        className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all"
                                    />
                                </div>
                            </div>

                            {/* Description */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-1.5">
                                    {t('menu.description')}
                                </label>
                                <textarea
                                    value={formData.description}
                                    onChange={e => setFormData({ ...formData, description: e.target.value })}
                                    className="w-full bg-background-light dark:bg-background-dark border border-border-light dark:border-border-dark rounded-xl px-4 py-3 text-text-main-light dark:text-text-main-dark focus:ring-2 focus:ring-primary focus:border-transparent outline-none transition-all placeholder:text-gray-400 resize-none"
                                    placeholder={t('menu.descPlaceholder')}
                                    rows={3}
                                />
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {discardDialog}
        </div>
    );
}
