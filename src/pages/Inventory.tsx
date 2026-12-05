import { useState, useEffect, useMemo } from 'react';
import { useUnsavedChanges } from '../hooks/useUnsavedChanges';
import { onSnapshot, addDoc, updateDoc, deleteDoc } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import { useNavigate } from 'react-router-dom';
import BackButton from '../components/BackButton';
import { FlaskConical, ShoppingCart } from 'lucide-react';
import type { Ingredient, IngredientCategory } from '../types';

const CATEGORIES = ['Secos', 'Verduras', 'Lácteos', 'Carnes', 'Packaging', 'Otro'] as const;
const UNITS = ['kg', 'g', 'L', 'ml', 'un', 'pack', 'bolsa', 'lata'];

const getCategoryIcon = (category: string) => {
    switch (category) {
        case 'Secos': return 'cookie';
        case 'Verduras': return 'grass';
        case 'Lácteos': return 'water_drop';
        case 'Carnes': return 'set_meal';
        case 'Packaging': return 'package_2';
        default: return 'inventory_2';
    }
};

const getCategoryColors = (category: string) => {
    switch (category) {
        case 'Secos': return 'bg-yellow-100 dark:bg-yellow-900/30 text-yellow-600 dark:text-yellow-400';
        case 'Verduras': return 'bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400';
        case 'Lácteos': return 'bg-blue-100 dark:bg-blue-900/30 text-blue-600 dark:text-blue-400';
        case 'Carnes': return 'bg-red-100 dark:bg-red-900/30 text-red-600 dark:text-red-400';
        case 'Packaging': return 'bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400';
        default: return 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400';
    }
};

type SortType = 'name' | 'cost-asc' | 'cost-desc' | 'category';

