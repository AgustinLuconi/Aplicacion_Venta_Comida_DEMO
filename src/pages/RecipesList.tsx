import { useState, useEffect, useMemo } from 'react';
import { onSnapshot, deleteDoc } from 'firebase/firestore';
import { userCol, userDoc } from '../utils/db';
import { BookOpen, Search, ArrowLeft, Trash2, Play } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useLanguage } from '../contexts/LanguageContext';
import ConfirmDialog from '../components/ConfirmDialog';
import type { Recipe } from '../types';

export default function RecipesList() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [recipes, setRecipes] = useState<Recipe[]>([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [confirmDelete, setConfirmDelete] = useState<{ open: boolean; recipeId: string; recipeName: string }>({ open: false, recipeId: '', recipeName: '' });

    useEffect(() => {
        const unsubscribe = onSnapshot(
            userCol('recipes'),
            (snapshot) => {
                const fetched = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })) as Recipe[];
                fetched.sort((a, b) => (a.name || '').localeCompare(b.name || ''));
                setRecipes(fetched);
                setLoading(false);
            },
            (error) => {
                console.error("Error loading recipes:", error);
                setLoading(false);
            }
        );
        return () => unsubscribe();
    }, []);

    const filteredRecipes = useMemo(() => recipes.filter(r =>
        r.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.category?.toLowerCase().includes(searchTerm.toLowerCase()) ||
        r.description?.toLowerCase().includes(searchTerm.toLowerCase())
    ), [recipes, searchTerm]);

    const handleDelete = (e: React.MouseEvent, id: string, name: string) => {
        e.stopPropagation();
        setConfirmDelete({ open: true, recipeId: id, recipeName: name });
    };

    const confirmDeleteRecipe = async () => {
        try {
            await deleteDoc(userDoc('recipes', confirmDelete.recipeId));
        } catch (error) {
            console.error("Error eliminando receta: ", error);
        }
        setConfirmDelete({ open: false, recipeId: '', recipeName: '' });
    };

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col pb-safe">
            <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm px-6 pt-safe pb-4 flex items-center shadow-sm">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors text-slate-800 dark:text-white"
                >
                    <ArrowLeft size={24} />
                </button>
                <div className="flex-1 ml-2">
                    <h1 className="text-xl font-black tracking-tight text-slate-900 dark:text-white">{t('recipes.title')}</h1>
                    <p className="text-xs font-medium text-text-sub-light dark:text-text-sub-dark">{t('recipes.subtitle')}</p>
                </div>
                <button
                    onClick={() => navigate('/create-entry?tab=dish')}
                    className="w-10 h-10 flex items-center justify-center bg-primary text-white rounded-xl shadow-lg shadow-primary/20 active:scale-95 transition-transform"
                >
                    <span className="material-symbols-outlined">post_add</span>
                </button>
            </header>

            <main className="flex-1 px-4 py-4">
                <div className="relative flex items-center w-full mb-6">
                    <span className="absolute left-3 text-slate-400"><Search size={20} /></span>
                    <input
                        className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-xl py-3 pl-10 pr-4 focus:ring-2 focus:ring-primary/50 text-sm"
                        placeholder={t('recipes.searchPlaceholder')}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                    />
                </div>

                {loading ? (
                    <div className="flex justify-center p-10"><div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div></div>
                ) : filteredRecipes.length === 0 ? (
                    <div className="text-center p-10 bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark">
                        <BookOpen className="mx-auto h-12 w-12 text-slate-300 dark:text-slate-600 mb-3" />
                        <h3 className="text-base font-bold mb-1">{t('recipes.noRecipes')}</h3>
                        <p className="text-sm text-text-sub-light dark:text-text-sub-dark mb-4">{t('recipes.noRecipesText')}</p>
                        <button onClick={() => navigate('/create-entry?tab=dish')} className="text-primary font-semibold text-sm">{t('recipes.createFirst')}</button>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                        {filteredRecipes.map(recipe => (
                            <div
                                key={recipe.id}
                                onClick={() => navigate(`/recipe/${recipe.id}`)}
                                className="overflow-hidden bg-surface-light dark:bg-surface-dark rounded-2xl border border-border-light dark:border-border-dark flex flex-col active:scale-[0.98] transition-all cursor-pointer group hover:shadow-lg hover:border-primary/30"
                            >
                                <div className="h-32 w-full relative bg-slate-100 dark:bg-slate-800">
                                    {recipe.image ? (
                                        <img src={recipe.image} alt={recipe.name} className="w-full h-full object-cover" loading="lazy" />
                                    ) : (
                                        <div className="w-full h-full flex items-center justify-center">
                                            <BookOpen className="text-slate-300 dark:text-slate-600 w-10 h-10" />
                                        </div>
                                    )}
                                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div>
                                    <div className="absolute bottom-3 left-4 right-4 text-white flex justify-between items-end">
                                        <div>
                                            <span className="text-[10px] uppercase font-black tracking-wider text-orange-400 bg-orange-400/20 px-2 py-0.5 rounded-full">{recipe.category}</span>
                                            <h3 className="font-bold text-lg leading-tight mt-1 truncate">{recipe.name}</h3>
                                        </div>
                                    </div>
                                    <button
                                        onClick={(e) => handleDelete(e, recipe.id, recipe.name)}
                                        className="absolute top-2 right-2 p-2 bg-black/30 hover:bg-red-500/80 rounded-full text-white backdrop-blur-sm transition-colors"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                </div>
                                <div className="p-4 flex items-center justify-between">
                                    <div className="flex gap-4 text-sm font-semibold text-slate-600 dark:text-slate-300">
                                        <span className="flex items-center gap-1.5"><span className="material-symbols-outlined text-[16px] text-primary">schedule</span> {(recipe.prepTime || 0) + (recipe.cookTime || 0)} min</span>
                                        <span className="flex items-center gap-1.5"><span className="material-symbols-outlined text-[16px] text-primary">restaurant</span> {recipe.servings || 1} pax</span>
                                    </div>
                                    <div className="flex items-center gap-1.5 text-primary text-sm font-bold bg-primary/10 px-3 py-1.5 rounded-full group-hover:bg-primary group-hover:text-white transition-colors">
                                        <Play size={14} fill="currentColor" />
                                        <span>{t('recipes.cook')}</span>
                                    </div>
                                </div>
                            </div>
                        ))}
                    </div>
                )}
            </main>

            <ConfirmDialog
                open={confirmDelete.open}
                title={t('recipes.deleteConfirm')}
                message={confirmDelete.recipeName}
                onConfirm={confirmDeleteRecipe}
                onCancel={() => setConfirmDelete({ open: false, recipeId: '', recipeName: '' })}
            />
        </div>
    );
}
