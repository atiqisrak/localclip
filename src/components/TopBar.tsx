"use client";

import { useEffect, useState } from "react";
import { computeLabel, type ComputeLabel } from "@/lib/support";

export function TopBar({ onHome, status }: { onHome?: () => void; status?: string }) {
  const [backend, setBackend] = useState<ComputeLabel | null>(null);
  useEffect(() => {
    let live = true;
    computeLabel().then((b) => live && setBackend(b));
    return () => {
      live = false;
    };
  }, []);
  const label = status ?? (backend ? `${backend} Ready` : "Checking this browser");

  return (
    <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-6">
      <div className="flex flex-wrap items-center gap-3.5">
        <button
          onClick={onHome}
          className="flex items-center gap-2 text-xl font-extrabold tracking-[-0.02em]"
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo-icon.png" alt="" width={28} height={28} className="size-7" />
          localclip
        </button>
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-[3px] font-mono text-xs text-foreground/80">
          <span className="size-2 rounded-full bg-lime shadow-[0_0_0_3px_rgba(184,242,51,.35)]" />
          {label}<span className="hidden sm:inline"> · 0 Bytes Uploaded</span>
        </span>
      </div>
      <nav className="flex items-center gap-5 text-[15px] font-medium text-muted">
        <a href="/docs" className="hover:text-foreground">
          Docs
        </a>
        <a href="/changelog" className="hidden hover:text-foreground sm:inline">
          Changelog
        </a>
        <a href="https://atiqisrak.space" className="hidden hover:text-foreground sm:inline">
          by Atiq Israk
        </a>
        <a href="https://atiqisrak.space/tools" className="hidden hover:text-foreground sm:inline">
          More Tools
        </a>
        <a
          href="https://github.com/atiqisrak/localclip"
          className="rounded-full bg-foreground px-3.5 py-1 text-white"
        >
          GitHub ★
        </a>
      </nav>
    </header>
  );
}