export default function Inventory() {
    const { t } = useLanguage();
    const navigate = useNavigate();
    const [ingredients, setIngredients] = useState<Ingredient[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [activeFilter, setActiveFilter] = useState<string>('Todos');
    const [sortBy, setSortBy] = useState<SortType>('name');
    const [showSortMenu, setShowSortMenu] = useState(false);

    // Form state
    const [isFormOpen, setIsFormOpen] = useState(false);
    const [editingId, setEditingId] = useState<string | null>(null);
    const [isSaving, setIsSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);
    const [formData, setFormData] = useState({
        name: '',
        description: '',
        cost: '',
        stock: '',
        unit: 'kg',
        category: 'Secos' as IngredientCategory
    });

    // Context menu state
    const [openMenuId, setOpenMenuId] = useState<string | null>(null);

    // Delete confirmation
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; ingredientId: string }>({ open: false, ingredientId: '' });

    useEffect(() => {
        const unsubscribe = onSnapshot(
            userCol('ingredients'),
            (snapshot) => {
                const fetched = snapshot.docs.map(doc => ({
                    id: doc.id,
                    ...doc.data()
                })) as Ingredient[];
                setIngredients(fetched);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading ingredients in Inventory:", error);
                setLoading(false);
            }
        );
        return () => unsubscribe();
    }, []);

    // Apply search, category filter, and sort — memoized to avoid recomputing on every render
    const filteredIngredients = useMemo(() => ingredients
        .filter(ing => {
            const matchSearch = ing.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                ing.category.toLowerCase().includes(searchTerm.toLowerCase());
            const matchCategory = activeFilter === 'Todos' || ing.category === activeFilter;
            return matchSearch && matchCategory;
        })
        .sort((a, b) => {
            switch (sortBy) {
                case 'name': return a.name.localeCompare(b.name);
                case 'cost-asc': return a.cost - b.cost;
                case 'cost-desc': return b.cost - a.cost;
                case 'category': return a.category.localeCompare(b.category);
                default: return 0;
            }
        }), [ingredients, searchTerm, activeFilter, sortBy]);

    const openFormNew = () => {
        setEditingId(null);
        setFormData({ name: '', description: '', cost: '', stock: '', unit: 'kg', category: 'Secos' });
        setIsFormOpen(true);
        setOpenMenuId(null);
    };

    const openFormEdit = (i: Ingredient, e: React.MouseEvent) => {
        e.stopPropagation();
        setEditingId(i.id);
        setFormData({
            name: i.name,
            description: i.description || '',
            cost: i.cost.toString(),
            stock: (i.stock || 0).toString(),
            unit: i.unit,
            category: i.category
        });
        setIsFormOpen(true);
        setOpenMenuId(null);
    };

    const handleDelete = (id: string, e: React.MouseEvent) => {
        e.stopPropagation();
        setConfirmDelete({ open: true, ingredientId: id });
        setOpenMenuId(null);
    };

    const confirmDeleteIngredient = async () => {
        await deleteDoc(userDoc('ingredients', confirmDelete.ingredientId));
        setConfirmDelete({ open: false, ingredientId: '' });
    };

    const handleSave = async () => {
        if (!formData.name.trim() || !formData.cost || !formData.unit || !formData.stock) {
            setFormError(t('inv.validationError'));
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            const payload = {
                name: formData.name.trim(),
                description: formData.description,
                cost: parseFloat(formData.cost),
                stock: parseFloat(formData.stock) || 0,
                unit: formData.unit,
                category: formData.category
            };

            if (editingId) {
                await updateDoc(userDoc('ingredients', editingId), payload);
            } else {
                await addDoc(userCol('ingredients'), payload);
            }
            setIsFormOpen(false);
        } catch (error) {
            setFormError(t('inv.saveError'));
            console.error(error);
        } finally {
            setIsSaving(false);
        }
    };

    const sortOptions: { key: SortType; label: string; icon: string }[] = [
        { key: 'name', label: t('inv.sortName'), icon: 'sort_by_alpha' },
        { key: 'cost-asc', label: t('inv.sortCostAsc'), icon: 'trending_up' },
        { key: 'cost-desc', label: t('inv.sortCostDesc'), icon: 'trending_down' },
        { key: 'category', label: t('inv.sortCategory'), icon: 'category' },
    ];

    const { requestClose, dialog: discardDialog } = useUnsavedChanges(isFormOpen, { editingId, formData }, () => setIsFormOpen(false));

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col relative">

            {/* Sticky Header with Actions, Search & Filter Chips */}
            <header className="sticky top-0 z-30 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-md border-b border-border-light/60 dark:border-border-dark/60 transition-colors duration-200 pt-safe">
                {/* Row 1: title + sort/filter button */}
                <div className="px-4 pt-3 pb-2 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                        <BackButton className="-ml-2" />
                        <h2 className="text-xl font-bold leading-tight tracking-tight text-text-main-light dark:text-text-main-dark">
                            {t('inv.titleFull')}
                        </h2>
                    </div>
                    <div className="relative">
                        <button
                            onClick={() => setShowSortMenu(!showSortMenu)}
                            className={`flex items-center justify-center w-10 h-10 rounded-full transition-colors ${
                                showSortMenu || sortBy !== 'name'
                                    ? 'bg-primary text-white shadow-sm shadow-primary/30'
                                    : 'hover:bg-black/5 dark:hover:bg-white/10 text-text-main-light dark:text-text-main-dark'
                            }`}
                            title={t('inv.sortBy')}
                        >
                            <span className="material-symbols-outlined text-[24px]">filter_list</span>
                        </button>

                        {/* Sort Menu Dropdown */}
                        {showSortMenu && (
                            <>
                                <div className="fixed inset-0 z-40 bg-black/25 backdrop-blur-xs" onClick={() => setShowSortMenu(false)} />
                                <div className="absolute top-12 right-0 w-52 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark shadow-2xl rounded-2xl z-50 overflow-hidden animate-fade-in origin-top-right">
                                    <div className="px-4 pt-3 pb-1 border-b border-border-light dark:border-border-dark/50">
                                        <p className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">{t('inv.sortBy')}</p>
                                    </div>
                                    <div className="py-1">
                                        {sortOptions.map(opt => (
                                            <button
                                                key={opt.key}
                                                onClick={() => { setSortBy(opt.key); setShowSortMenu(false); }}
                                                className={`w-full text-left px-4 py-2.5 text-sm font-medium flex items-center gap-2.5 transition-colors ${sortBy === opt.key
                                                    ? 'text-primary bg-primary/10 font-bold'
                                                    : 'text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5'
                                                    }`}
                                            >
                                                <span className="material-symbols-outlined text-[18px]">{opt.icon}</span>
                                                <span>{opt.label}</span>
                                            </button>
                                        ))}
                                    </div>
                                </div>
                            </>
                        )}
                    </div>
                </div>

                {/* Row 2: action buttons */}
                <div className="px-4 pb-2 flex gap-2">
                    <button
                        onClick={() => navigate('/production')}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-primary/10 dark:bg-primary/20 text-primary hover:bg-primary/15 dark:hover:bg-primary/30 transition-colors text-sm font-bold active:scale-95"
                    >
                        <FlaskConical size={16} />
                        {t('prod.production')}
                    </button>
                    <button
                        onClick={() => navigate('/ingredient-report')}
                        className="flex-1 flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-amber-100 dark:bg-amber-900/30 text-amber-700 dark:text-amber-400 hover:bg-amber-200 dark:hover:bg-amber-900/50 transition-colors text-sm font-bold active:scale-95"
                    >
                        <ShoppingCart size={16} />
                        {t('ingReport.purchaseReport')}
                    </button>
                </div>

                {/* Search Bar */}
                <div className="px-4 py-2">
                    <div className="relative flex items-center w-full h-11 rounded-xl focus-within:ring-2 focus-within:ring-primary/50 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark transition-all">
                        <div className="grid place-items-center h-full w-10 text-text-sub-light dark:text-text-sub-dark">
                            <span className="material-symbols-outlined text-[20px]">search</span>
                        </div>
                        <input
                            className="peer h-full w-full outline-none text-sm text-text-main-light dark:text-text-main-dark pr-2 bg-transparent placeholder-text-sub-light dark:placeholder-text-sub-dark font-medium"
                            placeholder={t('inv.searchPlaceholder')}
                            type="text"
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                        />
                        {searchTerm && (
                            <button onClick={() => setSearchTerm('')} className="pr-3 text-text-sub-light dark:text-text-sub-dark hover:text-primary">
                                <span className="material-symbols-outlined text-[18px]">close</span>
                            </button>
                        )}
                    </div>
                </div>

                {/* Category Filter Chips */}
                <div className="px-4 pb-2.5 overflow-x-auto no-scrollbar">
                    <div className="flex gap-2 min-w-max">
                        {['Todos', ...CATEGORIES].map(cat => (
                            <button
                                key={cat}
                                onClick={() => setActiveFilter(cat)}
                                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all active:scale-95 ${activeFilter === cat
                                    ? 'bg-primary text-white shadow-sm shadow-primary/20'
                                    : 'bg-surface-light dark:bg-surface-dark text-text-sub-light dark:text-text-sub-dark border border-border-light dark:border-border-dark hover:border-primary/50'
                                    }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>
                </div>
            </header>

            {/* Inventory List */}
            <main className="flex-1 overflow-y-auto pb-32 bg-background-light dark:bg-background-dark">
                {/* List Header */}
                <div className="md:grid md:grid-cols-2">
                    {[0, 1].map(col => (
                        <div
                            key={col}
                            className={`items-center justify-between px-6 md:px-4 py-2 text-xs font-semibold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider ${col === 0 ? 'flex' : 'hidden md:flex'}`}
                        >
                            <span>{t('inv.listIngredient')}</span>
                            <div className="flex gap-6">
                                <span>{t('inv.stock')}</span>
                                <span>{t('inv.listPrice')}</span>
                            </div>
                        </div>
                    ))}
                </div>

                {loading ? (
                    <div className="flex justify-center p-10">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                ) : filteredIngredients.length === 0 ? (
                    <div className="flex flex-col items-center justify-center pt-10 text-text-sub-light dark:text-text-sub-dark">
                        <span className="material-symbols-outlined text-4xl mb-4 opacity-50">inventory_2</span>
                        <p className="font-medium text-sm">{t('inv.notFound')}</p>
                        <button onClick={openFormNew} className="mt-4 text-primary font-bold text-sm">{t('inv.addNew')}</button>
                    </div>
                ) : (
                    <div className="flex flex-col divide-y divide-border-light dark:divide-border-dark md:grid md:grid-cols-2 md:divide-y-0 md:[&>*]:border-b md:[&>*]:border-border-light md:dark:[&>*]:border-border-dark">
                        {filteredIngredients.map(item => (
                            <div key={item.id} className="group flex items-center justify-between p-4 hover:bg-primary/5 dark:hover:bg-white/5 transition-colors cursor-pointer relative" onClick={() => setOpenMenuId(openMenuId === item.id ? null : item.id)}>
                                <div className="flex items-center gap-4 flex-1 min-w-0 pr-8">
                                    <div className={`flex items-center justify-center rounded-xl shrink-0 w-12 h-12 ${getCategoryColors(item.category)}`}>
                                        <span className="material-symbols-outlined text-[24px]">{getCategoryIcon(item.category)}</span>
                                    </div>
                                    <div className="flex flex-col min-w-0">
                                        <h3 className="text-base font-semibold text-text-main-light dark:text-text-main-dark truncate">{item.name}</h3>
                                        <p className="text-sm text-text-sub-light dark:text-text-sub-dark truncate">{item.description || item.category}</p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-4 shrink-0 pl-4 relative">
                                    <div className="flex flex-col items-center">
                                        <span className={`text-sm font-bold ${(item.stock || 0) < 10 ? 'text-red-500' : (item.stock || 0) < 30 ? 'text-amber-500' : 'text-green-600 dark:text-green-400'}`}>
                                            {(item.stock || 0).toFixed(1)}
                                        </span>
                                        <span className="text-[10px] text-text-sub-light dark:text-text-sub-dark">{item.unit}</span>
                                    </div>
                                    <div className="flex flex-col items-end">
                                        <span className="text-base font-bold text-text-main-light dark:text-text-main-dark">${item.cost.toFixed(2)}</span>
                                        <span className="text-xs text-text-sub-light dark:text-text-sub-dark font-medium">/{item.unit}</span>
                                    </div>
                                </div>

                                {/* Context Menu */}
                                {openMenuId === item.id && (
                                    <div className="absolute top-12 right-6 bg-surface-light dark:bg-surface-dark rounded-xl shadow-[0_4px_15px_rgba(0,0,0,0.1)] dark:shadow-black/50 border border-border-light dark:border-border-dark overflow-hidden w-36 animate-fade-in z-30 origin-top-right flex flex-col">
                                        <button onClick={(e) => openFormEdit(item, e)} className="w-full text-left px-4 py-3 text-sm font-semibold text-text-main-light dark:text-text-main-dark hover:bg-background-light dark:hover:bg-background-dark flex items-center gap-2">
                                            <span className="material-symbols-outlined text-[18px]">edit</span> {t('inv.editAction')}
                                        </button>
                                        <div className="w-full h-px bg-border-light dark:bg-border-dark"></div>
                                        <button onClick={(e) => handleDelete(item.id, e)} className="w-full text-left px-4 py-3 text-sm font-semibold text-red-600 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-900/10 flex items-center gap-2">
                                            <span className="material-symbols-outlined text-[18px]">delete</span> {t('inv.deleteAction')}
                                        </button>
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}
            </main>

            {/* FAB */}
            <div className="fixed bottom-24 right-5 z-20">
                <button
                    onClick={openFormNew}
                    className="flex w-14 h-14 items-center justify-center rounded-2xl bg-primary text-white shadow-lg shadow-primary/30 transition-transform hover:scale-105 active:scale-95"
                >
                    <span className="material-symbols-outlined text-[28px]">add</span>
                </button>
            </div>

            {/* Slide Over Form Modal */}
            {isFormOpen && (
                <div className="fixed inset-0 md:max-w-2xl md:mx-auto md:shadow-2xl bg-background-light dark:bg-background-dark z-50 flex flex-col animate-fade-in">
                    {/* Header */}
                    <header className="flex items-center justify-between p-4 bg-background-light dark:bg-background-dark sticky top-0 z-10 border-b border-border-light dark:border-border-dark">
                        <button
                            onClick={requestClose}
                            className="flex items-center justify-center w-10 h-10 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors text-text-main-light dark:text-text-main-dark"
                        >
                            <span className="material-symbols-outlined text-[24px]">close</span>
                        </button>
                        <h1 className="text-lg font-bold text-text-main-light dark:text-text-main-dark tracking-tight">
                            {editingId ? t('inv.editTitle') : t('inv.createTitle')}
                        </h1>
                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="text-primary font-bold text-base px-2 hover:opacity-80 transition-opacity disabled:opacity-50"
                        >
                            {t('inv.save')}
                        </button>
                    </header>

                    {/* Form Area */}
                    <div className="flex-1 overflow-y-auto pb-24 px-4 pt-6">
                        <div className="mb-6">
                            <h2 className="text-2xl font-bold text-text-main-light dark:text-text-main-dark mb-1">{t('inv.detailsTitle')}</h2>
                            <p className="text-sm text-text-sub-light dark:text-text-sub-dark">{t('inv.detailsSubtitle')}</p>
                        </div>

                        {formError && (
                            <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold rounded-xl flex items-center gap-2">
                                <span className="material-symbols-outlined text-[18px]">error</span>
                                <span>{formError}</span>
                            </div>
                        )}

                        <div className="space-y-5">
                            {/* Item Name */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.name')}</label>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-sub-light dark:text-text-sub-dark">
                                        <span className="material-symbols-outlined text-[20px]">grocery</span>
                                    </span>
                                    <input
                                        className="w-full pl-10 pr-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark placeholder-text-sub-light dark:placeholder-text-sub-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow text-sm"
                                        placeholder="Ej: Harina 000"
                                        value={formData.name}
                                        onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                        type="text"
                                    />
                                </div>
                            </div>

                            {/* Row: Price & Unit */}
                            <div className="flex gap-3">
                                <div className="flex-1">
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.costLabel')}</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-sub-light dark:text-text-sub-dark font-bold">$</span>
                                        <input
                                            className="w-full pl-7 pr-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark placeholder-text-sub-light dark:placeholder-text-sub-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow text-sm"
                                            placeholder="0.00"
                                            step="any"
                                            type="number"
                                            value={formData.cost}
                                            onChange={(e) => setFormData({ ...formData, cost: e.target.value })}
                                        />
                                    </div>
                                </div>
                                <div className="flex-1">
                                    <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.stock')}</label>
                                    <div className="relative">
                                        <span className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none text-text-sub-light dark:text-text-sub-dark">
                                            <span className="material-symbols-outlined text-[20px]">inventory</span>
                                        </span>
                                        <input
                                            className="w-full pl-10 pr-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark placeholder-text-sub-light dark:placeholder-text-sub-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent transition-shadow text-sm"
                                            placeholder="0"
                                            step="any"
                                            type="number"
                                            value={formData.stock}
                                            onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Unit Selection */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.unitLabel')}</label>
                                <div className="grid grid-cols-4 gap-2">
                                    {UNITS.slice(0, 8).map(u => (
                                        <button
                                            key={u}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, unit: u })}
                                            className={`px-2 py-2.5 rounded-xl text-xs font-bold text-center transition-all ${formData.unit === u
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-text-sub-light dark:text-text-sub-dark hover:border-primary/50'
                                                }`}
                                        >
                                            {u}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Category - Chip selection instead of ugly dropdown */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.category')}</label>
                                <div className="flex flex-wrap gap-2">
                                    {CATEGORIES.map(c => (
                                        <button
                                            key={c}
                                            type="button"
                                            onClick={() => setFormData({ ...formData, category: c })}
                                            className={`flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-bold transition-all ${formData.category === c
                                                ? 'bg-primary text-white shadow-sm shadow-primary/20'
                                                : 'bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark text-text-sub-light dark:text-text-sub-dark hover:border-primary/50'
                                                }`}
                                        >
                                            <span className="material-symbols-outlined text-[16px]">{getCategoryIcon(c)}</span>
                                            {c}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            {/* Notes */}
                            <div>
                                <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">{t('inv.notesLabel')}</label>
                                <textarea
                                    className="w-full px-4 py-3.5 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl text-text-main-light dark:text-text-main-dark placeholder-text-sub-light dark:placeholder-text-sub-dark focus:outline-none focus:ring-2 focus:ring-primary focus:border-transparent resize-none transition-shadow text-sm"
                                    placeholder={t('inv.notesPlaceholder')}
                                    rows={3}
                                    value={formData.description}
                                    onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Bottom Save Button */}
                    <div className="absolute bottom-0 left-0 w-full p-4 bg-gradient-to-t from-background-light via-background-light to-transparent dark:from-background-dark dark:via-background-dark pt-8">
                        <button
                            onClick={handleSave}
                            disabled={isSaving}
                            className="w-full bg-primary text-white font-bold text-lg py-4 rounded-xl shadow-lg shadow-primary/30 active:scale-[0.98] transition-all flex items-center justify-center gap-2 hover:bg-orange-600 disabled:opacity-70"
                        >
                            {isSaving ? (
                                <div className="animate-spin rounded-full h-6 w-6 border-b-2 border-white"></div>
                            ) : (
                                <>
                                    <span className="material-symbols-outlined">check</span>
                                    {t('inv.saveAndContinue')}
                                </>
                            )}
                        </button>
                    </div>
                </div>
            )}

            <style>{`
                .no-scrollbar::-webkit-scrollbar { display: none; }
                .no-scrollbar { -ms-overflow-style: none; scrollbar-width: none; }
            `}</style>

            <ConfirmDialog
                open={confirmDelete.open}
                title={t('inv.deleteConfirmMsg')}
                onConfirm={confirmDeleteIngredient}
                onCancel={() => setConfirmDelete({ open: false, ingredientId: '' })}
            />
            {discardDialog}
        </div>
    );
}
