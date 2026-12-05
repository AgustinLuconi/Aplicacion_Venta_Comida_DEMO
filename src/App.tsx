import { lazy, Suspense, Component, type ReactNode } from 'react';
// DEMO: HashRouter en lugar de BrowserRouter para que los enlaces directos funcionen en hosting estático sin reglas de reescritura
import { HashRouter, Routes, Route, Navigate } from 'react-router-dom';
import { useState, useEffect } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { auth } from './firebase';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import BurgerLogo from './components/BurgerLogo';
import { useAppUpdate } from './hooks/useAppUpdate';
import UpdateDialog from './components/UpdateDialog';
import { useBodyScrollLock } from './hooks/useBodyScrollLock';

/* ── Error Boundary ──────────────────────────────────────────────────────── */
class ErrorBoundary extends Component<
    { children: ReactNode },
    { hasError: boolean; message: string }
> {
    state = { hasError: false, message: '' };

    static getDerivedStateFromError(error: Error) {
        return { hasError: true, message: error.message };
    }

    render() {
        if (this.state.hasError) {
            return (
                <div className="flex flex-col items-center justify-center min-h-screen bg-background-light dark:bg-background-dark px-6 text-center gap-4">
                    <span className="material-symbols-outlined text-5xl text-red-400">error</span>
                    <h1 className="text-xl font-bold text-text-main-light dark:text-text-main-dark">
                        Algo salió mal
                    </h1>
                    <p className="text-sm text-text-sub-light dark:text-text-sub-dark max-w-xs">
                        {this.state.message || 'Ocurrió un error inesperado. Recargá la app.'}
                    </p>
                    <button
                        onClick={() => window.location.reload()}
                        className="mt-2 px-6 py-3 bg-primary text-white font-bold rounded-2xl active:scale-95 transition-transform"
                    >
                        Recargar
                    </button>
                </div>
            );
        }
        return this.props.children;
    }
}

// Route-based code splitting — each page loads only when first visited
const Layout        = lazy(() => import('./components/Layout'));
const Dashboard     = lazy(() => import('./pages/Dashboard'));
const NewSale       = lazy(() => import('./pages/NewSale'));
const Menu          = lazy(() => import('./pages/Menu'));
const Sales         = lazy(() => import('./pages/Sales'));
const Inventory     = lazy(() => import('./pages/Inventory'));
const CostCalculator = lazy(() => import('./pages/CostCalculator'));
const Profile       = lazy(() => import('./pages/Profile'));
const Login         = lazy(() => import('./pages/Login'));
const Register      = lazy(() => import('./pages/Register'));
const CreateEntry   = lazy(() => import('./pages/CreateEntry'));
const RecipeDetail  = lazy(() => import('./pages/RecipeDetail'));
const Clients       = lazy(() => import('./pages/Clients'));
const RecipesList   = lazy(() => import('./pages/RecipesList'));
const Orders        = lazy(() => import('./pages/Orders'));
const Production    = lazy(() => import('./pages/Production'));
const Budgets       = lazy(() => import('./pages/Budgets'));
const IngredientReport = lazy(() => import('./pages/IngredientReport'));
const Expenses       = lazy(() => import('./pages/Expenses'));

function PageLoader() {
    return (
        <div className="flex items-center justify-center min-h-screen bg-background-light dark:bg-background-dark">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary" />
        </div>
    );
}

// Columna centrada para las páginas sin barra de navegación (formularios, detalle, etc.)
// `wide`: pantallas de listado, que aprovechan el ancho del escritorio
function Shell({ children, wide = false }: { children: ReactNode; wide?: boolean }) {
    return <div className={`w-full mx-auto ${wide ? 'max-w-5xl' : 'max-w-3xl'}`}>{children}</div>;
}

// Login y registro, según el ancho de pantalla:
//  · móvil (<768 px): pantalla completa, como la app
//  · tablet (768–1023 px): tarjeta centrada
//  · escritorio (≥1024 px): pantalla dividida, panel de marca a la izquierda y formulario a la derecha
function AuthShell({ children }: { children: ReactNode }) {
    const { t } = useLanguage();
    return (
        <div className="w-full min-h-screen lg:grid lg:grid-cols-2">
            {/* Panel de marca: solo en pantallas grandes */}
            <aside className="hidden lg:flex relative overflow-hidden flex-col items-start justify-end p-14 text-white">
                <div className="absolute inset-0 bg-gradient-to-br from-primary via-primary/90 to-amber-700" />
                <div className="absolute inset-0 bg-gradient-to-t from-black/45 to-transparent" />
                <div className="absolute -top-24 -right-24 w-96 h-96 rounded-full bg-white/10" />
                <div className="absolute top-40 right-24 w-40 h-40 rounded-full bg-white/10" />
                <div className="absolute -bottom-32 -left-20 w-80 h-80 rounded-full bg-black/10" />
                <div className="relative max-w-md">
                    <div className="brightness-0 invert"><BurgerLogo size="xl" variant="light" /></div>
                    <p className="mt-4 text-2xl font-bold leading-snug text-white/90">
                        {t('register.bannerSubtitle')}
                    </p>
                </div>
            </aside>

            {/* Formulario */}
            <div className="w-full md:flex md:items-center md:justify-center md:p-8 lg:min-h-screen lg:p-12">
                <div className="w-full md:max-w-md
                    md:[&>div]:min-h-0 md:[&>div]:rounded-3xl md:[&>div]:overflow-hidden md:[&>div]:shadow-xl md:[&>div]:border md:[&>div]:border-border-light md:[&>div]:bg-surface-light dark:md:[&>div]:border-border-dark dark:md:[&>div]:bg-surface-dark
                    lg:[&>div]:rounded-none lg:[&>div]:shadow-none lg:[&>div]:border-0 lg:[&>div]:bg-transparent dark:lg:[&>div]:bg-transparent
                    lg:[&>div>div:nth-child(2)]:hidden">
                    {children}
                </div>
            </div>
        </div>
    );
}

