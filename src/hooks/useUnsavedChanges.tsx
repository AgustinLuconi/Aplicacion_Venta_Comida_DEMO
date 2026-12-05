import { useState } from 'react';
import ConfirmDialog from '../components/ConfirmDialog';
import { useLanguage } from '../contexts/LanguageContext';

/**
 * Avisa antes de cerrar un formulario con cambios sin guardar.
 *
 * - `isOpen`: si el formulario está abierto.
 * - `snapshot`: todo el estado editable del formulario (debe ser serializable a JSON).
 *   Al abrirse se guarda como punto de partida; si al cerrar es distinto, se pide confirmación.
 * - `onClose`: cierra el formulario de verdad.
 *
 * Usar `requestClose` en la X, el fondo oscuro y el botón Cancelar; renderizar `dialog` una vez.
 * Los cierres tras guardar siguen llamando a `onClose` directamente (sin aviso).
 */
export function useUnsavedChanges(isOpen: boolean, snapshot: unknown, onClose: () => void) {
    const { t } = useLanguage();
    const current = JSON.stringify(snapshot);
    const [baseline, setBaseline] = useState<string | null>(null);
    const [confirming, setConfirming] = useState(false);

    // Se ajusta durante el render (patrón de React): al abrir, el estado ya trae los datos iniciales
    if (isOpen && baseline === null) setBaseline(current);
    if (!isOpen && baseline !== null) {
        setBaseline(null);
        setConfirming(false);
    }

    const isDirty = isOpen && baseline !== null && baseline !== current;

    const requestClose = () => {
        if (isDirty) setConfirming(true);
        else onClose();
    };

    const dialog = (
        <ConfirmDialog
            open={confirming}
            title={t('common.discardTitle')}
            message={t('common.discardMessage')}
            confirmLabel={t('common.discardConfirm')}
            cancelLabel={t('common.discardKeep')}
            onConfirm={() => { setConfirming(false); onClose(); }}
            onCancel={() => setConfirming(false)}
        />
    );

    return { requestClose, dialog };
}
