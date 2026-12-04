const SIZES = { sm: 40, md: 64, lg: 96 } as const;

export default function Logo({ size = 'md', text = true }: { size?: keyof typeof SIZES; text?: boolean }) {
  const px = SIZES[size];
  return (
    <div className="flex flex-col items-center gap-2">
      <div className="relative flex items-center justify-center" style={{ width: px, height: px }}>
        <div className="absolute inset-0 rounded-full bg-primary/10 blur-[20px]" />
        <svg viewBox="0 0 100 100" className="h-full w-full fill-none stroke-primary" style={{ strokeWidth: 1.6 }} aria-hidden>
          <path d="M25 40C25 25 75 25 75 40" strokeLinecap="round" />
          <path d="M20 48H80" strokeLinecap="round" />
          <rect x="20" y="54" width="60" height="6" rx="1" />
          <path d="M22 66H78" strokeLinecap="round" />
          <path d="M25 72C25 82 75 82 75 72" strokeLinecap="round" />
        </svg>
      </div>
      {text && (
        <h1 className="text-lg font-semibold uppercase leading-none tracking-tight text-ink dark:text-ink-dark">
          MyBurgers <span className="font-light text-primary">POS</span>
        </h1>
      )}
    </div>
  );
}
