import { useState, useEffect } from 'react';
import { validateImageFile } from '../utils/formatting';
import { X, User, Phone, Mail, BookOpen, ChefHat, Image as ImageIcon, Package, AlertCircle } from 'lucide-react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { addDoc, getDoc, updateDoc, serverTimestamp } from 'firebase/firestore';
import { ref, uploadBytesResumable, getDownloadURL } from 'firebase/storage';
import { storage } from '../firebase';
import { userCol, userDoc } from '../utils/db';
import { useLanguage } from '../contexts/LanguageContext';

type Tab = 'client' | 'dish';

export default function CreateEntry() {
    const navigate = useNavigate();
    const [searchParams] = useSearchParams();
    const editId = searchParams.get('edit');
    const tabParam = searchParams.get('tab');
    const typeParam = searchParams.get('type');
    const { t } = useLanguage();
    const isDishTab = Boolean(editId || tabParam === 'dish' || typeParam === 'recipe');
    const [activeTab, setActiveTab] = useState<Tab>(isDishTab ? 'dish' : 'client');
    const [isSaving, setIsSaving] = useState(false);
    const [formError, setFormError] = useState<string | null>(null);

    // Keep active tab synced if URL query params change
    useEffect(() => {
        if (editId || tabParam === 'dish' || typeParam === 'recipe') {
            setActiveTab('dish');
        }
    }, [editId, tabParam, typeParam]);

    // Client form state
    const [clientForm, setClientForm] = useState({
        fullName: '',
        phone: '',
        email: '',
        notes: ''
    });

    // Dish form state
    const [dishForm, setDishForm] = useState({
        name: '',
        description: '',
        prepTime: '',
        cookTime: '',
        servings: '',
        category: 'Burgers',
        image: '',
        ingredients: '',
        procedure: '',
        packaging: '',
        servicesCost: ''
    });

    // Image Upload State
    const [imageFile, setImageFile] = useState<File | null>(null);
    const [imagePreview, setImagePreview] = useState<string | null>(null);

    const CATEGORIES = ['Burgers', 'Salads', 'Beverages', 'Sides', 'Desserts'];

    // Pre-fill form when editing an existing recipe
    useEffect(() => {
        if (!editId) return;
        getDoc(userDoc('recipes', editId)).then(snap => {
            if (!snap.exists()) return;
            const data = snap.data();

            const rawIngredients = data.ingredients;
            let parsedIngredients = '';
            if (Array.isArray(rawIngredients)) {
                parsedIngredients = rawIngredients
                    .map((i: any) => {
                        if (typeof i === 'string') return i;
                        if (i && typeof i === 'object') {
                            const qty = i.quantity ? `${i.quantity} ` : '';
                            const unit = i.unit ? `${i.unit} ` : '';
                            return `${qty}${unit}${i.name || ''}`.trim();
                        }
                        return String(i || '');
                    })
                    .filter(Boolean)
                    .join('\n');
            }

            const rawProcedure = data.procedure;
            let parsedProcedure = '';
            if (Array.isArray(rawProcedure)) {
                parsedProcedure = rawProcedure
                    .map((s: any) => {
                        if (typeof s === 'string') return s;
                        if (s && typeof s === 'object') {
                            const title = s.title;
                            const desc = s.description || s.instruction || '';
                            if (title && desc) return `${title}: ${desc}`;
                            return desc || title || '';
                        }
                        return String(s || '');
                    })
                    .filter(Boolean)
                    .join('\n');
            }

            const rawPackaging = data.packaging;
            let parsedPackaging = '';
            if (Array.isArray(rawPackaging)) {
                parsedPackaging = rawPackaging
                    .map((p: any) => typeof p === 'string' ? p : (p?.name || ''))
                    .filter(Boolean)
                    .join('\n');
            }

            setDishForm({
                name: data.name ?? '',
                description: data.description ?? '',
                prepTime: String(data.prepTime ?? ''),
                cookTime: String(data.cookTime ?? ''),
                servings: String(data.servings ?? ''),
                category: data.category ?? 'Burgers',
                image: data.image ?? '',
                ingredients: parsedIngredients,
                procedure: parsedProcedure,
                packaging: parsedPackaging,
                servicesCost: String(data.servicesCost ?? ''),
            });
            if (data.image) setImagePreview(data.image);
        });
    }, [editId]);

    const handleSaveClient = async () => {
        if (!clientForm.fullName.trim()) {
            setFormError('Ingresá el nombre del cliente');
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            await addDoc(userCol('clients'), {
                name: clientForm.fullName.trim(),
                phone: clientForm.phone.trim(),
                email: clientForm.email.trim(),
                notes: clientForm.notes.trim(),
                createdAt: serverTimestamp()
            });
            navigate(-1);
        } catch (error) {
            console.error(error);
            setFormError(t('create.clientError'));
        } finally {
            setIsSaving(false);
        }
    };

    const handleSaveDish = async () => {
        if (!dishForm.name.trim()) {
            setFormError('Ingresá el nombre del plato');
            return;
        }
        setFormError(null);
        setIsSaving(true);
        try {
            // Parse ingredients
            const ingredientsList = dishForm.ingredients
                .split('\n')
                .filter(l => l.trim())
                .map(l => l.trim());

            // Parse procedure steps flexibly
            const procedureSteps = dishForm.procedure
                .split('\n')
                .filter(l => l.trim().length > 0)
                .map((stepRaw, i) => {
                    const step = stepRaw.trim();
                    const prefixMatch = step.match(/^(?:paso\s*\d+[\s:.-]*|\d+[\s:.-]+)\s*(.*)$/i);
                    const cleanStep = prefixMatch ? prefixMatch[1] : step;

                    let title = `Paso ${i + 1}`;
                    let description = cleanStep;

                    if (cleanStep.includes(':')) {
                        const parts = cleanStep.split(':');
                        title = parts[0].trim() || `Paso ${i + 1}`;
                        description = parts.slice(1).join(':').trim() || parts[0].trim();
                    } else if (cleanStep.includes(' - ')) {
                        const parts = cleanStep.split(' - ');
                        title = parts[0].trim() || `Paso ${i + 1}`;
                        description = parts.slice(1).join(' - ').trim() || parts[0].trim();
                    }

                    return {
                        stepNumber: i + 1,
                        title,
                        description,
                    };
                });

            let downloadUrl = dishForm.image;

            // Upload image if file exists with resilient fallback
            if (imageFile) {
                try {
                    const fileRef = ref(storage, `recipes/${Date.now()}_${imageFile.name}`);
                    const uploadTask = await uploadBytesResumable(fileRef, imageFile);
                    downloadUrl = await getDownloadURL(uploadTask.ref);
                } catch (storageErr) {
                    console.warn("Storage upload failed, falling back to default image:", storageErr);
                    if (!downloadUrl) {
                        downloadUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=400&auto=format&fit=crop';
                    }
                }
            } else if (!downloadUrl) {
                downloadUrl = 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?q=80&w=400&auto=format&fit=crop';
            }

            // Parse packaging
            const packagingList = dishForm.packaging
                .split('\n')
                .filter(l => l.trim())
                .map(l => l.trim());

            const recipeData = {
                name: dishForm.name.trim(),
                description: dishForm.description.trim(),
                prepTime: parseInt(dishForm.prepTime) || 0,
                cookTime: parseInt(dishForm.cookTime) || 0,
                servings: Math.max(1, parseInt(dishForm.servings) || 1),
                category: dishForm.category,
                image: downloadUrl,
                ingredients: ingredientsList,
                procedure: procedureSteps,
                packaging: packagingList,
                servicesCost: parseFloat(dishForm.servicesCost) || 0,
            };

            if (editId) {
                await updateDoc(userDoc('recipes', editId), recipeData);
            } else {
                await addDoc(userCol('recipes'), { ...recipeData, createdAt: serverTimestamp() });
            }
            navigate(-1);
        } catch (error) {
            console.error("Error saving recipe:", error);
            setFormError(t('create.recipeError') || 'Error al guardar la receta');
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <div className="min-h-screen bg-background-light dark:bg-background-dark text-text-main-light dark:text-text-main-dark font-sans flex flex-col">
            {/* Header */}
            <header className="sticky top-0 z-50 bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm border-b border-slate-200 dark:border-white/10 px-4 pt-safe pb-3 flex items-center justify-between shadow-sm">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 rounded-full hover:bg-slate-100 dark:hover:bg-white/10 transition-colors flex"
                >
                    <X size={22} />
                </button>
                <h1 className="text-lg font-bold flex-1 text-center">
                    {editId ? 'Editar Receta' : t('create.title')}
                </h1>
                <button
                    onClick={activeTab === 'client' ? handleSaveClient : handleSaveDish}
                    disabled={isSaving}
                    className="text-primary font-bold text-sm px-2 disabled:opacity-50"
                >
                    {isSaving ? '...' : t('create.save')}
                </button>
            </header>

            {/* Tab Switcher */}
            <div className="px-4 pt-4">
                <div className="flex bg-slate-100 dark:bg-white/5 rounded-full p-1">
                    <button
                        onClick={() => setActiveTab('client')}
                        className={`flex-1 py-2.5 rounded-full text-sm font-bold transition-all ${activeTab === 'client'
                            ? 'bg-white dark:bg-white/10 text-primary shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                            }`}
                    >
                        {t('create.newClient')}
                    </button>
                    <button
                        onClick={() => setActiveTab('dish')}
                        className={`flex-1 py-2.5 rounded-full text-sm font-bold transition-all ${activeTab === 'dish'
                            ? 'bg-white dark:bg-white/10 text-primary shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                            }`}
                    >
                        {t('create.newRecipe')}
                    </button>
                </div>
            </div>

            {/* Content */}
            <main className="flex-1 overflow-y-auto px-4 py-6 pb-32">
                {formError && (
                    <div className="mb-4 p-3 bg-red-500/10 border border-red-500/20 text-red-500 text-xs font-bold rounded-xl flex items-center gap-2 animate-fade-in">
                        <AlertCircle size={16} />
                        <span>{formError}</span>
                    </div>
                )}
                {activeTab === 'client' ? (
                    /* Client Form */
                    <div className="animate-fade-in">
                        <h2 className="text-xl font-black mb-1">{t('create.clientData')}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('create.clientSubtitle')}</p>

                        <div className="space-y-5">
                            <div>
                                <label className="block text-sm font-bold mb-2">{t('create.fullName')}</label>
                                <div className="relative">
                                    <User size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={clientForm.fullName}
                                        onChange={e => setClientForm({ ...clientForm, fullName: e.target.value })}
                                        placeholder="Ej: Juan Pérez"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Teléfono</label>
                                <div className="relative">
                                    <Phone size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="tel"
                                        value={clientForm.phone}
                                        onChange={e => setClientForm({ ...clientForm, phone: e.target.value })}
                                        placeholder="(011) 1234-5678"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-12 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                    />
                                    <button className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-primary hover:bg-primary/10 rounded-lg transition-colors">
                                        <BookOpen size={18} />
                                    </button>
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">{t('create.email')}</label>
                                <div className="relative">
                                    <Mail size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="email"
                                        value={clientForm.email}
                                        onChange={e => setClientForm({ ...clientForm, email: e.target.value })}
                                        placeholder="cliente@ejemplo.com"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">{t('create.internalNotes')}</label>
                                <textarea
                                    value={clientForm.notes}
                                    onChange={e => setClientForm({ ...clientForm, notes: e.target.value })}
                                    placeholder="Restricciones dietarias, preferencias..."
                                    rows={3}
                                    className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all resize-none"
                                />
                            </div>
                        </div>
                    </div>
                ) : (
                    /* Dish / Recipe Form */
                    <div className="animate-fade-in">
                        <h2 className="text-xl font-black mb-1">{t('create.recipeData')}</h2>
                        <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">{t('create.recipeSubtitle')}</p>

                        <div className="space-y-5">
                            <div>
                                <label className="block text-sm font-bold mb-2">Nombre del Plato</label>
                                <div className="relative">
                                    <ChefHat size={18} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                    <input
                                        type="text"
                                        value={dishForm.name}
                                        onChange={e => setDishForm({ ...dishForm, name: e.target.value })}
                                        placeholder="Ej: Pollo al Albahaca Picante"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-10 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Descripción</label>
                                <input
                                    type="text"
                                    value={dishForm.description}
                                    onChange={e => setDishForm({ ...dishForm, description: e.target.value })}
                                    placeholder="Breve descripción del plato"
                                    className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                />
                            </div>

                            <div className="grid grid-cols-3 gap-3">
                                <div>
                                    <label className="block text-xs font-bold mb-1.5 text-slate-500">{t('create.prepTime')}</label>
                                    <input
                                        type="number"
                                        value={dishForm.prepTime}
                                        onChange={e => setDishForm({ ...dishForm, prepTime: e.target.value })}
                                        placeholder="15"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-sm text-center focus:ring-2 focus:ring-primary/50 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold mb-1.5 text-slate-500">Cocción (min)</label>
                                    <input
                                        type="number"
                                        value={dishForm.cookTime}
                                        onChange={e => setDishForm({ ...dishForm, cookTime: e.target.value })}
                                        placeholder="30"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-sm text-center focus:ring-2 focus:ring-primary/50 outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="block text-xs font-bold mb-1.5 text-slate-500">{t('create.servings')}</label>
                                    <input
                                        type="number"
                                        value={dishForm.servings}
                                        onChange={e => setDishForm({ ...dishForm, servings: e.target.value })}
                                        placeholder="4"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-3 py-3 text-sm text-center focus:ring-2 focus:ring-primary/50 outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Categoría</label>
                                <div className="flex flex-wrap gap-2">
                                    {CATEGORIES.map(cat => (
                                        <button
                                            key={cat}
                                            onClick={() => setDishForm({ ...dishForm, category: cat })}
                                            className={`px-4 py-2 rounded-full text-sm font-medium transition-all ${dishForm.category === cat
                                                ? 'bg-primary text-white shadow-sm'
                                                : 'bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-600 dark:text-slate-300'
                                                }`}
                                        >
                                            {t(`cat.${cat}`)}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Foto de la Receta</label>
                                <div className="flex flex-col gap-3">
                                    <label className="flex items-center justify-center p-4 border-2 border-dashed border-slate-300 dark:border-white/20 rounded-xl cursor-pointer hover:bg-slate-50 dark:hover:bg-white/5 transition-colors">
                                        <div className="flex flex-col items-center gap-2">
                                            <ImageIcon size={24} className="text-slate-400" />
                                            <span className="text-sm text-slate-500 font-medium">{t('create.selectGallery')}</span>
                                        </div>
                                        <input
                                            type="file"
                                            className="hidden"
                                            accept="image/*"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                if (!file) return;
                                                const err = validateImageFile(file);
                                                if (err) {
                                                    setFormError(err);
                                                    e.target.value = '';
                                                    return;
                                                }
                                                setFormError(null);
                                                setImageFile(file);
                                                setImagePreview(URL.createObjectURL(file));
                                            }}
                                        />
                                    </label>

                                    {(imagePreview || dishForm.image) && (
                                        <div className="relative rounded-xl overflow-hidden border border-slate-200 dark:border-white/10 aspect-video group">
                                            <img src={imagePreview || dishForm.image} alt="Vista previa" className="w-full h-full object-cover" />
                                            <button
                                                onClick={() => {
                                                    setImageFile(null);
                                                    setImagePreview(null);
                                                    setDishForm({ ...dishForm, image: '' });
                                                }}
                                                className="absolute top-2 right-2 p-1.5 bg-black/50 text-white rounded-full hover:bg-red-500 transition-colors opacity-0 group-hover:opacity-100"
                                            >
                                                <X size={16} />
                                            </button>
                                        </div>
                                    )}
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Ingredientes</label>
                                <p className="text-xs text-slate-400 mb-2">Un ingrediente por línea (ej: 500g Pechuga de Pollo)</p>
                                <textarea
                                    value={dishForm.ingredients}
                                    onChange={e => setDishForm({ ...dishForm, ingredients: e.target.value })}
                                    placeholder={"500g Pechuga de Pollo\n2 cdas Salsa de Soja\n1 cdta Maizena\n1 cdta Aceite de Sésamo"}
                                    rows={4}
                                    className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all resize-none font-mono"
                                />
                            </div>

                            <div>
                                <label className="block text-sm font-bold mb-2">Procedimiento</label>
                                <p className="text-xs text-slate-400 mb-2">Un paso por línea (ej: Marinar: Cortar el pollo en cubos...)</p>
                                <textarea
                                    value={dishForm.procedure}
                                    onChange={e => setDishForm({ ...dishForm, procedure: e.target.value })}
                                    placeholder={"Marinar: Cortar el pollo en cubos y mezclar con salsa de soja\nCalentar: Poner el wok a fuego alto\nSaltear: Dorar el pollo marinado\nServir: Retirar y servir caliente"}
                                    rows={5}
                                    className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all resize-none font-mono"
                                />
                            </div>

                            {/* Packaging */}
                            <div>
                                <label className="block text-sm font-bold mb-2 flex items-center gap-2">
                                    <Package size={16} className="text-purple-500" />
                                    {t('create.packaging') || 'Packaging'}
                                </label>
                                <p className="text-xs text-slate-400 mb-2">{t('create.packagingHint') || 'Un item por línea (ej: 1 Caja cartón mediana)'}</p>
                                <textarea
                                    value={dishForm.packaging}
                                    onChange={e => setDishForm({ ...dishForm, packaging: e.target.value })}
                                    placeholder={"1 Caja cartón mediana\n1 Bolsa papel kraft\n2 Servilletas"}
                                    rows={3}
                                    className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl px-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all resize-none font-mono"
                                />
                            </div>

                            {/* Otros gastos (servicios) */}
                            <div>
                                <label className="block text-sm font-bold mb-2">
                                    {t('create.servicesCost') || 'Otros gastos por unidad (gas, luz, etc.)'}
                                </label>
                                <p className="text-xs text-slate-400 mb-2">{t('create.servicesCostHint') || 'Costo estimado de servicios prorrateado por unidad ($)'}</p>
                                <div className="relative">
                                    <span className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-slate-400 font-bold text-sm">$</span>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={dishForm.servicesCost}
                                        onChange={e => setDishForm({ ...dishForm, servicesCost: e.target.value })}
                                        placeholder="0.00"
                                        className="w-full bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl pl-8 pr-4 py-3.5 text-sm focus:ring-2 focus:ring-primary/50 focus:border-primary outline-none transition-all"
                                    />
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </main>

            {/* Bottom Save Button */}
            <div className="fixed bottom-0 left-0 right-0 p-4 pb-8 pb-safe bg-background-light/95 dark:bg-background-dark/95 backdrop-blur-sm border-t border-slate-200 dark:border-white/10 z-40">
                <button
                    onClick={activeTab === 'client' ? handleSaveClient : handleSaveDish}
                    disabled={isSaving}
                    className="w-full bg-primary hover:bg-primary/90 text-white font-bold text-base py-4 rounded-2xl shadow-lg shadow-primary/25 transition-all active:scale-[0.99] disabled:opacity-50 flex items-center justify-center gap-2"
                >
                    {isSaving ? (
                        <div className="animate-spin rounded-full h-5 w-5 border-b-2 border-white"></div>
                    ) : (
                        <>
                            <span className="material-symbols-outlined text-xl">check</span>
                            {t('create.saveAndContinue')}
                        </>
                    )}
                </button>
            </div>
        </div>
    );
}
