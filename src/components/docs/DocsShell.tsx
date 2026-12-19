'use client';

import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import { DocsHeader } from './DocsHeader';
import { DocsSidebar } from './DocsSidebar';
import { DOC_GROUPS } from './sections';
import type { DocSection } from './types';

const h2 = 'text-[30px] leading-[1.15] font-extrabold tracking-[-0.02em]';

function Section({ s, group }: { s: DocSection; group: string }) {
  if (s.variant === 'hero') {
    return (
      <section id={s.id} className="flex scroll-mt-6 flex-col gap-4">
        <div className="font-mono text-[13px] text-muted">Docs / {group}</div>
        <h1 className="text-[clamp(34px,4.4vw,52px)] leading-[1.04] font-extrabold tracking-[-0.035em]">{s.title}</h1>
        {s.body}
      </section>
    );
  }
  if (s.variant === 'dark') {
    return (
      <section id={s.id} className="flex scroll-mt-6 flex-col gap-4 rounded-[28px] bg-foreground p-8 text-white">
        <h2 className={h2}>{s.title}</h2>
        {s.body}
      </section>
    );
  }
  return (
    <section id={s.id} className="flex scroll-mt-6 flex-col gap-3.5">
      <h2 className={h2}>{s.title}</h2>
      {s.body}
    </section>
  );
}

const matches = (s: DocSection, q: string) => `${s.nav} ${s.title} ${s.keywords ?? ''}`.toLowerCase().includes(q);

export function DocsShell() {
  const [query, setQuery] = useState('');
  const q = useDeferredValue(query.trim().toLowerCase());
  const [active, setActive] = useState(DOC_GROUPS[0].sections[0].id);

  const groups = useMemo(
    () =>
      q
        ? DOC_GROUPS.map((g) => ({ ...g, sections: g.sections.filter((s) => matches(s, q)) })).filter((g) => g.sections.length)
        : DOC_GROUPS,
    [q],
  );

  // highlight the section nearest the top of the viewport
  useEffect(() => {
    const els = groups.flatMap((g) => g.sections.map((s) => document.getElementById(s.id))).filter((e): e is HTMLElement => !!e);
    const io = new IntersectionObserver(
      (entries) => {
        const top = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
        if (top) setActive(top.target.id);
      },
      { rootMargin: '0px 0px -70% 0px' },
    );
    els.forEach((e) => io.observe(e));
    return () => io.disconnect();
  }, [groups]);

  return (
    <div className="min-h-screen bg-background text-base leading-[1.6]">
      <DocsHeader query={query} onQuery={setQuery} />
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-start gap-12 px-5 pt-10 pb-24 sm:px-8">
        <DocsSidebar groups={groups} active={active} />
        <main className="flex max-w-[820px] min-w-0 flex-[999_1_min(560px,100%)] flex-col gap-14 [&_p_a]:text-[#4f48c4] [&_p_a]:underline [&_p_a:hover]:text-foreground">
          {groups.length ? (
            groups.flatMap((g) => g.sections.map((s) => <Section key={s.id} s={s} group={g.label} />))
          ) : (
            <p className="text-muted">
              No sections match “{query}”.{' '}
              <button onClick={() => setQuery('')} className="font-semibold text-foreground underline">
                Clear search
              </button>
            </p>
          )}
        </main>
      </div>
    </div>
  );
}
