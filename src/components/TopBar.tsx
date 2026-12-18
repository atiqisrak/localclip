"use client";

import { useSyncExternalStore } from "react";

const subscribe = () => () => {};
const getBackend = () =>
  typeof navigator !== "undefined" && "gpu" in navigator ? "WebGPU" : "WASM";

export function TopBar({ onHome, status }: { onHome?: () => void; status?: string }) {
  const backend = useSyncExternalStore(subscribe, getBackend, () => null);
  const label = status ?? (backend ? `${backend} Ready` : "Checking this browser");

  return (
    <header className="flex min-h-11 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-b border-line px-6">
      <div className="flex flex-wrap items-center gap-3.5">
        <button
          onClick={onHome}
          className="flex items-center gap-2 text-xl font-extrabold tracking-[-0.02em]"
        >
          <span className="inline-block size-5 rounded-[7px] bg-lime" />
          localclip
        </button>
        <span className="inline-flex items-center gap-2 rounded-full border border-line bg-white px-3 py-[3px] font-mono text-xs text-foreground/80">
          <span className="size-2 rounded-full bg-lime shadow-[0_0_0_3px_rgba(184,242,51,.35)]" />
          {label} · 0 Bytes Uploaded
        </span>
      </div>
      <nav className="flex items-center gap-5 text-[15px] font-medium text-muted">
        <a href="https://atiqisrak.space" className="hover:text-foreground">
          by Atiq Israk
        </a>
        <a href="https://atiqisrak.space/tools" className="hover:text-foreground">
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
