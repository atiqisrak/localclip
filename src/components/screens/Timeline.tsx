"use client";

import { useMemo } from "react";
import { mmss } from "@/lib/format";
import { useLiveTime } from "@/lib/hooks";
import type { EnergyEnvelope } from "@/lib/engine/energy";
import type { Clip } from "@/lib/types";

const BARS = 180;

export function Timeline({
  video,
  duration,
  energy,
  clips,
  sel,
  onSeek,
  pan,
  tracking,
}: {
  video: HTMLVideoElement | null;
  duration: number;
  energy: EnergyEnvelope;
  clips: Clip[];
  sel: number;
  onSeek: (t: number, clipIndex: number) => void;
  /** crop x per 0..1 of the selected clip, 0..1 normalised */
  pan: number[];
  tracking: boolean;
}) {
  const t = useLiveTime(video);
  const bars = useMemo(() => {
    const v = energy.values;
    const out: number[] = [];
    for (let i = 0; i < BARS; i++) {
      const a = Math.min(v.length - 1, Math.floor((i / BARS) * v.length));
      const b = Math.max(a + 1, Math.floor(((i + 1) / BARS) * v.length));
      let m = 0;
      for (let j = a; j < Math.min(v.length, b); j++) m = Math.max(m, v[j]);
      out.push(m);
    }
    const peak = Math.max(...out, 1e-6);
    return out.map((x) => Math.max(0.06, Math.sqrt(x / peak)));
  }, [energy]);

  const clip = clips[sel];
  const pct = (s: number) => `${(s / Math.max(duration, 0.001)) * 100}%`;

  return (
    <div className="card flex flex-col gap-3 p-5">
      <div className="flex items-center justify-between">
        <span className="text-[15px] font-bold">Timeline</span>
        <span className="font-mono text-xs text-muted">
          {mmss(0)} · · · {mmss(duration / 2)} · · · {mmss(duration)}
        </span>
      </div>
      <div
        className="relative h-[112px] cursor-pointer select-none"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          const time = ((e.clientX - r.left) / r.width) * duration;
          const hit = clips.findIndex((c) => time >= c.start && time <= c.end);
          onSeek(time, hit);
        }}
      >
        <div className="relative h-8">
          {clips.map((c, i) => (
            <div
              key={i}
              className={`absolute top-0 h-8 rounded-full ${i === sel ? "bg-lime" : "bg-[#cfcbbe]"} flex items-center justify-center font-mono text-[11px] font-semibold`}
              style={{ left: pct(c.start), width: `max(${pct(c.end - c.start)}, 14px)` }}
            >
              {i === sel ? c.score : ""}
            </div>
          ))}
        </div>
        <div className="absolute inset-x-0 top-9 bottom-0 flex items-center gap-[2px]">
          {bars.map((b, i) => {
            const mid = ((i + 0.5) / BARS) * duration;
            const inSel = clip && mid >= clip.start && mid <= clip.end;
            return (
              <div
                key={i}
                className={`flex-1 rounded-full ${inSel ? "bg-foreground" : "bg-foreground/35"}`}
                style={{ height: `${b * 100}%` }}
              />
            );
          })}
        </div>
        {clip && (
          <div
            className="pointer-events-none absolute top-9 bottom-0 rounded-md border-2 border-lime bg-lime/20"
            style={{ left: pct(clip.start), width: pct(clip.end - clip.start) }}
          />
        )}
        <div className="pointer-events-none absolute top-0 bottom-0 w-0.5 bg-foreground" style={{ left: pct(Math.min(t, duration)) }}>
          <span className="absolute -top-0.5 -left-3 rounded-md bg-foreground px-1.5 font-mono text-[10px] text-white">
            {mmss(t)}
          </span>
        </div>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[13.5px] font-semibold text-muted">
          Camera pan · selected clip · deadzone 6% · EMA 0.12
        </span>
        <div className="relative h-7 rounded-full bg-line-soft">
          {clip && !pan.length && (
            <span className="absolute inset-0 flex items-center px-3 font-mono text-[11px] text-muted">
              {tracking ? "tracking faces…" : "source already fits 9:16 · crop stays centered"}
            </span>
          )}
          {clip &&
            pan.map((p, i) => (
              <span
                key={i}
                className="absolute size-1.5 rounded-full bg-foreground/70"
                style={{
                  left: `calc(${((clip.start + (i / Math.max(1, pan.length - 1)) * (clip.end - clip.start)) / duration) * 100}% )`,
                  top: `${6 + p * 14}px`,
                }}
              />
            ))}
        </div>
      </div>
    </div>
  );
}
