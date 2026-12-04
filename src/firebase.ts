/**
 * Punto único de "backend" de la app.
 * En la versión real acá se inicializa Firebase (Firestore, Auth y Storage) con las credenciales del proyecto.
 * En esta demo no hay servidor ni credenciales: `firebase/*` se resuelve a src/demo/* (ver vite.config.ts),
 * que guarda todo en memoria, y se cargan datos de ejemplo ficticios.
 */
import { getFirestore } from 'firebase/firestore';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { seedDemoData } from './demo/seed';

export const db = getFirestore();
export const auth = getAuth();
export const provider = new GoogleAuthProvider();
export const storage = getStorage();

seedDemoData();
