import { useEffect, useState } from 'react';
import { Monitor, Tablet, Smartphone } from 'lucide-react';

/**
 * Solo para la demo: marco con un selector de vista (computadora / tablet / móvil).
 *
 * La app se muestra dentro de un <iframe> cuyo ancho cambia. Así los breakpoints
 * responsive (que miran el ancho de la ventana) reaccionan como en un dispositivo real,
 * y como el iframe no se recarga al cambiar de vista, los datos de la sesión se conservan.
 */

type View = 'desktop' | 'tablet' | 'mobile';

const VIEWS: { id: View; label: string; width: number | null; height: number | null; Icon: typeof Monitor }[] = [
    { id: 'desktop', label: 'Computadora', width: null, height: null, Icon: Monitor },
    { id: 'tablet', label: 'Tablet', width: 820, height: 1180, Icon: Tablet },
    { id: 'mobile', label: 'Móvil', width: 390, height: 844, Icon: Smartphone },
];

const STORAGE_KEY = 'demo-view';

function detectView(): View {
    const w = window.innerWidth;
    return w < 768 ? 'mobile' : w < 1024 ? 'tablet' : 'desktop';
}

export default function DemoFrame() {
    // null = sin elegir: la app ocupa todo el ancho y se resalta la vista que corresponde a la ventana
    const [selected, setSelected] = useState<View | null>(() => {
        const saved = sessionStorage.getItem(STORAGE_KEY);
        return saved === 'tablet' || saved === 'mobile' || saved === 'desktop' ? saved : null;
    });
    const [detected, setDetected] = useState<View>(detectView);
    const [src] = useState(() => `${location.pathname}?embed=1${location.hash}`);

    useEffect(() => {
        const onResize = () => setDetected(detectView());
        window.addEventListener('resize', onResize);
        return () => window.removeEventListener('resize', onResize);
    }, []);

    // La app (dentro del iframe) avisa su ruta para que el enlace de la barra de direcciones siga siendo compartible
    useEffect(() => {
        const onMessage = (e: MessageEvent) => {
            if (e.origin === location.origin && e.data?.type === 'demo-hash' && typeof e.data.hash === 'string') {
                history.replaceState(null, '', location.pathname + location.search + e.data.hash);
            }
        };
        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, []);

    const choose = (id: View) => {
        setSelected(id);
        sessionStorage.setItem(STORAGE_KEY, id);
    };

    const active = selected ?? detected;
    const current = VIEWS.find(v => v.id === active)!;
    const framed = selected !== null && current.width !== null;

    return (
        <div className="fixed inset-0 flex flex-col bg-slate-900">
            <div className="shrink-0 h-12 flex items-center justify-center gap-3 px-3 bg-slate-950 border-b border-white/10 text-white z-10">
                <span className="hidden sm:inline text-xs font-semibold text-white/60">Cambiar vista</span>
                <div role="group" aria-label="Cambiar vista" className="flex items-center gap-1 rounded-xl bg-white/10 p-1">
                    {VIEWS.map(({ id, label, Icon }) => (
                        <button
                            key={id}
                            type="button"
                            onClick={() => choose(id)}
                            aria-pressed={active === id}
                            title={label}
                            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                                active === id ? 'bg-primary text-white' : 'text-white/70 hover:bg-white/10'
                            }`}
                        >
                            <Icon size={16} />
                            <span className="hidden sm:inline">{label}</span>
                        </button>
                    ))}
                </div>
                {framed && (
                    <span className="hidden md:inline text-xs text-white/50">
                        {current.width} × {current.height}
                    </span>
                )}
            </div>

            <div className={`flex-1 min-h-0 flex items-center justify-center ${framed ? 'p-4' : ''}`}>
                <iframe
                    title="MyBurgers POS (Demo)"
                    src={src}
                    className={`bg-background-light border-0 transition-[width,height,border-radius] duration-300 ${
                        framed ? 'rounded-[28px] shadow-2xl ring-8 ring-slate-800' : ''
                    }`}
                    style={{
                        width: framed ? current.width! : '100%',
                        height: framed ? current.height! : '100%',
                        maxWidth: '100%',
                        maxHeight: '100%',
                    }}
                />
            </div>
        </div>
    );
}
