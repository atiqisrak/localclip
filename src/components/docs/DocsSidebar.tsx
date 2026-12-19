import type { DocGroup } from './types';

export function DocsSidebar({ groups, active }: { groups: DocGroup[]; active: string }) {
  return (
    <nav aria-label="Docs" className="flex w-full flex-[1_1_220px] md:max-w-[260px] flex-col gap-[22px] text-[15px] md:sticky md:top-6">
      {groups.map((g) => (
        <div key={g.label} className="flex flex-col gap-0.5">
          <div className="px-3 pb-1.5 text-xs font-bold tracking-[.1em] text-muted uppercase">{g.label}</div>
          {g.sections.map((s) => (
            <a
              key={s.id}
              href={`#${s.id}`}
              aria-current={active === s.id ? 'location' : undefined}
              className={`rounded-xl px-3 py-2 ${active === s.id ? 'bg-card font-bold text-foreground' : 'text-[#3d3b35] hover:text-foreground'}`}
            >
              {s.nav}
            </a>
          ))}
        </div>
      ))}
    </nav>
  );
}
