import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';

/**
 * Flecha de volver para los encabezados de las pantallas principales.
 * Si no hay historial previo (p. ej. se abrió el enlace directo), vuelve al inicio.
 */
export default function BackButton({ className = '' }: { className?: string }) {
    const navigate = useNavigate();
    const goBack = () => {
        if (window.history.state && window.history.state.idx > 0) navigate(-1);
        else navigate('/');
    };
    return (
        <button
            type="button"
            onClick={goBack}
            aria-label="Volver"
            className={`flex size-10 shrink-0 items-center justify-center rounded-full text-text-main-light dark:text-text-main-dark hover:bg-black/5 dark:hover:bg-white/10 transition-colors ${className}`}
        >
            <ArrowLeft size={22} />
        </button>
    );
}
