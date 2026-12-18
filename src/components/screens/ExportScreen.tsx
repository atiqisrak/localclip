"use client";

import { useEffect, useRef, useState } from "react";
import { Btn, Mono, Progress, ScoreTile, tints } from "@/components/ui";
import { clipTitle } from "@/components/screens/StudioScreen";
import { toSrt } from "@/lib/engine/srt";
import { download, dur, mmss } from "@/lib/format";
import type { Analysis } from "@/lib/pipeline";
import { renderClip, type ExportSettings } from "@/lib/render/export";
import type { Clip } from "@/lib/types";

const stem = (name: string) => name.replace(/\.[^.]+$/, "");

type Job = { state: "idle" | "rendering" | "done" | "error"; fraction: number; blob?: Blob; error?: string };

export function ExportScreen({
  file,
  analysis,
  settings,
  onBack,
}: {
  file: File;
  analysis: Analysis;
  settings: ExportSettings;
  onBack: () => void;
}) {
  const { clips } = analysis;
  const name = file.name;
  const [jobs, setJobs] = useState<Job[]>(() => clips.map(() => ({ state: "idle", fraction: 0 })));
  const ctl = useRef<AbortController | null>(null);
  const busy = jobs.some((j) => j.state === "rendering");

  useEffect(() => () => ctl.current?.abort(), []);

  const shifted = (c: Clip) => c.words.map((w) => ({ ...w, start: w.start - c.start, end: w.end - c.start }));
  const patch = (i: number, p: Partial<Job>) => setJobs((js) => js.map((j, k) => (k === i ? { ...j, ...p } : j)));
  const fileName = (i: number, ext: string) => `${stem(name)}-clip${i + 1}.${ext}`;

  async function render(i: number, signal: AbortSignal) {
    patch(i, { state: "rendering", fraction: 0, error: undefined });
    try {
      const blob = await renderClip(
        file,
        clips[i],
        analysis.width,
        analysis.height,
        settings,
        (f) => patch(i, { fraction: f }),
        signal,
      );
      patch(i, { state: "done", fraction: 1, blob });
      return blob;
    } catch (e) {
      if (signal.aborted) return null;
      patch(i, { state: "error", error: e instanceof Error ? e.message : String(e) });
      return null;
    }
  }

  async function renderOne(i: number) {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    const blob = await render(i, c.signal);
    if (blob) download(fileName(i, "mp4"), blob, "video/mp4");
  }

  async function renderAll() {
    ctl.current?.abort();
    const c = new AbortController();
    ctl.current = c;
    for (let i = 0; i < clips.length && !c.signal.aborted; i++) {
      const blob = await render(i, c.signal);
      if (blob) download(fileName(i, "mp4"), blob, "video/mp4");
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-[880px] flex-1 flex-col gap-6 px-6 py-12">
      <div className="flex flex-col gap-2">
        <h1 className="text-[44px] leading-[1.05] font-extrabold tracking-[-0.03em]">
          Export your <span className="text-accent">Reels</span>
        </h1>
        <p className="text-[17px] font-medium text-muted">
          MP4s are rendered on this device with WebCodecs ({settings.res === "1080" ? "1080×1920" : "720×1280"}, {settings.style} captions,{" "}
          {settings.layout === "split" ? "split 2-up" : "speaker-tracked"}). Captions and clip data export instantly.
        </p>
      </div>
      <div className="flex flex-col gap-3">
        {clips.map((c, i) => {
          const j = jobs[i];
          return (
            <div key={i} className="card flex flex-col gap-3 px-[18px] py-4">
              <div className="flex flex-wrap items-center gap-3.5">
                <ScoreTile score={c.score} tint={tints[i % 5]} />
                <div className="min-w-0 flex-[1_1_220px]">
                  <div className="truncate text-lg font-semibold">{clipTitle(c)}</div>
                  <Mono className="text-xs">
                    {mmss(c.start)} → {mmss(c.end)} · {dur(c.end - c.start)}
                  </Mono>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    disabled={busy}
                    onClick={() => (j.blob ? download(fileName(i, "mp4"), j.blob, "video/mp4") : renderOne(i))}
                    className="min-h-10 rounded-full bg-foreground px-4 text-sm font-bold text-white disabled:opacity-35"
                  >
                    {j.state === "rendering" ? "Rendering…" : j.blob ? "Download .mp4" : "Render .mp4"}
                  </button>
                  <Btn variant="ghost" className="min-h-10 !border px-4 text-sm" onClick={() => download(fileName(i, "srt"), toSrt(shifted(c)))}>
                    .srt
                  </Btn>
                  <Btn
                    variant="ghost"
                    className="min-h-10 !border px-4 text-sm"
                    onClick={() =>
                      download(
                        fileName(i, "json"),
                        JSON.stringify({ start: c.start, end: c.end, score: c.score, breakdown: c.breakdown, words: c.words }, null, 2),
                        "application/json",
                      )
                    }
                  >
                    .json
                  </Btn>
                </div>
              </div>
              {j.state === "rendering" && (
                <div className="flex items-center gap-3">
                  <Progress value={j.fraction} className="flex-1" />
                  <Mono className="text-xs">{Math.round(j.fraction * 100)}%</Mono>
                </div>
              )}
              {j.state === "error" && <Mono className="text-xs text-red-700">Render failed: {j.error}</Mono>}
            </div>
          );
        })}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Mono>0 bytes left this device</Mono>
        <div className="flex gap-2">
          <Btn variant="lime" onClick={renderAll} disabled={busy}>
            Render all clips
          </Btn>
          <Btn variant="ghost" onClick={onBack}>
            Back to studio
          </Btn>
        </div>
      </div>
    </main>
  );
}
