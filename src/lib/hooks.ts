"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { buildCrop } from "@/lib/render/export";
import type { Clip, FaceSample } from "@/lib/types";

/** Playback time of a video, refreshed per animation frame (re-renders only when it moves). */
export function useLiveTime(video: HTMLVideoElement | null): number {
  const [t, setT] = useState(0);
  useEffect(() => {
    if (!video) return;
    let raf = 0;
    const tick = () => {
      const now = video.currentTime;
      setT((prev) => (Math.abs(prev - now) > 0.03 ? now : prev));
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [video]);
  return t;
}

export function usePlaying(video: HTMLVideoElement | null): boolean {
  const [playing, setPlaying] = useState(false);
  useEffect(() => {
    if (!video) return;
    const on = () => setPlaying(true);
    const off = () => setPlaying(false);
    video.addEventListener("play", on);
    video.addEventListener("pause", off);
    return () => {
      video.removeEventListener("play", on);
      video.removeEventListener("pause", off);
    };
  }, [video]);
  return playing;
}

export type CropStatus = "idle" | "tracking" | "done" | "fallback";

/** Face samples for one clip (computed lazily, cached per clip) turned into crop curves. Falls back to a centered crop. */
export function useCrop(file: File | null, clip: Clip | undefined, vw: number, vh: number, layout: "auto" | "split" = "auto", lockX: number | null = null) {
  const cache = useRef(new Map<string, FaceSample[]>());
  const [samples, setSamples] = useState<FaceSample[] | null>(null);
  const [status, setStatus] = useState<CropStatus>("idle");
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    if (!file || !clip || !vw || !vh) return;
    const key = `${clip.start}-${clip.end}`;
    const hit = cache.current.get(key);
    if (hit) {
      setSamples(hit);
      setStatus("done");
      return;
    }
    let cancelled = false;
    setSamples(null);
    setStatus("tracking");
    setProgress(0);
    (async () => {
      try {
        const { sampleFaces } = await import("@/lib/face-sampler");
        const s = await sampleFaces(file, clip.start, clip.end, (f) => !cancelled && setProgress(f));
        if (cancelled) return;
        cache.current.set(key, s);
        setSamples(s);
        setStatus("done");
      } catch (err) {
        console.warn("[faces] sampling failed, using a centered crop", err);
        if (!cancelled) setStatus("fallback");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [file, clip, vw, vh]);

  const crop = useMemo(
    () => (clip && vw && vh ? buildCrop(samples ?? [], clip, vw, vh, layout, lockX) : null),
    [samples, clip, vw, vh, layout, lockX],
  );
  return { samples, crop, status, progress, points: samples ? crop?.single ?? null : null, cw: crop?.cw ?? 0 };
}
