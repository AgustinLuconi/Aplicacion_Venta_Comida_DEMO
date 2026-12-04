interface Props {
    open: boolean;
    title: string;
    message?: string;
    confirmLabel?: string;
    cancelLabel?: string;
    variant?: 'danger' | 'primary';
    onConfirm: () => void;
    onCancel: () => void;
}

/**
 * Mobile-first bottom-sheet confirmation dialog.
 * Replaces window.confirm() across the app — works on touch devices,
 * supports i18n, and matches the app design system.
 */
export default function ConfirmDialog({
    open,
    title,
    message,
    confirmLabel = 'Confirmar',
    cancelLabel = 'Cancelar',
    variant = 'danger',
    onConfirm,
    onCancel,
}: Props) {
    if (!open) return null;

    return (
        <div className="fixed inset-0 z-[70] flex items-end">
            {/* Backdrop */}
            <div
                className="absolute inset-0 bg-black/50 backdrop-blur-sm animate-fade-in"
                onClick={onCancel}
            />

            {/* Bottom sheet */}
            <div className="relative w-full md:max-w-xl md:mx-auto bg-surface-light dark:bg-surface-dark rounded-t-3xl shadow-2xl animate-slide-up">
                {/* Drag handle */}
                <div className="w-10 h-1 bg-border-light dark:bg-border-dark rounded-full mx-auto mt-3" />

                <div className="px-6 pt-5 pb-10 space-y-2">
                    <h2 className="text-lg font-bold text-text-main-light dark:text-text-main-dark text-center">
                        {title}
                    </h2>
                    {message && (
                        <p className="text-sm text-text-sub-light dark:text-text-sub-dark text-center leading-relaxed">
                            {message}
                        </p>
                    )}

                    <div className="flex flex-col gap-3 pt-4">
                        <button
                            onClick={onConfirm}
                            className={`w-full py-4 rounded-2xl font-bold text-base text-white
                                transition-transform active:scale-95
                                ${variant === 'danger'
                                    ? 'bg-red-500 active:bg-red-600'
                                    : 'bg-primary active:bg-primary/90'
                                }`}
                        >
                            {confirmLabel}
                        </button>
                        <button
                            onClick={onCancel}
                            className="w-full py-4 rounded-2xl font-bold text-base
                                text-text-main-light dark:text-text-main-dark
                                bg-background-light dark:bg-background-dark
                                border border-border-light dark:border-border-dark
                                transition-transform active:scale-95"
                        >
                            {cancelLabel}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
