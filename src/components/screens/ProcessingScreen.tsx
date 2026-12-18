import { Check } from "lucide-react";
import { Btn, Mono, Progress } from "@/components/ui";
import type { StepId, StepStatus } from "@/lib/pipeline";

export interface StepState {
  status: StepStatus;
  fraction: number;
}
export type Steps = Record<StepId, StepState>;

const ORDER: Array<[StepId, string, string?]> = [
  ["decode", "Decode audio to 16 kHz mono"],
  ["model", "Download Whisper model", "First run only. Cached in your browser, then works offline."],
  ["transcribe", "Transcribe with word timestamps"],
  ["score", "Score viral hook windows"],
];

export function ProcessingScreen({
  fileName,
  meta,
  steps,
  log,
  backend,
  error,
  onCancel,
}: {
  fileName: string;
  meta: string;
  steps: Steps;
  log: string[];
  backend: string;
  error: string | null;
  onCancel: () => void;
}) {
  const running = ORDER.find(([id]) => steps[id].status === "active")?.[0];
  return (
    <main className="mx-auto flex w-full max-w-[1100px] flex-1 flex-wrap content-center gap-8 px-10 py-12">
      <div className="flex min-w-0 flex-[1_1_480px] flex-col gap-6">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-[44px] leading-[1.05] font-extrabold tracking-[-0.03em]">
            {error ? "Something went wrong" : <>Finding your <span className="text-accent">best moments</span></>}
          </h1>
          <Mono>
            {fileName} · {meta}
          </Mono>
        </div>

        <div className="card flex flex-col px-6 py-2">
          {ORDER.map(([id, label, note]) => {
            const s = steps[id];
            return (
              <div key={id} className="flex flex-col gap-2 border-b border-line-soft py-3.5 last:border-b-0">
                <div className="flex items-center gap-3">
                  <span
                    className={`flex size-6 flex-none items-center justify-center rounded-full ${
                      s.status === "done"
                        ? "bg-lime"
                        : s.status === "error"
                          ? "bg-coral"
                          : s.status === "active"
                            ? "border-2 border-foreground"
                            : "border-2 border-line"
                    }`}
                  >
                    {s.status === "done" && <Check size={14} strokeWidth={3} aria-hidden />}
                  </span>
                  <span className={`flex-1 text-[17px] font-semibold ${s.status === "waiting" ? "text-muted" : ""}`}>{label}</span>
                  <Mono className="text-xs">
                    {s.status === "done" ? "done" : s.status === "active" ? `${Math.round(s.fraction * 100)}%` : s.status === "error" ? "failed" : "waiting"}
                  </Mono>
                </div>
                {s.status === "active" && (
                  <>
                    <Progress value={s.fraction} />
                    {note && <Mono className="text-[11.5px]">{note}</Mono>}
                  </>
                )}
              </div>
            );
          })}
        </div>

        {error && (
          <div className="rounded-2xl bg-peach/60 p-4 font-medium">
            {error}
          </div>
        )}
        <Btn variant="ghost" onClick={onCancel} className="self-start">
          {error ? "Back" : "Cancel"}
        </Btn>
      </div>

      <div className="flex min-w-0 flex-[1_1_300px] flex-col gap-3">
        <div className="grid grid-cols-2 gap-3">
          {[
            ["Compute", backend, "var(--mint)"],
            ["Uploads", "0 B", "var(--lilac-soft)"],
            ["Worker", error ? "stopped" : running ? "running" : "idle", "var(--sky)"],
            ["Model", "Whisper", "var(--peach)"],
          ].map(([k, v, bg]) => (
            <div key={k} className="rounded-[20px] p-3.5" style={{ background: bg }}>
              <div className="text-[13px] font-medium text-foreground/70">{k}</div>
              <div className="font-mono text-lg font-semibold">{v}</div>
            </div>
          ))}
        </div>
        <div className="card flex flex-col gap-1.5 p-4">
          <div className="text-[15px] font-bold">Worker log</div>
          <div className="flex flex-col font-mono text-[11.5px] leading-relaxed text-muted">
            {log.slice(-6).map((l, i) => (
              <span key={i} className="truncate">{l}</span>
            ))}
            {!log.length && <span>waiting for worker…</span>}
          </div>
        </div>
      </div>
    </main>
  );
}
