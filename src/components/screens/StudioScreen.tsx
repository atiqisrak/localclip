"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Pause, Play, Repeat, SkipBack } from "lucide-react";
import { Btn, Mono, ScoreTile, tints } from "@/components/ui";
import { Timeline } from "@/components/screens/Timeline";
import { activeChunkIndex, activeWordIndex, chunkWords } from "@/lib/engine/captions";
import { editWord, refreshClipWords, trimClip } from "@/lib/engine/clip-edit";
import { dur, mmss } from "@/lib/format";
import { useCrop, useLiveTime, usePlaying } from "@/lib/hooks";
import type { Analysis } from "@/lib/pipeline";
import { drawFrame, type CaptionStyle } from "@/lib/render/draw";
import { clipKey, type ExportSettings } from "@/lib/render/export";
import type { Clip, FaceSample, WordToken } from "@/lib/types";

export type { CaptionStyle };
const STYLES: Array<[CaptionStyle, string]> = [
  ["hormozi", "Hormozi Pop"],
  ["editorial", "Minimal Editorial"],
  ["terminal", "Terminal Mono"],
];

export const clipTitle = (c: Clip) => {
  const t = c.words.slice(0, 7).map((w) => w.text).join(" ");
  return t.charAt(0).toUpperCase() + t.slice(1);
};

function Captions({ clip, t, style }: { clip: Clip; t: number; style: CaptionStyle }) {
  const chunks = useMemo(() => chunkWords(clip.words), [clip]);
  const idx = activeChunkIndex(chunks, t);
  if (idx < 0) return null;
  const chunk = chunks[idx];
  const active = activeWordIndex(chunk, t);
  const base = {
    hormozi: "font-extrabold uppercase text-[19px] text-white [text-shadow:0_2px_0_#111]",
    editorial: "font-semibold text-[17px] text-white [font-family:Georgia,serif] [text-shadow:0_1px_6px_rgba(0,0,0,.6)]",
    terminal: "font-mono text-[14px] text-[#9dff6a] bg-black/70 rounded-md px-2 py-1",
  }[style];
  const hot = {
    hormozi: "bg-lime text-foreground rounded-md px-1.5 [text-shadow:none]",
    editorial: "underline decoration-2 underline-offset-4",
    terminal: "bg-[#9dff6a] text-black rounded-sm px-0.5",
  }[style];
  return (
    <div className="pointer-events-none absolute inset-x-0 top-[68%] flex flex-wrap justify-center gap-x-1.5 gap-y-1 px-3">
      {style === "terminal" && <span className={`${base} !bg-transparent !px-0`}>{">"}</span>}
      {chunk.words.map((w, i) => (
        <span key={i} className={`${base} ${i === active ? hot : ""} ${style === "terminal" ? "!bg-transparent" : ""}`}>
          {w.text}
        </span>
      ))}
    </div>
  );
}

function Preview({
  video,
  clip,
  style,
  crop,
  vw,
  vh,
  res,
}: {
  res: string;
  video: HTMLVideoElement | null;
  clip: Clip;
  style: CaptionStyle;
  crop: Crop | null;
  vw: number;
  vh: number;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const t = useLiveTime(video);
  const ready = useVideoReady(video);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !video || !ready || !crop || !vw || !vh) return;
    const ctx = c.getContext("2d");
    if (!ctx) return;
    drawFrame(ctx, video, vw, vh, c.width, c.height, Math.max(0, t - clip.start), crop);
  }, [t, video, ready, clip, crop, vw, vh]);

  return (
    <div className="relative aspect-[9/16] w-[264px] border-[3px] border-lime">
      <div className="absolute inset-0 overflow-hidden bg-lilac">
        <canvas ref={canvas} width={540} height={960} className="size-full" />
        {[33.3, 66.6].map((p) => (
          <div key={p}>
            <div className="absolute inset-y-0 border-l border-dashed border-black/30" style={{ left: `${p}%` }} />
            <div className="absolute inset-x-0 border-t border-dashed border-black/30" style={{ top: `${p}%` }} />
          </div>
        ))}
        <Captions clip={clip} t={t} style={style} />
      </div>
      <span className="absolute -top-[26px] -left-[3px] rounded-md bg-blue px-2 py-0.5 font-mono text-[11px] text-white">
        9:16 · {res === "1080" ? "1080×1920" : "720×1280"}
      </span>
    </div>
  );
}

