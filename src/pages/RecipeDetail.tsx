import { useState, useEffect, useRef } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { onSnapshot } from 'firebase/firestore';
import { userDoc } from '../utils/db';
import { ArrowLeft, Edit2, Heart, Clock, ChefHat, Users, RotateCcw, Pause, Square, Play, Calculator, Package } from 'lucide-react';
import type { Recipe } from '../types';

export default function RecipeDetail() {
    const navigate = useNavigate();
    const { recipeId } = useParams<{ recipeId: string }>();
    const [recipe, setRecipe] = useState<Recipe | null>(null);
    const [loading, setLoading] = useState(true);
    const [isFavorite, setIsFavorite] = useState(false);
    const [checkedIngredients, setCheckedIngredients] = useState<Set<number>>(new Set());

    // Cooking mode state
    const [isCookingMode, setIsCookingMode] = useState(false);
    const [activeStep, setActiveStep] = useState<number | null>(null);
    const [timer, setTimer] = useState(0);
    const [isTimerRunning, setIsTimerRunning] = useState(false);
    const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

    useEffect(() => {
        if (!recipeId) {
            setLoading(false);
            return;
        }

        const docRef = userDoc('recipes', recipeId);
        const unsubscribe = onSnapshot(
            docRef,
            (docSnap) => {
                if (docSnap.exists()) {
                    setRecipe({ id: docSnap.id, ...docSnap.data() } as Recipe);
                } else {
                    setRecipe(null);
                }
                setLoading(false);
            },
            (error) => {
                console.error('Error fetching recipe:', error);
                setLoading(false);
            }
        );

        return () => unsubscribe();
    }, [recipeId]);

    // Timer logic
    useEffect(() => {
        if (isTimerRunning) {
            timerRef.current = setInterval(() => {
                setTimer(prev => prev + 1);
            }, 1000);
        } else {
            if (timerRef.current) clearInterval(timerRef.current);
        }
        return () => {
            if (timerRef.current) clearInterval(timerRef.current);
        };
    }, [isTimerRunning]);

    const formatTime = (seconds: number) => {
        const mins = Math.floor(seconds / 60);
        const secs = seconds % 60;
        return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    };

    const formatIngredientText = (ing: any): string => {
        if (typeof ing === 'string') return ing;
        if (ing && typeof ing === 'object') {
            const qty = ing.quantity ? `${ing.quantity} ` : '';
            const unit = ing.unit ? `${ing.unit} ` : '';
            return `${qty}${unit}${ing.name || ''}`.trim();
        }
        return String(ing || '');
    };

    const formatPackagingText = (pkg: any): string => {
        if (typeof pkg === 'string') return pkg;
        if (pkg && typeof pkg === 'object') {
            const qty = pkg.quantity ? `${pkg.quantity} ` : '';
            return `${qty}${pkg.name || ''}`.trim();
        }
        return String(pkg || '');
    };

    const toggleIngredient = (idx: number) => {
        setCheckedIngredients(prev => {
            const next = new Set(prev);
            if (next.has(idx)) next.delete(idx);
            else next.add(idx);
            return next;
        });
    };

    const handleResetProcedure = () => {
        setActiveStep(null);
        setTimer(0);
        setIsTimerRunning(false);
        setIsCookingMode(false);
    };

    const startCookingMode = () => {
        setIsCookingMode(true);
        setActiveStep(0);
        setTimer(0);
        setIsTimerRunning(true);
    };

    if (loading) {
        return (
            <div className="min-h-screen bg-background-light dark:bg-background-dark flex items-center justify-center">
                <div className="animate-spin rounded-full h-10 w-10 border-b-2 border-primary"></div>
            </div>
        );
    }

    if (!recipe) {
        return (
            <div className="min-h-screen bg-background-light dark:bg-background-dark flex flex-col items-center justify-center p-6">
                <span className="material-symbols-outlined text-6xl text-slate-300 mb-4">menu_book</span>
                <p className="text-lg font-bold text-slate-600 dark:text-slate-400 mb-2">Receta no encontrada</p>
                <button onClick={() => navigate(-1)} className="text-primary font-bold">
                    ← Volver
                </button>
            </div>
        );
    }

    const ingredientsList = recipe.ingredients || [];
    const packagingList = recipe.packaging || [];
    const procedureList = recipe.procedure || [];

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col">
            {/* Hero Image Section */}
            <div className="relative">
                <div className="aspect-[4/3] w-full overflow-hidden bg-slate-200 dark:bg-white/10">
                    <img
                        src={recipe.image}
                        alt={recipe.name}
                        className="w-full h-full object-cover"
                        onError={(e) => {
                            (e.target as HTMLImageElement).src = 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 300"><rect fill="%23f1f5f9" width="400" height="300"/><text x="50%" y="50%" text-anchor="middle" dy=".3em" fill="%2394a3b8" font-size="40">🍽️</text></svg>';
                        }}
                    />
                    {/* Gradient Overlay */}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
                </div>

                {/* Floating Nav Buttons */}
                <div className="absolute top-0 left-0 right-0 flex items-center justify-between p-4 pt-10">
                    <button
                        onClick={() => navigate(-1)}
                        className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/30 transition-colors"
                    >
                        <ArrowLeft size={20} />
                    </button>
                    <button
                        onClick={() => navigate(`/create-entry?edit=${recipeId}`)}
                        className="w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center text-white hover:bg-white/30 transition-colors"
                    >
                        <Edit2 size={18} />
                    </button>
                </div>

                {/* Title on the Image */}
                <div className="absolute bottom-0 left-0 right-0 p-5">
                    <h1 className="text-3xl font-black text-white leading-tight mb-1">{recipe.name}</h1>
                    <button
                        onClick={() => setIsFavorite(!isFavorite)}
                        className="absolute bottom-5 right-5 w-10 h-10 rounded-full bg-white/20 backdrop-blur-md flex items-center justify-center"
                    >
                        <Heart size={20} className={isFavorite ? 'text-red-500 fill-red-500' : 'text-white'} />
                    </button>
                </div>
            </div>

            {/* Quick Info Bar */}
            <div className="flex items-center justify-around py-4 px-4 border-b border-slate-200 dark:border-white/10 bg-white dark:bg-white/5">
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Clock size={16} className="text-primary" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">PREP</p>
                        <p className="text-sm font-bold">{recipe.prepTime} min</p>
                    </div>
                </div>
                <div className="w-px h-8 bg-slate-200 dark:bg-white/10" />
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <ChefHat size={16} className="text-primary" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">COCCIÓN</p>
                        <p className="text-sm font-bold">{recipe.cookTime} min</p>
                    </div>
                </div>
                <div className="w-px h-8 bg-slate-200 dark:bg-white/10" />
                <div className="flex items-center gap-2">
                    <div className="w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
                        <Users size={16} className="text-primary" />
                    </div>
                    <div>
                        <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">RINDE</p>
                        <p className="text-sm font-bold">{recipe.servings} porciones</p>
                    </div>
                </div>
                {recipe.servicesCost && recipe.servicesCost > 0 ? (
                    <>
                        <div className="w-px h-8 bg-slate-200 dark:bg-white/10" />
                        <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-full bg-emerald-500/10 flex items-center justify-center">
                                <span className="material-symbols-outlined text-emerald-600 text-[16px]">payments</span>
                            </div>
                            <div>
                                <p className="text-[10px] font-bold uppercase text-slate-400 tracking-wider">OTROS</p>
                                <p className="text-sm font-bold">${recipe.servicesCost.toFixed(2)}</p>
                            </div>
                        </div>
                    </>
                ) : null}
            </div>

            {/* Main Content */}
            <main className="flex-1 overflow-y-auto px-5 py-6 pb-36 pb-safe">
                {/* Ingredients Section */}
                <div className="mb-8">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl font-black">Ingredientes</h2>
                        <span className="text-xs font-bold text-primary bg-primary/10 px-2.5 py-1 rounded-full">
                            {ingredientsList.length} items
                        </span>
                    </div>
                    {ingredientsList.length === 0 ? (
                        <p className="text-sm text-slate-400 italic">No hay ingredientes registrados</p>
                    ) : (
                        <div className="space-y-3">
                            {ingredientsList.map((ing, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => toggleIngredient(idx)}
                                    className={`flex items-center gap-3 w-full text-left py-2 transition-all ${checkedIngredients.has(idx) ? 'opacity-40' : ''
                                        }`}
                                >
                                    <div className={`w-5 h-5 rounded border-2 flex items-center justify-center shrink-0 transition-colors ${checkedIngredients.has(idx)
                                        ? 'bg-primary border-primary'
                                        : 'border-slate-300 dark:border-slate-600'
                                        }`}>
                                        {checkedIngredients.has(idx) && (
                                            <span className="material-symbols-outlined text-white text-[14px]">check</span>
                                        )}
                                    </div>
                                    <span className={`text-sm font-medium ${checkedIngredients.has(idx) ? 'line-through' : ''}`}>
                                        {formatIngredientText(ing)}
                                    </span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                {/* Packaging Section */}
                {packagingList.length > 0 && (
                    <div className="mb-8">
                        <div className="flex items-center justify-between mb-4">
                            <h2 className="text-xl font-black flex items-center gap-2">
                                <Package size={20} className="text-purple-500" />
                                Packaging
                            </h2>
                            <span className="text-xs font-bold text-purple-600 bg-purple-100 dark:bg-purple-900/30 dark:text-purple-400 px-2.5 py-1 rounded-full">
                                {packagingList.length} items
                            </span>
                        </div>
                        <div className="space-y-2">
                            {packagingList.map((pkg, idx) => (
                                <div
                                    key={idx}
                                    className="flex items-center gap-3 py-2"
                                >
                                    <div className="w-5 h-5 rounded border-2 border-purple-300 dark:border-purple-600 flex items-center justify-center shrink-0">
                                        <span className="material-symbols-outlined text-purple-500 text-[14px]">package_2</span>
                                    </div>
                                    <span className="text-sm font-medium">{formatPackagingText(pkg)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {/* Procedure Section */}
                <div>
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-xl font-black">Procedimiento</h2>
                        <button
                            onClick={handleResetProcedure}
                            className="text-xs font-bold text-primary flex items-center gap-1"
                        >
                            <RotateCcw size={12} /> Reset
                        </button>
                    </div>
                    {procedureList.length === 0 ? (
                        <p className="text-sm text-slate-400 italic">No hay pasos de procedimiento registrados</p>
                    ) : (
                        <div className="space-y-4">
                            {procedureList.map((stepRaw, idx) => {
                                const step = typeof stepRaw === 'string'
                                    ? { stepNumber: idx + 1, title: `Paso ${idx + 1}`, description: stepRaw }
                                    : {
                                        stepNumber: stepRaw.stepNumber || idx + 1,
                                        title: stepRaw.title || `Paso ${idx + 1}`,
                                        description: stepRaw.description || (stepRaw as any).instruction || '',
                                    };

                                const isActive = isCookingMode && activeStep === idx;
                                const isCompleted = isCookingMode && activeStep !== null && idx < activeStep;

                                return (
                                    <div
                                        key={idx}
                                        className={`rounded-2xl p-4 border transition-all ${isActive
                                            ? 'border-primary bg-primary/5 shadow-sm'
                                            : isCompleted
                                                ? 'border-green-200 dark:border-green-800 bg-green-50 dark:bg-green-900/10 opacity-60'
                                                : 'border-slate-100 dark:border-white/5 bg-white dark:bg-white/5'
                                            }`}
                                        onClick={() => {
                                            if (isCookingMode) setActiveStep(idx);
                                        }}
                                    >
                                        <div className="flex items-start gap-3">
                                            <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-black shrink-0 ${isActive
                                                ? 'bg-primary text-white'
                                                : isCompleted
                                                    ? 'bg-green-500 text-white'
                                                    : 'bg-slate-100 dark:bg-white/10 text-slate-500'
                                                }`}>
                                                {isCompleted ? '✓' : step.stepNumber}
                                            </div>
                                            <div className="flex-1">
                                                <h4 className={`font-bold text-sm mb-1 ${isActive ? 'text-primary' : ''}`}>
                                                    {step.title}
                                                </h4>
                                                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                                                    {step.description}
                                                </p>
                                            </div>
                                        </div>

                                        {/* Timer for Active Step */}
                                        {isActive && (
                                            <div className="mt-3 flex items-center justify-between bg-primary rounded-xl px-4 py-2.5">
                                                <div className="flex items-center gap-2">
                                                    <Clock size={14} className="text-white/70" />
                                                    <span className="text-white font-mono font-bold text-lg">{formatTime(timer)}</span>
                                                </div>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setIsTimerRunning(!isTimerRunning);
                                                        }}
                                                        className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white"
                                                    >
                                                        {isTimerRunning ? <Pause size={14} /> : <Play size={14} />}
                                                    </button>
                                                    <button
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            setTimer(0);
                                                            setIsTimerRunning(false);
                                                            if (activeStep !== null && activeStep < procedureList.length - 1) {
                                                                setActiveStep(activeStep + 1);
                                                                setIsTimerRunning(true);
                                                            } else {
                                                                setIsCookingMode(false);
                                                                setActiveStep(null);
                                                            }
                                                        }}
                                                        className="w-8 h-8 rounded-full bg-white/20 flex items-center justify-center text-white"
                                                    >
                                                        <Square size={14} />
                                                    </button>
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>

                {/* Allergen Info */}
                {recipe.allergenInfo && (
                    <div className="mt-6 bg-amber-50 dark:bg-amber-900/10 border border-amber-200 dark:border-amber-800 rounded-xl p-4 flex items-start gap-3">
                        <span className="material-symbols-outlined text-amber-600 text-xl shrink-0 mt-0.5">warning</span>
                        <div>
                            <p className="text-sm font-bold text-amber-800 dark:text-amber-400 mb-1">INFORMACIÓN ALÉRGICA</p>
                            <p className="text-xs text-amber-700 dark:text-amber-500 leading-relaxed">{recipe.allergenInfo}</p>
                        </div>
                    </div>
                )}
            </main>

            {/* Start Cooking Mode Button */}
            <div className="fixed bottom-0 left-0 right-0 p-4 pb-8 pb-safe bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm border-t border-slate-200 dark:border-white/10 z-40">
                {!isCookingMode ? (
                    <div className="flex gap-3">
                        <button
                            onClick={() => navigate('/cost-calculator')}
                            className="flex items-center justify-center gap-2 px-4 py-4 rounded-2xl border-2 border-slate-200 dark:border-white/10 text-text-sub-light dark:text-text-sub-dark font-bold text-sm transition-all active:scale-[0.99] hover:border-primary hover:text-primary shrink-0"
                        >
                            <Calculator size={18} />
                            Calcular Costo
                        </button>
                        <button
                            onClick={startCookingMode}
                            disabled={procedureList.length === 0}
                            className="flex-1 bg-slate-900 dark:bg-white dark:text-slate-900 text-white font-bold text-base py-4 rounded-2xl shadow-lg transition-all active:scale-[0.99] flex items-center justify-center gap-2 disabled:opacity-40"
                        >
                            <ChefHat size={20} />
                            Iniciar Modo Cocina
                        </button>
                    </div>
                ) : (
                    <div className="flex gap-3">
                        <button
                            onClick={() => {
                                if (activeStep !== null && activeStep > 0) {
                                    setActiveStep(activeStep - 1);
                                    setTimer(0);
                                }
                            }}
                            disabled={activeStep === 0}
                            className="flex-1 bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-white font-bold py-4 rounded-2xl disabled:opacity-30 transition-all active:scale-[0.99] flex items-center justify-center gap-1"
                        >
                            ← Anterior
                        </button>
                        <button
                            onClick={() => {
                                if (activeStep !== null && activeStep < procedureList.length - 1) {
                                    setActiveStep(activeStep + 1);
                                    setTimer(0);
                                    setIsTimerRunning(true);
                                } else {
                                    setIsCookingMode(false);
                                    setActiveStep(null);
                                    setTimer(0);
                                    setIsTimerRunning(false);
                                }
                            }}
                            className="flex-1 bg-primary text-white font-bold py-4 rounded-2xl shadow-lg shadow-primary/25 transition-all active:scale-[0.99] flex items-center justify-center gap-1"
                        >
                            {activeStep !== null && activeStep < procedureList.length - 1 ? 'Siguiente →' : '✓ Finalizar'}
                        </button>
                    </div>
                )}
            </div>
        </div>
    );
}
