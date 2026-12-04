import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { ChevronLeft, Moon, Sun, Monitor, Bell, LogOut, ChevronRight, Info, Globe, DollarSign, Camera, X, ImagePlus, ShieldCheck, Trash2 } from 'lucide-react';
import { signOut } from 'firebase/auth';
import { auth } from '../firebase';
import { useLanguage } from '../contexts/LanguageContext';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import { doc, getDoc, setDoc, updateDoc, deleteField } from 'firebase/firestore';
import { db, storage } from '../firebase';
import BurgerLogo from '../components/BurgerLogo';
import pkg from '../../package.json';

export default function Profile() {
    const navigate = useNavigate();
    const { lang, t, setLang } = useLanguage();

    const [theme, setTheme] = useState<'light' | 'dark' | 'system'>('system');
    const [notifications, setNotifications] = useState(true);
    const [currency, setCurrency] = useState('ARS ($)');
    const [showCurrencyPicker, setShowCurrencyPicker] = useState(false);
    const [showLanguagePicker, setShowLanguagePicker] = useState(false);
    const [showPrivacyModal, setShowPrivacyModal] = useState(false);
    const [showAboutModal, setShowAboutModal] = useState(false);
    const [businessLogo, setBusinessLogo] = useState<string | null>(null);
    const [uploadingLogo, setUploadingLogo] = useState(false);

    const displayName = auth.currentUser?.displayName || 'Usuario';
    const email = auth.currentUser?.email || '';

    const handleLogout = async () => {
        try {
            await signOut(auth);
            navigate('/login');
        } catch (error) {
            console.error('Logout error:', error);
        }
    };

    // Load business logo from Firestore
    useEffect(() => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        const loadLogo = async () => {
            try {
                const snap = await getDoc(doc(db, 'users', uid, 'settings', 'business'));
                if (snap.exists() && snap.data().logoURL) {
                    setBusinessLogo(snap.data().logoURL);
                }
            } catch (e) {
                console.error('Error loading business logo:', e);
            }
        };
        loadLogo();
    }, []);

    const handleUploadBusinessLogo = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        const uid = auth.currentUser?.uid;
        if (!file || !uid) return;
        setUploadingLogo(true);
        try {
            const storageRef = ref(storage, `users/${uid}/business-logo`);
            await uploadBytes(storageRef, file);
            const url = await getDownloadURL(storageRef);
            await setDoc(doc(db, 'users', uid, 'settings', 'business'), { logoURL: url }, { merge: true });
            setBusinessLogo(url);
        } catch (err) {
            console.error('Error uploading logo:', err);
        } finally {
            setUploadingLogo(false);
        }
    };

    const handleResetBusinessLogo = async () => {
        const uid = auth.currentUser?.uid;
        if (!uid) return;
        
        setUploadingLogo(true);
        try {
            const storageRef = ref(storage, `users/${uid}/business-logo`);
            try {
                await deleteObject(storageRef);
            } catch {
                // If it doesn't exist in storage, ignore
            }
            await updateDoc(doc(db, 'users', uid, 'settings', 'business'), { logoURL: deleteField() });
            setBusinessLogo(null);
        } catch (err) {
            console.error('Error resetting logo:', err);
        } finally {
            setUploadingLogo(false);
        }
    };

    useEffect(() => {
        const stored = localStorage.getItem('theme-preference') as 'light' | 'dark' | 'system';
        if (stored) setTheme(stored);
        else setTheme('system');

        const savedCurrency = localStorage.getItem('currency-preference');
        if (savedCurrency) setCurrency(savedCurrency);

        const savedNotif = localStorage.getItem('notifications-preference');
        if (savedNotif !== null) setNotifications(savedNotif === 'true');
    }, []);

    const handleThemeChange = (newTheme: 'light' | 'dark' | 'system') => {
        setTheme(newTheme);
        localStorage.setItem('theme-preference', newTheme);

        if (newTheme === 'dark') {
            document.documentElement.classList.add('dark');
        } else if (newTheme === 'light') {
            document.documentElement.classList.remove('dark');
        } else {
            // system
            if (window.matchMedia('(prefers-color-scheme: dark)').matches) {
                document.documentElement.classList.add('dark');
            } else {
                document.documentElement.classList.remove('dark');
            }
        }
    };

    const handleNotifToggle = () => {
        const next = !notifications;
        setNotifications(next);
        localStorage.setItem('notifications-preference', String(next));
    };

    const currencies = ['ARS ($)', 'USD ($)', 'EUR (€)', 'BRL (R$)', 'CLP ($)', 'MXN ($)'];
    const languages = ['Español', 'English', 'Português'];

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen text-text-main-light dark:text-text-main-dark flex flex-col pb-safe">
            {/* Header */}
            <header className="sticky top-0 z-30 bg-surface-light/80 dark:bg-surface-dark/80 backdrop-blur-md border-b border-border-light dark:border-border-dark flex items-center p-4 pt-safe">
                <button
                    onClick={() => navigate(-1)}
                    className="p-2 -ml-2 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
                >
                    <ChevronLeft size={24} />
                </button>
                <h1 className="text-xl font-bold ml-2">{t('profile.title')}</h1>
            </header>

            <main className="flex-1 overflow-y-auto px-4 py-6 space-y-6">
                {/* Profile Card */}
                <div className="flex flex-col items-center py-6 bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm">
                    <div className="relative mb-4">
                        {businessLogo ? (
                            <img src={businessLogo} alt="Logo" className="rounded-full h-24 w-24 object-cover ring-4 ring-primary/20" />
                        ) : (
                            <div className="bg-slate-100 dark:bg-slate-800 rounded-full h-24 w-24 flex items-center justify-center ring-4 ring-primary/20">
                                <BurgerLogo size="md" showText={false} />
                            </div>
                        )}
                        <label className="absolute bottom-0 right-0 bg-primary text-white rounded-full p-1.5 shadow-lg border-2 border-surface-light dark:border-surface-dark cursor-pointer hover:scale-105 active:scale-95 transition-all">
                            {uploadingLogo ? (
                                <div className="animate-spin h-[14px] w-[14px] border-2 border-white/20 border-t-white rounded-full"></div>
                            ) : (
                                <>
                                    <Camera size={14} />
                                    <input 
                                        type="file" 
                                        accept="image/*" 
                                        className="hidden" 
                                        onChange={handleUploadBusinessLogo} 
                                        disabled={uploadingLogo}
                                    />
                                </>
                            )}
                        </label>
                    </div>
                    <h2 className="text-xl font-bold">{displayName}</h2>
                    <p className="text-sm text-text-sub-light dark:text-text-sub-dark mt-0.5">{email}</p>
                </div>

                {/* Business Logo Settings */}
                <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3 ml-2">{t('profile.businessLogo') || 'Logo del negocio'}</h3>
                    <div className="bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm overflow-hidden flex flex-col">
                        <div className="p-4 flex items-center justify-between border-border-light dark:border-border-dark hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-orange-100 dark:bg-orange-900/30 text-primary flex items-center justify-center">
                                    <ImagePlus size={20} />
                                </div>
                                <div>
                                    <span className="block font-bold text-sm text-text-main-light dark:text-text-main-dark">{t('profile.businessLogoTitle') || 'Logo del negocio'}</span>
                                    <span className="block text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">
                                        Personaliza el ícono
                                    </span>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                {businessLogo && (
                                    <button 
                                        onClick={handleResetBusinessLogo}
                                        disabled={uploadingLogo}
                                        className="relative text-sm font-bold bg-zinc-100 dark:bg-zinc-800 text-text-sub-light dark:text-text-main-dark px-3 py-2 rounded-xl flex items-center gap-1.5 hover:bg-zinc-200 dark:hover:bg-zinc-700 active:scale-95 transition-all disabled:opacity-50"
                                        title="Restablecer al logo original"
                                    >
                                        <Trash2 size={16} />
                                    </button>
                                )}
                                <label className="relative cursor-pointer text-sm font-bold bg-primary text-white px-4 py-2 rounded-xl flex items-center gap-2 hover:bg-orange-600 active:scale-95 transition-all">
                                    {uploadingLogo ? (
                                        <>
                                            <div className="animate-spin h-4 w-4 border-2 border-white/20 border-t-white rounded-full"></div>
                                            <span>...</span>
                                        </>
                                    ) : (
                                        <>
                                            <Camera size={16} />
                                            <span>{t('profile.changeLogo') || 'Cambiar'}</span>
                                        </>
                                    )}
                                    <input type="file" accept="image/*" className="hidden" onChange={handleUploadBusinessLogo} disabled={uploadingLogo} />
                                </label>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Account Info */}
                <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3 ml-2">{t('profile.accountSync')}</h3>
                    <div className="bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm overflow-hidden">
                        <div className="p-4 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="h-11 w-11 rounded-xl bg-slate-50 dark:bg-slate-800 border border-border-light dark:border-border-dark flex items-center justify-center shadow-sm">
                                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                                    </svg>
                                </div>
                                <div>
                                    <span className="block font-bold text-sm text-text-main-light dark:text-text-main-dark">{t('profile.googleAccount')}</span>
                                    <span className="block text-xs text-text-sub-light dark:text-text-sub-dark mt-0.5">
                                        {auth.currentUser?.providerData?.some(p => p.providerId === 'google.com') ? t('profile.linked') : email}
                                    </span>
                                </div>
                            </div>
                            <span className="px-4 py-2 rounded-full text-sm font-bold bg-green-100 dark:bg-green-900/20 text-green-600 dark:text-green-400">
                                ✓ OK
                            </span>
                        </div>
                    </div>
                </div>

                {/* General Settings */}
                <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3 ml-2">{t('profile.generalSettings')}</h3>
                    <div className="bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm overflow-hidden flex flex-col">

                        {/* Language */}
                        <button
                            onClick={() => setShowLanguagePicker(!showLanguagePicker)}
                            className="w-full text-left p-4 flex items-center justify-between border-b border-border-light dark:border-border-dark hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                        >
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-indigo-100 dark:bg-indigo-900/30 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                                    <Globe size={20} />
                                </div>
                                <span className="font-bold text-sm">{t('profile.language')}</span>
                            </div>
                            <div className="flex items-center gap-1">
                                <span className="text-sm font-semibold text-primary">{lang}</span>
                                <ChevronRight size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                            </div>
                        </button>
                        {showLanguagePicker && (
                            <div className="bg-background-light dark:bg-background-dark border-b border-border-light dark:border-border-dark px-4 py-2">
                                {languages.map(l => (
                                    <button
                                        key={l}
                                        onClick={() => {
                                            setLang(l);
                                            setShowLanguagePicker(false);
                                        }}
                                        className={`w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${lang === l ? 'bg-primary/10 text-primary font-bold' : 'text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        {l}
                                    </button>
                                ))}
                            </div>
                        )}

                        {/* Notifications */}
                        <div className="p-4 flex items-center justify-between border-b border-border-light dark:border-border-dark">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-green-100 dark:bg-green-900/30 text-green-600 dark:text-green-400 flex items-center justify-center">
                                    <Bell size={20} />
                                </div>
                                <span className="font-bold text-sm">{t('profile.notifications')}</span>
                            </div>
                            <button
                                onClick={handleNotifToggle}
                                className={`w-12 h-7 rounded-full p-1 transition-colors duration-200 ease-in-out ${notifications ? 'bg-primary' : 'bg-border-light dark:bg-border-dark'}`}
                            >
                                <div className={`w-5 h-5 rounded-full bg-white shadow-sm transform transition-transform duration-200 ${notifications ? 'translate-x-5' : 'translate-x-0'}`}></div>
                            </button>
                        </div>

                        {/* Currency */}
                        <button
                            onClick={() => setShowCurrencyPicker(!showCurrencyPicker)}
                            className="w-full text-left p-4 flex items-center justify-between hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                        >
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-emerald-100 dark:bg-emerald-900/30 text-emerald-600 dark:text-emerald-400 flex items-center justify-center">
                                    <DollarSign size={20} />
                                </div>
                                <span className="font-bold text-sm">{t('profile.currency')}</span>
                            </div>
                            <div className="flex items-center gap-1">
                                <span className="text-sm font-semibold text-primary">{currency}</span>
                                <ChevronRight size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                            </div>
                        </button>
                        {showCurrencyPicker && (
                            <div className="bg-background-light dark:bg-background-dark border-t border-border-light dark:border-border-dark px-4 py-2">
                                {currencies.map(c => (
                                    <button
                                        key={c}
                                        onClick={() => {
                                            setCurrency(c);
                                            localStorage.setItem('currency-preference', c);
                                            setShowCurrencyPicker(false);
                                        }}
                                        className={`w-full text-left px-4 py-2.5 rounded-lg text-sm font-medium transition-colors ${currency === c ? 'bg-primary/10 text-primary font-bold' : 'text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/5'}`}
                                    >
                                        {c}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                </div>

                {/* Appearance */}
                <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3 ml-2">{t('profile.appearance')}</h3>
                    <div className="bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm overflow-hidden">
                        <div className="grid grid-cols-3 gap-2 p-4">
                            {[
                                { key: 'light' as const, icon: <Sun size={20} />, label: t('profile.light') },
                                { key: 'dark' as const, icon: <Moon size={20} />, label: t('profile.dark') },
                                { key: 'system' as const, icon: <Monitor size={20} />, label: t('profile.auto') },
                            ].map(item => (
                                <button
                                    key={item.key}
                                    onClick={() => handleThemeChange(item.key)}
                                    className={`flex flex-col items-center gap-2 p-3 rounded-2xl border-2 transition-all ${theme === item.key
                                        ? 'border-primary bg-primary/5 dark:bg-primary/10'
                                        : 'border-transparent hover:bg-black/5 dark:hover:bg-white/5'
                                        }`}
                                >
                                    <div className={`${theme === item.key ? 'text-primary' : 'text-text-sub-light dark:text-text-sub-dark'}`}>
                                        {item.icon}
                                    </div>
                                    <span className={`text-xs font-bold ${theme === item.key ? 'text-primary' : 'text-text-sub-light dark:text-text-sub-dark'}`}>{item.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                </div>

                {/* About & Info */}
                <div>
                    <h3 className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-3 ml-2">{t('profile.information')}</h3>
                    <div className="bg-surface-light dark:bg-surface-dark rounded-3xl border border-border-light dark:border-border-dark shadow-sm overflow-hidden flex flex-col">
                        <button
                            onClick={() => setShowPrivacyModal(true)}
                            className="w-full text-left p-4 flex items-center justify-between border-b border-border-light dark:border-border-dark hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors active:scale-[0.99]"
                        >
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <ShieldCheck size={20} />
                                </div>
                                <span className="font-bold text-sm">{t('profile.privacy')}</span>
                            </div>
                            <ChevronRight size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                        </button>

                        <button
                            onClick={() => setShowAboutModal(true)}
                            className="w-full text-left p-4 flex items-center justify-between hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors active:scale-[0.99]"
                        >
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                                    <Info size={20} />
                                </div>
                                <span className="font-bold text-sm">{t('profile.about')}</span>
                            </div>
                            <ChevronRight size={18} className="text-text-sub-light dark:text-text-sub-dark" />
                        </button>
                    </div>
                </div>

                {/* Logout */}
                <div className="pt-2">
                    <button
                        onClick={handleLogout}
                        className="w-full bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-3xl p-4 flex items-center justify-center gap-3 text-red-500 font-bold active:scale-95 transition-transform shadow-sm"
                    >
                        <LogOut size={20} strokeWidth={2.5} />
                        {t('profile.logout')}
                    </button>
                </div>

                <p className="text-center text-xs font-semibold text-text-sub-light dark:text-text-sub-dark mt-2 pb-8">
                    MyBurgers POS · {t('profile.version')} {pkg.version}
                </p>
            </main>

            {/* Modal: Privacidad y Seguridad */}
            {showPrivacyModal && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 animate-fade-in"
                        onClick={() => setShowPrivacyModal(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark rounded-t-3xl z-50 shadow-2xl animate-slide-up pb-8">
                        <div className="w-full flex justify-center pt-3 pb-2">
                            <div className="w-12 h-1.5 bg-border-light dark:bg-border-dark rounded-full"></div>
                        </div>
                        <div className="flex items-center justify-between px-6 pb-4 border-b border-border-light dark:border-border-dark">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-rose-100 dark:bg-rose-900/30 text-rose-600 dark:text-rose-400 flex items-center justify-center">
                                    <ShieldCheck size={20} />
                                </div>
                                <h2 className="text-lg font-black">{t('privacy.title')}</h2>
                            </div>
                            <button
                                onClick={() => setShowPrivacyModal(false)}
                                className="h-9 w-9 flex items-center justify-center rounded-full bg-border-light dark:bg-border-dark"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="px-6 py-5 space-y-5 max-h-[60vh] overflow-y-auto">
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-1">{t('privacy.dataStorage')}</p>
                                <p className="text-sm text-text-main-light dark:text-text-main-dark leading-relaxed">{t('privacy.dataStorageText')}</p>
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-1">{t('privacy.auth')}</p>
                                <p className="text-sm text-text-main-light dark:text-text-main-dark leading-relaxed">{t('privacy.authText')}</p>
                            </div>
                            <div>
                                <p className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark mb-1">{t('privacy.dataControl')}</p>
                                <p className="text-sm text-text-main-light dark:text-text-main-dark leading-relaxed">{t('privacy.dataControlText')}</p>
                            </div>
                        </div>
                        <div className="px-6 pt-2">
                            <button
                                onClick={() => setShowPrivacyModal(false)}
                                className="w-full bg-primary text-white font-bold py-3.5 rounded-2xl active:scale-95 transition-transform"
                            >
                                {t('privacy.close')}
                            </button>
                        </div>
                    </div>
                </>
            )}

            {/* Modal: Acerca de la App */}
            {showAboutModal && (
                <>
                    <div
                        className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 animate-fade-in"
                        onClick={() => setShowAboutModal(false)}
                    />
                    <div className="fixed bottom-0 left-0 right-0 bg-surface-light dark:bg-surface-dark rounded-t-3xl z-50 shadow-2xl animate-slide-up pb-8">
                        <div className="w-full flex justify-center pt-3 pb-2">
                            <div className="w-12 h-1.5 bg-border-light dark:bg-border-dark rounded-full"></div>
                        </div>
                        <div className="flex items-center justify-between px-6 pb-4 border-b border-border-light dark:border-border-dark">
                            <div className="flex items-center gap-3">
                                <div className="h-10 w-10 rounded-xl bg-purple-100 dark:bg-purple-900/30 text-purple-600 dark:text-purple-400 flex items-center justify-center">
                                    <Info size={20} />
                                </div>
                                <h2 className="text-lg font-black">{t('about.title')}</h2>
                            </div>
                            <button
                                onClick={() => setShowAboutModal(false)}
                                className="h-9 w-9 flex items-center justify-center rounded-full bg-border-light dark:bg-border-dark"
                            >
                                <X size={18} />
                            </button>
                        </div>
                        <div className="px-6 py-5 space-y-5">
                            <div className="flex flex-col items-center text-center py-2">
                                <div className="w-16 h-16 bg-primary/10 rounded-2xl flex items-center justify-center mb-3 border border-primary/20">
                                    <span className="material-symbols-outlined text-primary text-3xl">restaurant</span>
                                </div>
                                <h3 className="text-xl font-black">{t('about.name')}</h3>
                                <p className="text-sm text-text-sub-light dark:text-text-sub-dark">{t('about.version')} {pkg.version}</p>
                            </div>
                            <p className="text-sm text-text-main-light dark:text-text-main-dark leading-relaxed text-center">{t('about.description')}</p>
                            <div className="bg-background-light dark:bg-background-dark rounded-2xl p-4 space-y-3">
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">{t('about.tech')}</span>
                                    <span className="text-xs font-medium text-text-main-light dark:text-text-main-dark">{t('about.techList')}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">{t('about.developer')}</span>
                                    <span className="text-xs font-medium text-text-main-light dark:text-text-main-dark">{t('about.developerName')}</span>
                                </div>
                                <div className="flex justify-between items-center">
                                    <span className="text-xs font-bold uppercase tracking-wider text-text-sub-light dark:text-text-sub-dark">Email</span>
                                    <span className="text-xs font-medium text-primary">{t('about.contact')}</span>
                                </div>
                            </div>
                        </div>
                        <div className="px-6 pt-2">
                            <button
                                onClick={() => setShowAboutModal(false)}
                                className="w-full bg-primary text-white font-bold py-3.5 rounded-2xl active:scale-95 transition-transform"
                            >
                                {t('about.close')}
                            </button>
                        </div>
                    </div>
                </>
            )}
        </div>
    );
}
