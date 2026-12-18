import { AlertCircle } from "lucide-react";
import type { FeatureState, Support } from "@/lib/support";

const dot: Record<FeatureState, string> = { ok: "bg-lime", fallback: "bg-peach", missing: "bg-coral" };
const text: Record<FeatureState, string> = {
  ok: "available",
  fallback: "missing · CPU/WASM fallback",
  missing: "missing · required",
};

export function UnsupportedScreen({ support }: { support: Support }) {
  const rows: Array<[string, FeatureState]> = [
    ["WebGPU", support.webgpu],
    ["WebCodecs VideoEncoder", support.webcodecs],
    ["OffscreenCanvas + Web Workers", support.workers],
  ];
  return (
    <main className="flex flex-1 items-center justify-center px-6 py-12">
      <div className="card flex w-full max-w-[640px] flex-col gap-5 p-10">
        <span className="flex size-14 items-center justify-center rounded-[18px] bg-peach">
          <AlertCircle size={28} aria-hidden />
        </span>
        <h1 className="text-[38px] leading-[1.05] font-extrabold tracking-[-0.03em]">
          This browser can&apos;t <span className="text-accent">encode video</span> locally
        </h1>
        <p className="text-lg font-medium text-muted">
          localclip needs a few modern browser features to do everything on your device. Nothing was uploaded.
        </p>
        <div className="overflow-hidden rounded-[18px] border border-line-soft">
          {rows.map(([name, state]) => (
            <div key={name} className="flex items-center gap-3 border-b border-line-soft px-[18px] py-3.5 last:border-b-0">
              <span className={`size-3 rounded-full ${dot[state]}`} />
              <span className="flex-1 font-semibold">{name}</span>
              <span className="font-mono text-[13px] text-foreground/80">{text[state]}</span>
            </div>
          ))}
        </div>
        <p className="text-[17px] font-medium text-foreground/80">Open localclip in a recent desktop version of Chrome or Edge.</p>
        <a
          href="https://atiqisrak.space/tools"
          className="inline-flex min-h-12 items-center self-start rounded-full bg-foreground px-6 text-base font-bold text-white"
        >
          Back to More Tools
        </a>
      </div>
    </main>
  );
}
