"use client";

import { Btn, Mono } from "@/components/ui";
import { SAMPLES, useSampleSrc, type Sample } from "@/lib/samples";
import { dur } from "@/lib/format";
import { tints } from "@/components/ui";

function Card({ s, onPick }: { s: Sample; onPick: (s: Sample) => void }) {
  const tint = tints[s.id % 5];
  const src = useSampleSrc();
  return (
    <article className="flex w-[176px] flex-col gap-2">
      <button
        onClick={() => s.hasAudio && onPick(s)}
        disabled={!s.hasAudio}
        title={s.hasAudio ? `Analyze ${s.title}` : "No audio track: nothing to transcribe"}
        className="group relative aspect-[9/16] overflow-hidden rounded-[20px] text-left shadow-[0_14px_30px_rgba(30,28,20,.10)]"
        style={{ background: tint }}
        onMouseEnter={(e) => e.currentTarget.querySelector("video")?.play().catch(() => {})}
        onMouseLeave={(e) => {
          const v = e.currentTarget.querySelector("video");
          v?.pause();
          if (v) v.currentTime = 0;
        }}
      >
        <video
          src={src.url(s)}
          poster={src.poster(s)}
          muted
          loop
          playsInline
          preload="none"
          className="absolute inset-0 size-full object-cover"
        />
        <span className="absolute top-2 left-2 rounded-full bg-foreground px-2 py-0.5 font-mono text-[11.5px] text-white">
          {dur(s.duration)}
        </span>
        {!s.hasAudio && (
          <span className="absolute right-2 bottom-2 rounded-full bg-white px-2 py-0.5 font-mono text-[11px]">no audio</span>
        )}
      </button>
      <div className="flex flex-col gap-0.5">
        <span className="text-[14.5px] leading-tight font-bold">{s.title}</span>
        <Mono className="text-[11.5px]">
          demo{s.id}.mp4 · {s.width}×{s.height} · {s.sizeMb.toFixed(1)} MB
        </Mono>
      </div>
    </article>
  );
}

export function SamplesScreen({ onPick, onBack }: { onPick: (s: Sample) => void; onBack: () => void }) {
  return (
    <main className="mx-auto flex w-full max-w-[1344px] flex-1 flex-col gap-7 px-12 py-10">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-2">
          <h1 className="text-[52px] leading-none font-extrabold tracking-[-0.03em]">
            Sample <span className="text-accent">reels</span>
          </h1>
          <p className="max-w-[620px] text-lg font-medium text-muted">
            {SAMPLES.length} finished vertical clips to try the pipeline with. They load from this site and nothing is
            uploaded. Hover to preview, click to analyze.
          </p>
        </div>
        <Btn variant="ghost" onClick={onBack}>
          Back
        </Btn>
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-7">
        {SAMPLES.map((s) => (
          <Card key={s.id} s={s} onPick={onPick} />
        ))}
      </div>
    </main>
  );
}
