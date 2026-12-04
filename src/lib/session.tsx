import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

/** Sesión de demostración: no hay autenticación real, solo una bandera local. */
interface Session { signedIn: boolean; signIn: () => void; signOut: () => void }
const Ctx = createContext<Session>({ signedIn: false, signIn: () => {}, signOut: () => {} });
export const useSession = () => useContext(Ctx);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [signedIn, setSignedIn] = useState(() => sessionStorage.getItem('demo-session') === '1');
  const signIn = useCallback(() => { sessionStorage.setItem('demo-session', '1'); setSignedIn(true); }, []);
  const signOut = useCallback(() => { sessionStorage.removeItem('demo-session'); setSignedIn(false); }, []);
  return <Ctx.Provider value={{ signedIn, signIn, signOut }}>{children}</Ctx.Provider>;
}

export type ThemePref = 'light' | 'dark' | 'system';
export function useTheme() {
  const [pref, setPref] = useState<ThemePref>(() => (localStorage.getItem('demo-theme') as ThemePref) || 'system');
  useEffect(() => {
    const apply = () => {
      const dark = pref === 'dark' || (pref === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      document.documentElement.classList.toggle('dark', dark);
    };
    apply();
    localStorage.setItem('demo-theme', pref);
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [pref]);
  return [pref, setPref] as const;
}
