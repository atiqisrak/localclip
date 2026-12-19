import type { ReactNode } from 'react';

/** Building blocks for docs sections. Content lives in ./sections, layout in DocsShell. */

export function P({ children, lead, dark }: { children: ReactNode; lead?: boolean; dark?: boolean }) {
  const tone = dark ? 'text-white/80' : 'text-[#3d3b35]';
  return <p className={`${tone} ${lead ? 'text-[19px]' : 'text-base'} text-pretty`}>{children}</p>;
}

export function Code({ children }: { children: ReactNode }) {
  return <code className="rounded-md bg-line-soft px-1.5 py-0.5 font-mono text-[.88em]">{children}</code>;
}

export function CodeBlock({ children }: { children: string }) {
  return (
    <pre className="overflow-x-auto rounded-2xl bg-foreground px-5 py-4 text-[#e8e6df]">
      <code className="font-mono text-[13px]">{children}</code>
    </pre>
  );
}

const card = 'rounded-[20px] bg-card shadow-[0_14px_34px_rgba(30,28,20,.07)]';

export function DataTable({ head, rows, strongFirst }: { head: string[]; rows: ReactNode[][]; strongFirst?: boolean }) {
  const cell = 'border-b border-line px-3.5 py-3 text-left align-top';
  return (
    <div className={`overflow-x-auto ${card}`}>
      <table className="w-full min-w-[520px] border-collapse text-[15px]">
        <thead>
          <tr>
            {head.map((h) => (
              <th key={h} className={`${cell} text-[13px] font-bold tracking-[.06em] text-muted uppercase`}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r} className="[&:last-child>td]:border-b-0">
              {row.map((c, i) => (
                <td key={i} className={`${cell} ${strongFirst && i === 0 ? 'font-bold' : ''}`}>
                  {c}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function Steps({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <ol className="flex flex-col gap-2.5">
      {items.map((s, i) => (
        <li key={s.title} className="flex gap-4 rounded-[18px] bg-card px-5 py-4">
          <span className="flex size-7 flex-none items-center justify-center rounded-full bg-lime text-sm font-extrabold">
            {i + 1}
          </span>
          <span>
            <strong>{s.title}.</strong> {s.body}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Cards({ items }: { items: { title: string; body: ReactNode }[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(180px,100%),1fr))] gap-3">
      {items.map((c) => (
        <div key={c.title} className="rounded-[18px] bg-card px-5 py-[18px]">
          <strong>{c.title}</strong>
          <p className="text-[15px] text-[#3d3b35]">{c.body}</p>
        </div>
      ))}
    </div>
  );
}

export function LinkCards({ items }: { items: { href: string; title: string; body: string; tint: string }[] }) {
  return (
    <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-3">
      {items.map((c) => (
        <a
          key={c.href}
          href={c.href}
          className={`flex flex-col gap-1 rounded-[20px] px-5 py-[18px] text-foreground no-underline transition-transform hover:-translate-y-0.5 ${c.tint}`}
        >
          <strong>{c.title}</strong>
          <span className="text-sm text-[#3d3b35]">{c.body}</span>
        </a>
      ))}
    </div>
  );
}

/** Mono checklist for dark sections. */
export function TerminalList({ items }: { items: string[] }) {
  return (
    <ol className="flex flex-col gap-2.5 font-mono text-sm">
      {items.map((t, i) => (
        <li key={t} className="rounded-[14px] bg-white/10 px-4 py-3">
          {i + 1} · {t}
        </li>
      ))}
    </ol>
  );
}
