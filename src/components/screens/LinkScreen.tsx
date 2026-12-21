"use client";

import { useEffect, useRef, useState } from "react";
import { Btn, Mono } from "@/components/ui";
import type { LinkProgress, LinkQuality } from "@/lib/link";

const QUALITIES: Array<[LinkQuality, string, string]> = [
  [480, "480p", "smallest"],
  [720, "720p", "recommended"],
  [1080, "1080p", "sharper, bigger"],
];

function stageText(p: LinkProgress): string {
  const pct = `${Math.round(p.fraction * 100)}%`;
  switch (p.stage) {
    case "setup":
      return `Getting the downloader (first time only, about 25 MB) ${pct}`;
    case "video":
      return `Downloading the video ${pct}`;
    case "audio":
      return `Downloading the audio ${pct}`;
    case "load":
      return `Opening it in the app ${pct}`;
    case "join":
      return "Joining video and audio…";
  }
}

interface Problem {
  message: string;
  canUpdate: boolean;
}

/** Desktop app only: paste a web link, get the video onto this computer, then analyze it like any file. */
export function LinkScreen({ onFile, onBack }: { onFile: (f: File) => void; onBack: () => void }) {
  const [url, setUrl] = useState("");
  const [quality, setQuality] = useState<LinkQuality>(720);
  const [busy, setBusy] = useState<LinkProgress | null>(null);
  const [problem, setProblem] = useState<Problem | null>(null);
  const ctl = useRef<AbortController | null>(null);

  // leaving the screen cancels a running download
  useEffect(() => () => ctl.current?.abort(), []);

  const go = async (forceUpdate = false) => {
    const link = url.trim();
    if (!link) return;
    const c = new AbortController();
    ctl.current = c;
    setProblem(null);
    setBusy({ stage: "setup", fraction: 0 });
    try {
      const { fetchLink } = await import("@/lib/link");
      const file = await fetchLink(link, quality, setBusy, c.signal, { forceUpdate });
      setBusy(null);
      onFile(file);
    } catch (e) {
      setBusy(null);
      if (c.signal.aborted || (e instanceof Error && e.name === "AbortError")) return;
      const canUpdate = typeof e === "object" && e !== null && "canUpdate" in e ? Boolean((e as Problem).canUpdate) : false;
      setProblem({ message: e instanceof Error ? e.message : String(e), canUpdate });
    }
  };

  const cancel = () => ctl.current?.abort();

  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-1 flex-col gap-6 px-6 py-10 md:px-12">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className="text-[44px] leading-none font-extrabold tracking-[-0.03em] md:text-[52px]">
          Paste a <span className="text-accent">link</span>
        </h1>
        <Btn variant="ghost" onClick={onBack} disabled={busy !== null}>
          Back
        </Btn>
      </div>
      <p className="max-w-[620px] text-lg font-medium text-muted">
        Works with YouTube and most other video sites. The video is fetched by a small tool running on this computer, not
        by our servers, and then analyzed here like any file you drop in.
      </p>

      <form
        className="card flex flex-col gap-4 p-5"
        onSubmit={(e) => {
          e.preventDefault();
          void go();
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm font-bold">Video link</span>
          <input
            type="url"
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            disabled={busy !== null}
            placeholder="https://www.youtube.com/watch?v=…"
            autoFocus
            spellCheck={false}
            className="min-h-12 rounded-2xl border-2 border-foreground/15 bg-white px-4 text-base font-medium outline-none focus:border-foreground"
          />
        </label>

        <div className="flex flex-col gap-1.5">
          <span className="text-sm font-bold">Quality</span>
          <div className="flex flex-wrap gap-1.5">
            {QUALITIES.map(([q, label, hint]) => (
              <button
                key={q}
                type="button"
                aria-pressed={quality === q}
                disabled={busy !== null}
                onClick={() => setQuality(q)}
                className={`rounded-2xl px-4 py-2 text-[13px] font-semibold ${quality === q ? "bg-foreground text-white" : "bg-line-soft"}`}
              >
                {label} <span className="font-mono text-[11px] opacity-70">{hint}</span>
              </button>
            ))}
          </div>
          <Mono className="text-[11.5px]">Higher quality means a bigger file held in memory. 720p suits most podcasts.</Mono>
        </div>

        {busy ? (
          <div className="flex flex-col gap-2" role="status" aria-live="polite">
            <div className="h-2 overflow-hidden rounded-full bg-line-soft">
              <div
                className="h-full rounded-full bg-foreground transition-[width]"
                style={{ width: busy.stage === "join" ? "100%" : `${Math.round(busy.fraction * 100)}%` }}
              />
            </div>
            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-semibold">{stageText(busy)}</span>
              <Btn type="button" variant="ghost" onClick={cancel} className="min-h-10 px-4 text-sm">
                Cancel
              </Btn>
            </div>
          </div>
        ) : (
          <Btn type="submit" variant="lime" disabled={!url.trim()} className="w-full">
            Get the video
          </Btn>
        )}

        {problem && (
          <div role="alert" className="flex flex-col gap-2 rounded-2xl bg-line-soft p-4 text-sm font-medium">
            <span>{problem.message}</span>
            {problem.canUpdate && (
              <Btn type="button" variant="ghost" onClick={() => void go(true)} className="min-h-10 self-start px-4 text-sm">
                Update the downloader and retry
              </Btn>
            )}
          </div>
        )}
      </form>

      <Mono className="text-[11.5px]">
        Only use videos you own or have permission to clip. Needs internet for the download itself; nothing you fetch is sent
        anywhere else.
      </Mono>
    </main>
  );
}
