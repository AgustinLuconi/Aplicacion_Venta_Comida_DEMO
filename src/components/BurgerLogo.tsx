interface BurgerLogoProps {
    size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
    showText?: boolean;
    variant?: 'light' | 'dark' | 'auto';
}

const SIZES = {
    xs: { icon: 28, text: 'text-[10px]', gap: 'gap-0.5' },
    sm: { icon: 40, text: 'text-xs', gap: 'gap-1' },
    md: { icon: 64, text: 'text-base', gap: 'gap-2' },
    lg: { icon: 96, text: 'text-xl', gap: 'gap-3' },
    xl: { icon: 128, text: 'text-3xl', gap: 'gap-4' },
} as const;

export default function BurgerLogo({ size = 'md', showText = true, variant = 'auto' }: BurgerLogoProps) {
    const s = SIZES[size];

    const textColor = variant === 'light'
        ? 'text-slate-100'
        : variant === 'dark'
            ? 'text-slate-900'
            : 'text-text-main-light dark:text-text-main-dark';

    return (
        <div className={`flex flex-col items-center ${s.gap}`}>
            {/* Elegant Thin-Line Burger SVG */}
            <div className="relative flex items-center justify-center" style={{ width: s.icon, height: s.icon }}>
                {/* Subtle glow */}
                <div className="absolute inset-0 bg-primary/10 blur-[20px] rounded-full" />
                <svg
                    className="w-full h-full text-primary fill-none stroke-current"
                    viewBox="0 0 100 100"
                    xmlns="http://www.w3.org/2000/svg"
                    style={{ strokeWidth: '1.5px' }}
                >
                    {/* Top Bun — Modern Curve */}
                    <path d="M25 40 C 25 25, 75 25, 75 40" strokeLinecap="round" />
                    {/* Lettuce / Detail Layer */}
                    <path d="M20 48 L80 48" strokeLinecap="round" />
                    {/* Main Patty — Strong Geometric */}
                    <rect x="20" y="54" width="60" height="6" rx="1" />
                    {/* Cheese / Detail Layer */}
                    <path d="M22 66 L78 66" strokeLinecap="round" />
                    {/* Bottom Bun */}
                    <path d="M25 72 C 25 82, 75 82, 75 72" strokeLinecap="round" />
                </svg>
            </div>

            {/* Typography */}
            {showText && (
                <div className={`flex flex-col items-center ${s.gap}`}>
                    <h1 className={`${textColor} ${s.text} font-semibold tracking-[-0.03em] uppercase leading-none`}>
                        MyBurgers <span className="text-primary font-light">POS</span>
                    </h1>
                </div>
            )}
        </div>
    );
}
