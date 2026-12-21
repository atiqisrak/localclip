import Link from 'next/link';

export function DocsHeader({ query, onQuery }: { query: string; onQuery: (q: string) => void }) {
  return (
    <header className="border-b border-line">
      <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-[18px] sm:px-8">
        <Link href="/docs" className="flex items-center gap-2.5 text-xl font-extrabold tracking-[-0.02em]">
          <span className="flex size-8 items-center justify-center rounded-[10px] bg-foreground">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#b8f233" strokeWidth="2.6" strokeLinecap="round" aria-hidden="true">
              <path d="M8 5v14l11-7z" />
            </svg>
          </span>
          localclip <span className="font-mono text-sm font-medium text-muted">/docs</span>
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <label className="flex min-h-11 min-w-60 items-center gap-2 rounded-full bg-card px-4 focus-within:ring-2 focus-within:ring-accent">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#55534c" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <path d="M20 20l-3.5-3.5" />
            </svg>
            <span className="sr-only">Search docs</span>
            <input
              type="search"
              value={query}
              onChange={(e) => onQuery(e.target.value)}
              placeholder="Search docs"
              className="min-w-0 flex-1 border-0 bg-transparent text-[15px] outline-none"
            />
          </label>
          <Link href="/changelog" className="px-1.5 py-2.5 font-semibold">
            Changelog
          </Link>
          <a href="https://github.com/atiqisrak/localclip" className="px-1.5 py-2.5 font-semibold">
            GitHub
          </a>
          <Link href="/" className="flex min-h-11 items-center rounded-full bg-foreground px-5 font-bold text-white">
            Open the app
          </Link>
        </div>
      </div>
    </header>
  );
}
