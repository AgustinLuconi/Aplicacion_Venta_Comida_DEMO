/** Formats a number as ARS currency */
export function formatCurrency(amount: number): string {
    return new Intl.NumberFormat('es-AR', {
        style: 'currency',
        currency: 'ARS',
        maximumFractionDigits: 0,
    }).format(isNaN(amount) ? 0 : amount);
}

/** Formats a date to local Argentine string format (e.g., '31 ago. 2026') */
export function formatDate(timestamp: unknown): string {
    const d = toDate(timestamp);
    return d.toLocaleDateString('es-AR', { day: 'numeric', month: 'short', year: 'numeric' });
}

/** Normalises Firestore Timestamps, Date objects, numeric ms, or ISO strings to a JS Date */
export function toDate(timestamp: unknown): Date {
    if (!timestamp) return new Date();
    if (typeof timestamp === 'object' && timestamp !== null && 'toDate' in timestamp) {
        return (timestamp as { toDate: () => Date }).toDate();
    }
    if (timestamp instanceof Date) return timestamp;
    if (typeof timestamp === 'number' || typeof timestamp === 'string') {
        const parsed = new Date(timestamp);
        if (!isNaN(parsed.getTime())) return parsed;
    }
    return new Date();
}

/** Validates an image File — returns an error message or null if valid */
export function validateImageFile(file: File, maxMb = 5): string | null {
    const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    if (!ALLOWED_TYPES.includes(file.type)) {
        return 'Solo se permiten imágenes JPG, PNG, WebP o GIF.';
    }
    if (file.size > maxMb * 1024 * 1024) {
        return `La imagen no puede superar los ${maxMb} MB.`;
    }
    return null;
}
