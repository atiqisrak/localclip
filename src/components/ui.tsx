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
