import { useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { StoreProvider } from './lib/store';
import { SessionProvider, useSession, useTheme } from './lib/session';
import { ToastProvider } from './components/ui';
import Layout from './components/Layout';
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import NewSale from './pages/NewSale';
import Menu from './pages/Menu';
import Sales from './pages/Sales';
import Inventory from './pages/Inventory';
import Orders from './pages/Orders';
import Budgets from './pages/Budgets';
import Expenses from './pages/Expenses';
import Production from './pages/Production';
import CostCalculator from './pages/CostCalculator';
import Clients from './pages/Clients';
import RecipesList from './pages/RecipesList';
import RecipeDetail from './pages/RecipeDetail';
import CreateEntry from './pages/CreateEntry';
import IngredientReport from './pages/IngredientReport';
import Profile from './pages/Profile';

function Guard({ children }: { children: React.ReactNode }) {
  const { signedIn } = useSession();
  return signedIn ? <>{children}</> : <Navigate to="/login" replace />;
}

/** Cada navegación vuelve al tope del scroll del contenedor "app-shell". */
function ScrollTop() {
  const { pathname } = useLocation();
  useEffect(() => { document.querySelector('.app-scroll')?.scrollTo(0, 0); }, [pathname]);
  return null;
}

function Routing() {
  const { signedIn } = useSession();
  const g = (el: React.ReactNode) => <Guard>{el}</Guard>;
  return (
    <>
      <ScrollTop />
      <Routes>
        <Route path="/login" element={signedIn ? <Navigate to="/" replace /> : <Login />} />
        <Route path="/new-sale" element={g(<NewSale />)} />
        <Route path="/cost-calculator/:productId?" element={g(<CostCalculator />)} />
        <Route path="/profile" element={g(<Profile />)} />
        <Route path="/create-entry" element={g(<CreateEntry />)} />
        <Route path="/recipe/:recipeId" element={g(<RecipeDetail />)} />
        <Route path="/recipes" element={g(<RecipesList />)} />
        <Route path="/clients" element={g(<Clients />)} />
        <Route path="/menu" element={g(<Menu />)} />
        <Route path="/production" element={g(<Production />)} />
        <Route path="/ingredient-report" element={g(<IngredientReport />)} />
        <Route element={g(<Layout />)}>
          <Route index element={<Dashboard />} />
          <Route path="orders" element={<Orders />} />
          <Route path="sales" element={<Sales />} />
          <Route path="inventory" element={<Inventory />} />
          <Route path="budgets" element={<Budgets />} />
          <Route path="expenses" element={<Expenses />} />
        </Route>
        <Route path="*" element={<Navigate to={signedIn ? '/' : '/login'} replace />} />
      </Routes>
    </>
  );
}

function Shell() {
  useTheme();
  return (
    <div className="app-shell font-sans text-ink dark:text-ink-dark">
      <HashRouter>
        <ToastProvider>
          <div className="app-scroll"><Routing /></div>
        </ToastProvider>
      </HashRouter>
    </div>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <StoreProvider>
        <Shell />
      </StoreProvider>
    </SessionProvider>
  );
}
