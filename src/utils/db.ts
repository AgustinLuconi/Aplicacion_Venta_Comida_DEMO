import { collection, doc } from 'firebase/firestore';
import { db, auth } from '../firebase';

/**
 * Safely returns the current authenticated user's UID.
 * Throws a descriptive error if accessed without an active session.
 */
export const getUserId = (): string => {
    const uid = auth.currentUser?.uid;
    if (!uid) {
        throw new Error('Usuario no autenticado en Firebase Auth');
    }
    return uid;
};

export const userCol = (name: string) =>
    collection(db, 'users', getUserId(), name);

export const userDoc = (name: string, id: string) =>
    doc(db, 'users', getUserId(), name, id);