function SourceCard({
  video,
  clip,
  vw,
  vh,
  crop,
  tracking,
  samples,
  lockX,
  onLock,
  canLock,
}: {
  video: HTMLVideoElement | null;
  clip: Clip;
  vw: number;
  vh: number;
  crop: Crop | null;
  tracking: string;
  samples: FaceSample[] | null;
  lockX: number | null;
  onLock: (x: number | null) => void;
  canLock: boolean;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const t = useLiveTime(video);
  const ready = useVideoReady(video);
  useEffect(() => {
    const c = canvas.current;
    if (!c || !video || !ready) return;
    c.getContext("2d")?.drawImage(video, 0, 0, c.width, c.height);
  }, [t, video, ready]);
  const cw = crop?.cw ?? 0;
  const cropAt = (rel: number) => {
    const pts = crop?.single ?? [];
    return pts.length ? pts[Math.min(pts.length - 1, Math.max(0, Math.floor(rel * crop!.fps)))].x : (vw - cw) / 2;
  };
  const left = vw ? (cropAt(Math.max(0, t - clip.start)) / vw) * 100 : 0;
  const portrait = vh > vw;
  // faces from the nearest sample, so the user can see what can be clicked
  const faces = useMemo(() => {
    if (!samples?.length || !vw) return [];
    let best = samples[0];
    for (const s of samples) if (Math.abs(s.t - t) < Math.abs(best.t - t)) best = s;
    return best.faces;
  }, [samples, t, vw]);
  return (
    <div className="card flex flex-col gap-2.5 p-4">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[15px] font-bold">Source {portrait ? "9:16" : "16:9"}</span>
        {lockX !== null ? (
          <button onClick={() => onLock(null)} className="rounded-full bg-foreground px-2.5 py-0.5 font-mono text-[11px] text-white">
            locked · clear
          </button>
        ) : (
          <Mono>{tracking}</Mono>
        )}
      </div>
      <div
        className={`relative mx-auto w-full overflow-hidden rounded-2xl bg-lilac-soft ${portrait ? "max-w-[180px]" : ""} ${canLock ? "cursor-crosshair" : ""}`}
        style={{ aspectRatio: `${vw || 16} / ${vh || 9}` }}
        onClick={(e) => {
          if (!canLock) return;
          const r = e.currentTarget.getBoundingClientRect();
          onLock(Math.min(1, Math.max(0, (e.clientX - r.left) / r.width)));
        }}
      >
        <canvas ref={canvas} width={480} height={Math.round((480 * (vh || 9)) / (vw || 16))} className="size-full" />
        {canLock &&
          faces.map((f, i) => (
            <div
              key={i}
              className="pointer-events-none absolute border border-dashed border-white/80"
              style={{ left: `${(f.x / vw) * 100}%`, top: `${(f.y / vh) * 100}%`, width: `${(f.width / vw) * 100}%`, height: `${(f.height / vh) * 100}%` }}
            />
          ))}
        {lockX !== null && (
          <div className="pointer-events-none absolute inset-y-0 w-px bg-foreground/70" style={{ left: `${lockX * 100}%` }} />
        )}
        <div
          className="absolute inset-y-0 box-border border-[3px] border-lime bg-lime/15 transition-[left] duration-150"
          style={{ width: `${vw ? (cw / vw) * 100 : 31.6}%`, left: `${left}%` }}
        />
      </div>
    </div>
  );
}

type Crop = NonNullable<ReturnType<typeof useCrop>["crop"]>;

/** True once the video has a decodable frame (so canvases can draw), re-checked on load/seek events. */
function useVideoReady(video: HTMLVideoElement | null): boolean {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    if (!video) return;
    const check = () => setReady(video.readyState >= 2);
    check();
    const evs = ["loadeddata", "canplay", "seeked", "playing"] as const;
    evs.forEach((e) => video.addEventListener(e, check));
    return () => evs.forEach((e) => video.removeEventListener(e, check));
  }, [video]);
  return ready;
}

function setTime(v: HTMLVideoElement, t: number) {
  v.currentTime = Math.max(0, t);
}

