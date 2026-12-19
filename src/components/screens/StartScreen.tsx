"use client";

import { useRef, useState } from "react";
import { Upload } from "lucide-react";
import { AppleLogo, Btn, Mono } from "@/components/ui";
import { MAC_DOWNLOAD_URL, useIsDesktop } from "@/lib/download";
import { SAMPLES, useSampleSrc } from "@/lib/samples";
import type { WhisperModel } from "@/workers/whisper.worker";

const MODELS: Array<{ id: WhisperModel; label: string }> = [
  { id: "tiny.en", label: "whisper-tiny.en" },
  { id: "base.en", label: "whisper-base.en" },
  { id: "tiny", label: "multilingual tiny" },
];

const HERO = [
  { n: 7, cls: "left-[4%] top-12 w-[190px] -rotate-[9deg]" },
  { n: 6, cls: "right-[2%] top-[30px] w-[190px] rotate-[8deg]" },
  { n: 2, cls: "left-[26%] top-0 w-[210px] border-4 border-lime shadow-[0_22px_50px_rgba(30,28,20,.22)]" },
];

export function StartScreen({
  model,
  onModel,
  onFile,
  onSamples,
}: {
  model: WhisperModel;
  onModel: (m: WhisperModel) => void;
  onFile: (f: File) => void;
  onSamples: () => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const src = useSampleSrc();
  const desktop = useIsDesktop();

  return (
    <main className="mx-auto flex w-full max-w-[1280px] flex-1 flex-wrap items-center justify-between gap-x-10 gap-y-10 px-8 py-12">
      <div className="flex min-w-0 flex-[1_1_520px] flex-col gap-7">
        <span className="self-start rounded-full bg-foreground px-3.5 py-1 font-mono text-xs text-white">
          100% local · 0 bytes uploaded
        </span>
        <h1 className="text-[clamp(44px,6vw,76px)] leading-[0.98] font-extrabold tracking-[-0.04em]">
          One long video in. <span className="text-accent">Captioned</span> <span className="text-subtle">Reels</span> out.
        </h1>
        <p className="max-w-[560px] text-lg text-muted">
          Transcription, face tracking and MP4 export all run on your own GPU, inside this tab. Nothing is uploaded.
        </p>
        {!desktop && (
          <a
            href={MAC_DOWNLOAD_URL}
            target="_blank"
            rel="noopener"
            className="-mt-2 flex items-center gap-2 self-start rounded-full bg-sky px-4 py-2 text-sm font-semibold hover:bg-sky/70"
          >
            <AppleLogo size={16} className="-mt-0.5" /> New: Mac app for Apple Silicon
            <span className="font-mono text-xs text-foreground/60">Download →</span>
          </a>
        )}

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setOver(true);
          }}
          onDragLeave={() => setOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setOver(false);
            const f = e.dataTransfer.files[0];
            if (f) onFile(f);
          }}
          className={`flex max-w-[620px] flex-col gap-5 rounded-[28px] border-2 border-dashed p-6 transition-colors ${over ? "border-foreground bg-lime-soft/40" : "border-foreground/30 bg-white/40"}`}
        >
          <div className="flex items-center gap-3.5">
            <span className="flex size-[52px] items-center justify-center rounded-2xl bg-lime">
              <Upload size={26} strokeWidth={2} aria-hidden />
            </span>
            <div>
              <div className="text-[21px] font-bold">Drop a podcast or talk</div>
              <Mono>.mp4 · .mov · .webm · 16:9 works best</Mono>
            </div>
          </div>
          <div className="flex flex-wrap gap-2.5">
            <Btn onClick={() => input.current?.click()}>Choose file</Btn>
            <Btn variant="lilac" onClick={onSamples}>
              Browse {SAMPLES.length} sample reels
            </Btn>
          </div>
          <input
            ref={input}
            type="file"
            accept="video/*,audio/*"
            className="hidden"
            onChange={(e) => e.target.files?.[0] && onFile(e.target.files[0])}
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="mr-1 text-sm font-semibold text-muted">Model</span>
          {MODELS.map((m) => (
            <button
              key={m.id}
              onClick={() => onModel(m.id)}
              aria-pressed={model === m.id}
              className={`rounded-full px-3.5 py-[7px] font-mono text-[12.5px] ${model === m.id ? "bg-foreground text-white" : "bg-white text-foreground"}`}
            >
              {m.label}
            </button>
          ))}
        </div>
      </div>

      <div className="relative hidden h-[460px] max-w-[520px] min-w-0 flex-[1_1_360px] md:block">
        {HERO.map(({ n, cls }) => {
          const s = SAMPLES[n - 1];
          return (
            <div
              key={n}
              className={`absolute aspect-[9/16] overflow-hidden rounded-[22px] shadow-[0_18px_40px_rgba(30,28,20,.16)] ${cls}`}
            >
              <video
                src={src.url(s)}
                poster={src.poster(s)}
                autoPlay
                muted
                loop
                playsInline
                preload="metadata"
                className="absolute inset-0 size-full object-cover"
              />
            </div>
          );
        })}
        <span className="absolute top-2.5 left-[2%] rounded-[999px_999px_999px_4px] bg-blue px-3.5 py-[5px] text-sm font-bold text-white">
          Hook 94
        </span>
        <span className="absolute right-0 bottom-10 rounded-[999px_999px_4px_999px] bg-foreground px-3.5 py-[5px] text-sm font-bold text-white">
          9:16 · 37s
        </span>
      </div>
      <div className="flex w-full justify-center gap-3 md:hidden" aria-hidden>
        {[7, 2, 6].map((n, i) => {
          const s = SAMPLES[n - 1];
          return (
            <div
              key={n}
              className={`aspect-[9/16] w-[30%] max-w-[130px] overflow-hidden rounded-2xl shadow-[0_14px_30px_rgba(30,28,20,.16)] ${i === 1 ? "-mt-4 border-[3px] border-lime" : "mt-4"}`}
            >
              <video src={src.url(s)} poster={src.poster(s)} autoPlay muted loop playsInline preload="metadata" className="size-full object-cover" />
            </div>
          );
        })}
      </div>
    </main>
  );
}
