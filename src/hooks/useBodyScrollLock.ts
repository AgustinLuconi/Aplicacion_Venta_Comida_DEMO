import { useEffect } from 'react';

// Capas modales: overlays a pantalla completa con fondo oscuro o con z-index de modal (50+)
const MODAL_SELECTOR = '.fixed.inset-0';
const MODAL_Z = /(^|\s)z-(50|\[[5-9]\d\])(\s|$)/;

function hasOpenModal(): boolean {
    return Array.from(document.body.querySelectorAll<HTMLElement>(MODAL_SELECTOR)).some(el => {
        const cls = typeof el.className === 'string' ? el.className : '';
        return cls.includes('bg-black') || MODAL_Z.test(cls);
    });
}

/**
 * Bloquea el scroll de la página de fondo mientras haya un modal abierto
 * (formularios de edición, hojas inferiores, diálogos de confirmación).
 * Observa el DOM, así funciona en todas las pantallas sin tocar cada modal.
 */
export function useBodyScrollLock() {
    useEffect(() => {
        const html = document.documentElement;
        let locked = false;
        let frame = 0;
        let prev = { overflow: '', paddingRight: '' };

        const sync = () => {
            frame = 0;
            const shouldLock = hasOpenModal();
            if (shouldLock === locked) return;
            locked = shouldLock;
            if (shouldLock) {
                prev = { overflow: html.style.overflow, paddingRight: html.style.paddingRight };
                const scrollbar = window.innerWidth - html.clientWidth;
                html.style.overflow = 'hidden';
                if (scrollbar > 0) html.style.paddingRight = `${scrollbar}px`;
            } else {
                html.style.overflow = prev.overflow;
                html.style.paddingRight = prev.paddingRight;
            }
        };

        const observer = new MutationObserver(() => {
            if (!frame) frame = requestAnimationFrame(sync);
        });
        observer.observe(document.body, { childList: true, subtree: true });
        sync();

        return () => {
            observer.disconnect();
            if (frame) cancelAnimationFrame(frame);
            if (locked) {
                html.style.overflow = prev.overflow;
                html.style.paddingRight = prev.paddingRight;
            }
        };
    }, []);
}