function ProtectedRoute({ isAuthenticated, children }: { isAuthenticated: boolean; children: ReactNode }) {
    if (!isAuthenticated) return <Navigate to="/login" replace />;
    return <>{children}</>;
}

function AppUpdateChecker({ isAuthenticated }: { isAuthenticated: boolean }) {
    const { updateInfo, progress, downloadState, downloadError, handleDownload, handleRequestPermission, dismiss, retryDownload } =
        useAppUpdate(isAuthenticated);

    if (!updateInfo) return null;

    return (
        <UpdateDialog
            updateInfo={updateInfo}
            progress={progress}
            downloadState={downloadState}
            downloadError={downloadError}
            onDownload={handleDownload}
            onRequestPermission={handleRequestPermission}
            onDismiss={dismiss}
            onRetry={retryDownload}
        />
    );
}

function App() {
    useBodyScrollLock();
    // undefined = auth state not yet resolved; null = signed out
    const [user, setUser] = useState<User | null | undefined>(undefined);

    useEffect(() => {
        const unsubscribe = onAuthStateChanged(auth, (currentUser) => {
            // Only accept non-anonymous users as "authenticated"
            setUser(currentUser ?? null);
        });
        return () => unsubscribe();
    }, []);

    // Show loader while Firebase resolves the auth state
    if (user === undefined) return <PageLoader />;

    const isAuthenticated = user !== null && !user.isAnonymous;

    return (
        <ErrorBoundary>
        <LanguageProvider>
            {isAuthenticated && <AppUpdateChecker isAuthenticated={isAuthenticated} />}
            <HashRouter>
                <Suspense fallback={<PageLoader />}>
                    <Routes>
                        {/* Public */}
                        <Route
                            path="/login"
                            element={isAuthenticated ? <Navigate to="/" replace /> : <AuthShell><Login /></AuthShell>}
                        />
                        <Route
                            path="/register"
                            element={isAuthenticated ? <Navigate to="/" replace /> : <AuthShell><Register /></AuthShell>}
                        />

                        {/* Protected — standalone pages (no bottom nav) */}
                        <Route path="/new-sale" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><NewSale /></Shell></ProtectedRoute>} />
                        <Route path="/cost-calculator/:productId?" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><CostCalculator /></Shell></ProtectedRoute>} />
                        <Route path="/profile" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><Profile /></Shell></ProtectedRoute>} />
                        <Route path="/create-entry" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><CreateEntry /></Shell></ProtectedRoute>} />
                        <Route path="/recipe/:recipeId" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><RecipeDetail /></Shell></ProtectedRoute>} />
                        <Route path="/clients" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell wide><Clients /></Shell></ProtectedRoute>} />
                        <Route path="/recipes" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell wide><RecipesList /></Shell></ProtectedRoute>} />
                        <Route path="/production" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell><Production /></Shell></ProtectedRoute>} />
                        <Route path="/ingredient-report" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Shell wide><IngredientReport /></Shell></ProtectedRoute>} />

                        {/* Protected — pages WITH bottom navigation */}
                        <Route path="/" element={<ProtectedRoute isAuthenticated={isAuthenticated}><Layout /></ProtectedRoute>}>
                            <Route index element={<Dashboard />} />
                            <Route path="menu" element={<Menu />} />
                            <Route path="sales" element={<Sales />} />
                            <Route path="inventory" element={<Inventory />} />
                            <Route path="orders" element={<Orders />} />
                            <Route path="budgets" element={<Budgets />} />
                            <Route path="expenses" element={<Expenses />} />
                        </Route>

                        {/* Catch-all */}
                        <Route path="*" element={<Navigate to={isAuthenticated ? '/' : '/login'} replace />} />
                    </Routes>
                </Suspense>
            </HashRouter>
        </LanguageProvider>
        </ErrorBoundary>
    );
}

export default App;
