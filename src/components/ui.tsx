import type { AnchorHTMLAttributes, ButtonHTMLAttributes, ReactNode } from 'react';

type Variant = 'primary' | 'ghost' | 'lilac' | 'lime';

const variants: Record<Variant, string> = {
  primary: 'bg-foreground text-white hover:bg-black/80',
  ghost: 'border-2 border-foreground bg-transparent text-foreground hover:bg-foreground/5',
  lilac: 'bg-lilac-soft text-foreground hover:bg-lilac/60',
  lime: 'bg-lime text-foreground hover:bg-lime-soft',
};

export function Btn({
  variant = 'primary',
  className = '',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition-colors disabled:opacity-40 ${variants[variant]} ${className}`}
    />
  );
}

/** A link styled like Btn, for downloads and external pages. */
export function LinkBtn({
  variant = 'primary',
  className = '',
  ...props
}: AnchorHTMLAttributes<HTMLAnchorElement> & { variant?: Variant }) {
  return (
    <a
      {...props}
      className={`inline-flex min-h-12 items-center justify-center gap-2 rounded-full px-6 text-base font-bold transition-colors ${variants[variant]} ${className}`}
    />
  );
}

/** Apple logo glyph (Simple Icons, CC0), inline so no third-party request is made. */
export function AppleLogo({ size = 18, className = '' }: { size?: number; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} fill="currentColor" aria-hidden className={className}>
      <path d="M12.152 6.896c-.948 0-2.415-1.078-3.96-1.04-2.04.027-3.91 1.183-4.961 3.014-2.117 3.675-.546 9.103 1.519 12.09 1.013 1.454 2.208 3.09 3.792 3.039 1.52-.065 2.09-.987 3.935-.987 1.831 0 2.35.987 3.96.948 1.637-.026 2.676-1.48 3.676-2.948 1.156-1.688 1.636-3.325 1.662-3.415-.039-.013-3.182-1.221-3.22-4.857-.026-3.04 2.48-4.494 2.597-4.559-1.429-2.09-3.623-2.324-4.39-2.376-2-.156-3.675 1.09-4.61 1.09zM15.53 3.83c.843-1.012 1.4-2.427 1.245-3.83-1.207.052-2.662.805-3.532 1.818-.78.896-1.454 2.338-1.273 3.714 1.338.104 2.715-.688 3.559-1.701" />
    </svg>
  );
}

export function Mono({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`font-mono text-[12.5px] text-muted ${className}`}>{children}</span>;
}

export const tints = ['var(--lime-soft)', 'var(--lilac-soft)', 'var(--peach)', 'var(--mint)', 'var(--sky)'];

export function ScoreTile({ score, tint, size = 52 }: { score: number; tint: string; size?: number }) {
  return (
    <span
      className="flex flex-none items-center justify-center rounded-2xl font-mono text-xl font-semibold"
      style={{ width: size, height: size, background: tint }}
    >
      {score}
    </span>
  );
}

export function Progress({ value, className = '' }: { value: number; className?: string }) {
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-line-soft ${className}`}>
      <div
        className="h-full rounded-full bg-lime transition-[width] duration-200"
        style={{ width: `${Math.round(Math.min(1, Math.max(0, value)) * 100)}%` }}
      />
    </div>
  );
}

export function Heading({ children, sub }: { children: ReactNode; sub?: ReactNode }) {
  return (
    <div className="flex flex-col gap-2">
      <h1 className="text-[44px] leading-[1.05] font-extrabold tracking-[-0.03em]">{children}</h1>
      {sub && <p className="text-[17px] font-medium text-muted">{sub}</p>}
    </div>
  );
}
