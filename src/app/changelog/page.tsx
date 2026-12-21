import type { Metadata } from 'next';
import Link from 'next/link';
import { RELEASES, type ChangeKind } from '@/lib/changelog';

export const metadata: Metadata = {
  title: 'Changelog | localclip',
  description: 'What is new in localclip: releases, features and fixes for the web app and the Mac and Windows apps.',
  alternates: { canonical: '/changelog' },
};

const KIND: Record<ChangeKind, { label: string; cls: string }> = {
  added: { label: 'New', cls: 'bg-lime' },
  changed: { label: 'Improved', cls: 'bg-lilac-soft' },
  fixed: { label: 'Fixed', cls: 'bg-peach' },
};

function fmt(iso: string) {
  return new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-US', {
    year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC',
  });
}

export default function ChangelogPage() {
  return (
    <div className="min-h-screen">
      <header className="border-b border-line">
        <div className="mx-auto flex max-w-[860px] items-center justify-between gap-4 px-5 py-[18px] sm:px-8">
          <Link href="/" className="flex items-center gap-2 text-xl font-extrabold tracking-[-0.02em]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.png" alt="" width={28} height={28} className="size-7" />
            localclip
          </Link>
          <nav className="flex items-center gap-5 text-[15px] font-semibold">
            <Link href="/docs" className="text-muted hover:text-foreground">Docs</Link>
            <Link href="/" className="rounded-full bg-foreground px-4 py-2 text-white">Open the app</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-[860px] px-5 pb-24 pt-14 sm:px-8">
        <p className="font-mono text-[13px] text-muted">Changelog</p>
        <h1 className="mt-3 text-[clamp(34px,4.4vw,52px)] leading-[1.04] font-extrabold tracking-[-0.035em]">
          What&apos;s new
        </h1>
        <p className="mt-4 max-w-[56ch] text-lg text-muted">
          Every release of localclip, newest first. Everything still runs on your device.
        </p>

        <ol className="mt-14 flex flex-col gap-12">
          {RELEASES.map((r) => (
            <li key={r.version} className="grid gap-4 sm:grid-cols-[170px_1fr] sm:gap-10">
              <div className="sm:pt-1.5">
                <span className="inline-block rounded-full border border-line bg-white px-3 py-[3px] font-mono text-xs font-semibold">
                  {r.version}
                </span>
                <time dateTime={r.date} className="mt-2 block font-mono text-[13px] text-subtle">
                  {fmt(r.date)}
                </time>
              </div>
              <article className="rounded-[20px] border border-line bg-card p-6 sm:p-7">
                <h2 className="text-2xl font-extrabold tracking-[-0.02em]">{r.title}</h2>
                {r.summary && <p className="mt-2 text-muted">{r.summary}</p>}
                <ul className="mt-5 flex flex-col gap-3">
                  {r.changes.map((c, i) => (
                    <li key={i} className="flex items-baseline gap-3">
                      <span className={`shrink-0 rounded-full px-2.5 py-[2px] text-xs font-bold ${KIND[c.kind].cls}`}>
                        {KIND[c.kind].label}
                      </span>
                      <span className="text-[15px] leading-relaxed">{c.text}</span>
                    </li>
                  ))}
                </ul>
              </article>
            </li>
          ))}
        </ol>

        <p className="mt-16 text-sm text-muted">
          Full history on{' '}
          <a href="https://github.com/atiqisrak/localclip/releases" className="font-semibold text-foreground underline">
            GitHub releases
          </a>
          .
        </p>
      </main>
    </div>
  );
}
