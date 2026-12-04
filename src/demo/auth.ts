/**
 * Reemplazo en memoria de `firebase/auth` para la demo. No valida credenciales ni habla con ningún servidor:
 * cualquier email/contraseña (o el botón de Google) abre una sesión de demostración.
 */
export interface UserInfo { providerId: string }
export interface User {
    uid: string;
    displayName: string | null;
    email: string | null;
    isAnonymous: boolean;
    providerData: UserInfo[];
}
export interface Auth { currentUser: User | null }

export const DEMO_UID = 'demo-user';
const make = (email: string | null, name: string | null, provider = 'password'): User =>
    ({ uid: DEMO_UID, displayName: name, email, isAnonymous: false, providerData: [{ providerId: provider }] });

const subs = new Set<(u: User | null) => void>();
const KEY = 'demo-session';
const stored = sessionStorage.getItem(KEY);
export const demoAuth: Auth = { currentUser: stored ? (JSON.parse(stored) as User) : null };

function setUser(u: User | null) {
    demoAuth.currentUser = u;
    if (u) sessionStorage.setItem(KEY, JSON.stringify(u)); else sessionStorage.removeItem(KEY);
    subs.forEach((f) => f(u));
}

export const getAuth = () => demoAuth;
export function onAuthStateChanged(_a: Auth, cb: (u: User | null) => void) {
    subs.add(cb);
    queueMicrotask(() => cb(demoAuth.currentUser));
    return () => { subs.delete(cb); };
}
export async function signInWithEmailAndPassword(_a: Auth, email: string, _password: string) {
    setUser(make(email || 'demo@ejemplo.com', 'Cuenta Demo'));
    return { user: demoAuth.currentUser! };
}
export async function createUserWithEmailAndPassword(_a: Auth, email: string, _password: string) {
    setUser(make(email, null));
    return { user: demoAuth.currentUser! };
}
export async function updateProfile(user: User, patch: { displayName?: string | null }) {
    setUser({ ...user, ...patch });
}
export class GoogleAuthProvider {
    static credential(_idToken: string | null) { return { providerId: 'google.com' }; }
}
export async function signInWithPopup(_a: Auth, _p: GoogleAuthProvider) {
    setUser(make('demo@ejemplo.com', 'Cuenta Demo', 'google.com'));
    return { user: demoAuth.currentUser! };
}
export const signInWithCredential = async (_a: Auth, _c: unknown) => signInWithPopup(_a, new GoogleAuthProvider());
export async function sendPasswordResetEmail(_a: Auth, _email: string) { /* simulado */ }
export async function signOut(_a: Auth) { setUser(null); }
