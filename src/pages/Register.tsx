import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { auth } from '../firebase';
import { useLanguage } from '../contexts/LanguageContext';
import { Capacitor } from '@capacitor/core';
import { GoogleAuth } from '@codetrix-studio/capacitor-google-auth';
import { Eye, EyeOff, Mail, Lock, User, ArrowLeft } from 'lucide-react';
import BurgerLogo from '../components/BurgerLogo';

export default function Register() {
    const navigate = useNavigate();
    const { t } = useLanguage();
    const [loading, setLoading] = useState(false);
    const [emailLoading, setEmailLoading] = useState(false);
    const [error, setError] = useState('');
    const [fullName, setFullName] = useState('');
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [showPassword, setShowPassword] = useState(false);

    const handleGoogleSignIn = async () => {
        setLoading(true);
        setError('');

        try {
            const {
                signInWithPopup,
                GoogleAuthProvider,
                signInWithCredential,
            } = await import('firebase/auth');

            const provider = new GoogleAuthProvider();

            if (Capacitor.isNativePlatform()) {
                await GoogleAuth.initialize({
                    clientId: 'demo-client-id',
                    scopes: ['profile', 'email'],
                    grantOfflineAccess: false,
                });

                const googleUser = await GoogleAuth.signIn();
                const credential = GoogleAuthProvider.credential(googleUser.authentication.idToken);
                await signInWithCredential(auth, credential);
            } else {
                await signInWithPopup(auth, provider);
            }

            navigate('/');
        } catch (err: unknown) {
            console.error(err);
            const firebaseError = err as { code?: string; message?: string };
            if (firebaseError.code === 'auth/configuration-not-found') {
                setError(t('login.errorConfig'));
            } else {
                setError(firebaseError.message || t('login.errorSignIn'));
            }
        } finally {
            setLoading(false);
        }
    };

    const handleEmailRegister = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!fullName || !email || !password) {
            setError(t('register.fillAllFields'));
            return;
        }
        if (password.length < 8) {
            setError(t('register.passwordTooShort'));
            return;
        }
        setEmailLoading(true);
        setError('');

        try {
            const { createUserWithEmailAndPassword, updateProfile } = await import('firebase/auth');
            const userCredential = await createUserWithEmailAndPassword(auth, email, password);
            
            // Update the display name
            await updateProfile(userCredential.user, {
                displayName: fullName,
            });

            navigate('/');
        } catch (err: unknown) {
            console.error(err);
            const firebaseError = err as { code?: string; message?: string };
            if (firebaseError.code === 'auth/email-already-in-use') {
                setError(t('register.emailInUse'));
            } else if (firebaseError.code === 'auth/weak-password') {
                setError(t('register.weakPassword'));
            } else if (firebaseError.code === 'auth/invalid-email') {
                setError(t('register.invalidEmail'));
            } else {
                setError(firebaseError.message || t('login.errorSignIn'));
            }
        } finally {
            setEmailLoading(false);
        }
    };

    const isFormLoading = loading || emailLoading;

    return (
        <div className="bg-background-light dark:bg-background-dark font-display min-h-screen flex flex-col transition-colors duration-200">
            {/* Header */}
            <div className="flex items-center justify-between px-5 pt-safe pb-2">
                <button
                    onClick={() => navigate('/login')}
                    className="w-10 h-10 flex items-center justify-center rounded-xl hover:bg-black/5 dark:hover:bg-white/5 active:scale-95 transition-all"
                >
                    <ArrowLeft size={22} className="text-text-main-light dark:text-text-main-dark" />
                </button>
                <h2 className="text-lg font-black text-text-main-light dark:text-text-main-dark">
                    {t('register.title')}
                </h2>
                <div className="w-10" /> {/* Spacer */}
            </div>

            {/* Hero Banner */}
            <div className="mx-5 mt-3 relative rounded-2xl overflow-hidden h-36 shadow-lg">
                {/* Gradient background simulating a restaurant scene */}
                <div className="absolute inset-0 bg-gradient-to-br from-primary/90 via-primary/70 to-amber-600/80" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/50 to-transparent" />
                {/* Decorative elements */}
                <div className="absolute top-4 right-4 w-16 h-16 rounded-full bg-white/10 backdrop-blur-sm" />
                <div className="absolute top-8 right-10 w-8 h-8 rounded-full bg-white/15 backdrop-blur-sm" />
                <div className="absolute bottom-0 left-0 right-0 p-5">
                    <BurgerLogo size="md" variant="light" />
                    <p className="text-white/80 text-sm font-medium mt-1">{t('register.bannerSubtitle')}</p>
                </div>
            </div>

            {/* Content */}
            <div className="flex-1 flex flex-col px-6 pt-6 pb-8 overflow-y-auto">
                {/* Welcome text */}
                <div className="mb-5">
                    <h1 className="text-2xl font-black tracking-tight text-text-main-light dark:text-text-main-dark">
                        {t('register.welcomeTitle')}
                    </h1>
                    <p className="text-text-sub-light dark:text-text-sub-dark mt-1 text-[15px] font-medium">
                        {t('register.welcomeSubtitle')}
                    </p>
                </div>

                {/* Error message */}
                {error && (
                    <div className="bg-red-500/10 text-red-500 font-bold px-4 py-3 rounded-2xl text-sm border border-red-500/20 text-center mb-5 animate-fade-in">
                        {error}
                    </div>
                )}

                {/* Google Sign In */}
                <button
                    onClick={handleGoogleSignIn}
                    disabled={isFormLoading}
                    className="w-full flex items-center justify-center gap-3 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark py-4 px-4 rounded-2xl font-bold text-[15px] text-text-main-light dark:text-text-main-dark hover:bg-black/[0.03] dark:hover:bg-white/5 active:scale-[0.98] disabled:opacity-50 transition-all shadow-sm"
                >
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" xmlns="http://www.w3.org/2000/svg">
                        <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
                        <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
                        <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z" fill="#FBBC05" />
                        <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" fill="#EA4335" />
                    </svg>
                    {loading ? t('login.connecting') : t('login.continueGoogle')}
                </button>

                {/* Divider */}
                <div className="flex items-center gap-4 my-5">
                    <div className="flex-1 h-px bg-border-light dark:bg-border-dark" />
                    <span className="text-xs font-semibold text-text-sub-light dark:text-text-sub-dark uppercase tracking-wider">
                        {t('register.orSignUpEmail')}
                    </span>
                    <div className="flex-1 h-px bg-border-light dark:bg-border-dark" />
                </div>

                {/* Registration Form */}
                <form onSubmit={handleEmailRegister} className="flex flex-col gap-4">
                    {/* Full Name */}
                    <div>
                        <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">
                            {t('register.fullNameLabel')}
                        </label>
                        <div className="relative">
                            <User size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark" />
                            <input
                                type="text"
                                value={fullName}
                                onChange={(e) => setFullName(e.target.value)}
                                placeholder={t('register.fullNamePlaceholder')}
                                disabled={isFormLoading}
                                className="w-full pl-11 pr-4 py-4 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-2xl text-[15px] text-text-main-light dark:text-text-main-dark placeholder:text-text-sub-light/50 dark:placeholder:text-text-sub-dark/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all disabled:opacity-50"
                            />
                        </div>
                    </div>

                    {/* Email */}
                    <div>
                        <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">
                            {t('login.emailLabel')}
                        </label>
                        <div className="relative">
                            <Mail size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark" />
                            <input
                                type="email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                placeholder={t('login.emailPlaceholder')}
                                disabled={isFormLoading}
                                className="w-full pl-11 pr-4 py-4 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-2xl text-[15px] text-text-main-light dark:text-text-main-dark placeholder:text-text-sub-light/50 dark:placeholder:text-text-sub-dark/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all disabled:opacity-50"
                            />
                        </div>
                    </div>

                    {/* Password */}
                    <div>
                        <label className="block text-sm font-bold text-text-main-light dark:text-text-main-dark mb-2">
                            {t('login.passwordLabel')}
                        </label>
                        <div className="relative">
                            <Lock size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark" />
                            <input
                                type={showPassword ? 'text' : 'password'}
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                placeholder={t('register.passwordPlaceholder')}
                                disabled={isFormLoading}
                                className="w-full pl-11 pr-12 py-4 bg-surface-light dark:bg-surface-dark border border-border-light dark:border-border-dark rounded-2xl text-[15px] text-text-main-light dark:text-text-main-dark placeholder:text-text-sub-light/50 dark:placeholder:text-text-sub-dark/50 focus:outline-none focus:ring-2 focus:ring-primary/30 focus:border-primary transition-all disabled:opacity-50"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword(!showPassword)}
                                className="absolute right-4 top-1/2 -translate-y-1/2 text-text-sub-light dark:text-text-sub-dark hover:text-primary transition-colors"
                            >
                                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                            </button>
                        </div>
                    </div>

                    {/* Create Account button */}
                    <button
                        type="submit"
                        disabled={isFormLoading}
                        className="w-full bg-primary text-white py-4 rounded-2xl font-bold text-[16px] hover:bg-primary/90 active:scale-[0.98] disabled:opacity-50 transition-all shadow-lg shadow-primary/25 mt-2"
                    >
                        {emailLoading ? t('login.connecting') : t('register.createBtn')}
                    </button>
                </form>

                {/* Already have an account link */}
                <p className="text-center text-[15px] text-text-sub-light dark:text-text-sub-dark font-medium mt-6">
                    {t('register.haveAccount')}{' '}
                    <Link to="/login" className="text-primary font-bold hover:text-primary/80 transition-colors">
                        {t('register.logIn')}
                    </Link>
                </p>

                {/* Terms */}
                <p className="text-center text-xs text-text-sub-light/70 dark:text-text-sub-dark/70 font-medium mt-4 leading-relaxed">
                    {t('register.terms')}
                </p>
            </div>
        </div>
    );
}
