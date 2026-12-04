/** Reemplazo en memoria de `firebase/storage`: los archivos se guardan como URLs locales (blob:) de la sesión. */
export interface FirebaseStorage { readonly __demo: true }
export const getStorage = (): FirebaseStorage => ({ __demo: true });
export interface StorageReference { fullPath: string }
export const ref = (_s: FirebaseStorage, path: string): StorageReference => ({ fullPath: path });

const files = new Map<string, string>();
export async function uploadBytes(r: StorageReference, file: Blob) {
    files.set(r.fullPath, URL.createObjectURL(file));
    return { ref: r };
}
export function uploadBytesResumable(r: StorageReference, file: Blob) {
    const task = {
        on(_evt: string, progress?: (s: { bytesTransferred: number; totalBytes: number }) => void, error?: (e: Error) => void, done?: () => void) {
            try {
                files.set(r.fullPath, URL.createObjectURL(file));
                progress?.({ bytesTransferred: file.size, totalBytes: file.size });
                queueMicrotask(() => done?.());
            } catch (e) { error?.(e as Error); }
        },
        snapshot: { ref: r },
        ref: r,
    };
    return task;
}
export async function getDownloadURL(r: StorageReference) {
    const url = files.get(r.fullPath);
    if (!url) throw new Error('storage/object-not-found');
    return url;
}
export async function deleteObject(r: StorageReference) { files.delete(r.fullPath); }