export function StudioScreen({
  file,
  url,
  name,
  analysis,
  settings,
  onSettings,
  onAnalysis,
  onExport,
  onNew,
}: {
  file: File;
  url: string;
  name: string;
  analysis: Analysis;
  settings: ExportSettings;
  onSettings: (s: ExportSettings) => void;
  /** clip trims and word edits replace the analysis */
  onAnalysis: (a: Analysis) => void;
  onExport: () => void;
  onNew: () => void;
}) {
  const { clips, duration, energy, words } = analysis;
  const [sel, setSel] = useState(0);
  const { style, layout, res } = settings;
  const setStyle = (v: CaptionStyle) => onSettings({ ...settings, style: v });
  const setLayout = (v: "auto" | "split") => onSettings({ ...settings, layout: v });
  const setRes = (v: "1080" | "720") => onSettings({ ...settings, res: v });
  const [video, setVideo] = useState<HTMLVideoElement | null>(null);
  const playing = usePlaying(video);
  const t = useLiveTime(video);
  const clip = clips[sel];
  const vw = video?.videoWidth || analysis.width;
  const vh = video?.videoHeight || analysis.height;
  const key = clip ? clipKey(clip) : "";
  const lockX = settings.locks[key] ?? null;
  const setLock = (x: number | null) => {
    const locks = { ...settings.locks };
    if (x === null) delete locks[key];
    else locks[key] = x;
    onSettings({ ...settings, locks });
  };
  const { samples, crop, status, progress, points, cw } = useCrop(file, clip, vw, vh, layout, lockX);
  const [editing, setEditing] = useState<number | null>(null);

  const trim = (start: number, end: number) => {
    const lo = sel > 0 ? clips[sel - 1].end : 0;
    const hi = sel < clips.length - 1 ? clips[sel + 1].start : duration;
    const next = trimClip(clip, words, start, end, { lo, hi }, energy);
    if (next === clip || (next.start === clip.start && next.end === clip.end)) return;
    // a speaker lock is keyed by the clip's range: carry it over to the new range
    if (key in settings.locks) {
      const locks = { ...settings.locks, [clipKey(next)]: settings.locks[key] };
      delete locks[key];
      onSettings({ ...settings, locks });
    }
    onAnalysis({ ...analysis, clips: clips.map((c, i) => (i === sel ? next : c)) });
  };

  const commitWord = (w: WordToken, text: string) => {
    setEditing(null);
    if (text.trim() === w.text) return;
    const nextWords = editWord(words, w, text);
    onAnalysis({ ...analysis, words: nextWords, clips: refreshClipWords(clips, nextWords) });
  };

  const seek = useCallback(
    (time: number) => {
      if (video) setTime(video, time);
    },
    [video],
  );

  // jump to the clip when it (or its start) changes; word edits keep the playhead
  const clipStart = clip?.start;
  useEffect(() => {
    if (video && clipStart !== undefined) setTime(video, clipStart);
  }, [video, clipStart]);

  // keep playback inside the selected clip
  useEffect(() => {
    if (!video || !clip) return;
    let raf = 0;
    const tick = () => {
      if (!video.paused && video.currentTime >= clip.end) video.currentTime = clip.start;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [video, clip]);

  const pan = useMemo(() => {
    if (!points?.length || vw <= cw) return [];
    const step = Math.max(1, Math.floor(points.length / 40));
    return points.filter((_, i) => i % step === 0).map((p) => p.x / (vw - cw) - 0.5);
  }, [points, vw, cw]);

  const toggle = () => (video?.paused ? video.play() : video?.pause());
  const rel = clip ? Math.max(0, t - clip.start) : 0;
  const trackingLabel =
    status === "tracking"
      ? `tracking faces ${Math.round(progress * 100)}%`
      : status === "done"
        ? "face-tracked crop"
        : status === "fallback"
          ? "centered crop (no face model)"
          : "";
  // Split silently falls back to the single crop; say why instead.
  const splitNote =
    layout !== "split" || status === "tracking" || status === "idle" || crop?.split?.length
      ? ""
      : status === "fallback"
        ? "Split needs face tracking, which isn't available, so this clip uses a centered crop."
        : "Split needs two faces on screen. Only one was found in this clip, so it uses the speaker-tracked crop.";
  const scoreRows: Array<[string, number, number]> = clip
    ? [
        ["Hook triggers", clip.breakdown.hook, 45],
        ["Pace", clip.breakdown.pace, 30],
        ["Vocal energy", clip.breakdown.loudness, 25],
        ["Dead-air penalty", clip.breakdown.deadAir, 30],
      ]
    : [];

  if (!clip) return null;
  return (
    <main className="flex flex-1 flex-col gap-3 pb-6">
      <video ref={setVideo} src={url} playsInline preload="auto" className="pointer-events-none absolute size-px opacity-0" />

      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1.5 px-6 pt-3">
        <span className="font-mono text-[12.5px] text-foreground/80">
          {name} · {mmss(duration)} · {analysis.width}×{analysis.height} · {words.length} words
        </span>
        <span className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-sm font-medium text-muted">
          <span className="rounded-full bg-lime px-3 py-0.5 font-mono text-xs font-semibold text-foreground">0 KB Sent to Cloud</span>
          ✈ Turn on airplane mode after the model cache to verify 100% local execution.
          <button onClick={onNew} className="rounded-full border-2 border-foreground px-3 py-0.5 font-bold text-foreground">
            New video
          </button>
        </span>
      </div>

      <div className="flex flex-wrap items-start gap-4 px-6">
        {/* clip list */}
        <div className="flex w-full min-w-0 flex-[1_1_240px] flex-col gap-2.5 sm:max-w-[300px]">
          <div className="flex items-baseline justify-between px-1">
            <span className="text-[19px] font-bold">Detected clips</span>
            <Mono className="text-sm">{clips.length} found</Mono>
          </div>
          {clips.map((c, i) => (
            <button
              key={i}
              onClick={() => setSel(i)}
              className={`flex items-center gap-3.5 rounded-[22px] bg-white p-3 text-left ${i === sel ? "border-2 border-foreground shadow-[0_8px_20px_rgba(30,28,20,.10)]" : "border-2 border-transparent"}`}
            >
              <ScoreTile score={c.score} tint={tints[i % 5]} size={56} />
              <span className="flex min-w-0 flex-col gap-[3px]">
                <span className="line-clamp-2 text-base leading-tight font-semibold">{clipTitle(c)}</span>
                <Mono className="text-xs">
                  {mmss(c.start)} → {mmss(c.end)} · {dur(c.end - c.start)}
                </Mono>
              </span>
            </button>
          ))}
        </div>

        {/* stage */}
        <div className="flex flex-col items-center gap-3 rounded-[28px] bg-[#e8e6de] p-5 pt-9">
          <Preview video={video} clip={clip} style={style} crop={crop} vw={vw} vh={vh} res={res} />
          <div className="flex items-center gap-2 rounded-full bg-white px-3 py-1.5 shadow-[0_8px_20px_rgba(30,28,20,.08)]">
            <Mono className="px-1 text-foreground/80">
              {mmss(rel)} → {mmss(clip.end - clip.start)}
            </Mono>
            <button aria-label="Restart clip" onClick={() => seek(clip.start)} className="flex size-9 items-center justify-center rounded-full">
              <SkipBack size={16} />
            </button>
            <button
              aria-label={playing ? "Pause" : "Play"}
              onClick={toggle}
              className="flex size-10 items-center justify-center rounded-full bg-foreground text-white"
            >
              {playing ? <Pause size={16} /> : <Play size={16} />}
            </button>
            <Repeat size={16} className="mx-2 text-muted" aria-label="Loops inside the clip" />
          </div>
        </div>

        {/* middle column */}
        <div className="flex min-w-0 flex-[1_1_260px] flex-col gap-3.5">
          <SourceCard video={video} clip={clip} vw={vw} vh={vh} crop={crop} tracking={trackingLabel} samples={samples} lockX={lockX} onLock={setLock} canLock={layout === "auto"} />
          {layout === "auto" && (
            <p className="-mt-2 px-1 font-mono text-[11px] text-muted">
              Wrong person tracked? Click them in the source to lock the crop on them.
            </p>
          )}

          <div className="card flex flex-col gap-2.5 p-4">
            <span className="text-[15px] font-bold">Caption style</span>
            <div className="flex flex-wrap gap-2">
              {STYLES.map(([id, label]) => (
                <button
                  key={id}
                  aria-pressed={style === id}
                  onClick={() => setStyle(id)}
                  className={`rounded-full px-4 py-2.5 text-sm font-semibold ${style === id ? "bg-foreground text-white" : "bg-line-soft"}`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="card flex flex-col gap-2.5 p-4">
            <div className="flex justify-between">
              <span className="text-[15px] font-bold">Transcript</span>
              <Mono>click to seek · double-click to edit</Mono>
            </div>
            <div className="flex max-h-44 flex-wrap gap-1 overflow-auto">
              {clip.words.map((w) =>
                editing === w.start ? (
                  <input
                    key={`${w.start}-edit`}
                    autoFocus
                    defaultValue={w.text}
                    aria-label="Edit word (empty removes it)"
                    size={Math.max(3, w.text.length + 1)}
                    className="rounded-full border-2 border-foreground bg-white px-2.5 py-0 text-[15px] font-semibold outline-none"
                    onBlur={(e) => commitWord(w, e.currentTarget.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") e.currentTarget.blur();
                      else if (e.key === "Escape") setEditing(null);
                    }}
                  />
                ) : (
                  <button
                    key={`${w.start}-${w.end}`}
                    onClick={() => seek(w.start)}
                    onDoubleClick={() => setEditing(w.start)}
                    title="Double-click to edit"
                    className={`rounded-full px-2.5 py-0.5 text-[15px] font-semibold ${t >= w.start && t < w.end ? "bg-lime" : "bg-line-soft"}`}
                  >
                    {w.text}
                  </button>
                ),
              )}
            </div>
          </div>
        </div>

        {/* right column */}
        <div className="flex w-full min-w-0 flex-[1_1_240px] flex-col gap-3.5 sm:max-w-[300px]">
          <div className="card flex flex-col gap-3 p-4">
            <div className="flex items-center justify-between">
              <span className="text-xl font-bold">Hook score</span>
              <ScoreTile score={clip.score} tint="var(--lime)" size={44} />
            </div>
            {scoreRows.map(([label, v, max]) => (
              <div key={label} className="flex flex-col gap-1">
                <div className="flex justify-between text-[13px] font-medium">
                  <span>{label}</span>
                  <span className="font-mono">{label.startsWith("Dead") ? (Math.round(v) > 0 ? `−${Math.round(v)}` : "0") : Math.round(v)}</span>
                </div>
                <div className="h-1.5 rounded-full bg-line-soft">
                  <div className="h-full rounded-full bg-foreground" style={{ width: `${Math.min(100, (v / max) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>

          <div className="card flex flex-col gap-3 p-4">
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Layout</span>
              <div className="flex gap-1.5">
                {(["auto", "split"] as const).map((l) => (
                  <button
                    key={l}
                    aria-pressed={layout === l}
                    onClick={() => setLayout(l)}
                    className={`flex-1 rounded-2xl px-2 py-2 text-[13px] font-semibold ${layout === l ? "bg-foreground text-white" : "bg-line-soft"}`}
                  >
                    {l === "auto" ? "Auto speaker track" : "Split 2-up"}
                  </button>
                ))}
              </div>
              {splitNote && (
                <p role="status" className="px-1 font-mono text-[11px] text-muted">
                  {splitNote}
                </p>
              )}
            </div>
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-bold">Resolution</span>
              <div className="flex gap-1.5">
                {([["1080", "1080×1920"], ["720", "720×1280 fast"]] as const).map(([id, label]) => (
                  <button
                    key={id}
                    aria-pressed={res === id}
                    onClick={() => setRes(id)}
                    className={`flex-1 rounded-2xl px-2 py-2 font-mono text-[12px] ${res === id ? "bg-foreground text-white" : "bg-line-soft"}`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
            <Btn variant="lime" onClick={onExport} className="w-full">
              Export clips
            </Btn>
            <Mono className="text-[11px]">.srt · .json · .mp4 · rendered on this device, never uploaded</Mono>
          </div>
        </div>
      </div>

      <div className="px-6">
        <Timeline
          video={video}
          duration={duration}
          energy={energy}
          clips={clips}
          sel={sel}
          pan={pan}
          tracking={status === "tracking"}
          onTrim={trim}
          onSeek={(time, hit) => {
            if (hit >= 0 && hit !== sel) setSel(hit);
            else seek(time);
          }}
        />
      </div>
    </main>
  );
}
