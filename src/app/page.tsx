"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { StartScreen } from "@/components/screens/StartScreen";
import { Landing } from "@/components/Landing";
import { SamplesScreen } from "@/components/screens/SamplesScreen";
import { ProcessingScreen, type Steps } from "@/components/screens/ProcessingScreen";
import { StudioScreen } from "@/components/screens/StudioScreen";
import { ExportScreen } from "@/components/screens/ExportScreen";
import { defaultSettings, type ExportSettings } from "@/lib/render/export";
import { UnsupportedScreen } from "@/components/screens/UnsupportedScreen";
import { AbortError, analyze, type Analysis } from "@/lib/pipeline";
import { fetchSample, type Sample } from "@/lib/samples";
import { detectSupport, hasWebGPU, type Support } from "@/lib/support";
import type { WhisperModel } from "@/workers/whisper.worker";

type Screen = "start" | "samples" | "processing" | "studio" | "export";
interface Project {
  file: File;
  url: string;
  analysis: Analysis;
}

const idle = (): Steps => ({
  decode: { status: "waiting", fraction: 0 },
  model: { status: "waiting", fraction: 0 },
  transcribe: { status: "waiting", fraction: 0 },
  score: { status: "waiting", fraction: 0 },
});

export default function Home() {
  const [support, setSupport] = useState<Support | null>(null);
  const [screen, setScreen] = useState<Screen>("start");
  const [model, setModel] = useState<WhisperModel>("tiny.en");
  const [steps, setSteps] = useState<Steps>(idle);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState<{ name: string; size: number } | null>(null);
  const [project, setProject] = useState<Project | null>(null);
  const [settings, setSettings] = useState<ExportSettings>(defaultSettings);
  const abort = useRef<AbortController | null>(null);
  const [demo, setDemo] = useState(false);

  // Shift+D: demo-recording mode (hides the top bar so screen recordings are clean)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.isContentEditable)) return;
      if (e.shiftKey && !e.ctrlKey && !e.metaKey && e.key.toLowerCase() === "d") setDemo((d) => !d);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const [backend, setBackend] = useState<"WebGPU" | "WASM">("WASM");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupport(detectSupport());
    let live = true;
    hasWebGPU().then((ok) => live && setBackend(ok ? "WebGPU" : "WASM"));
    return () => {
      live = false;
    };
  }, []);

  // revoke only when the URL itself changes (clip edits replace `project` but keep the URL)
  const projectUrl = project?.url;
  useEffect(() => {
    if (!projectUrl) return;
    return () => URL.revokeObjectURL(projectUrl);
  }, [projectUrl]);

  const run = useCallback(
    async (getFile: () => Promise<File>, label: string) => {
      abort.current?.abort();
      const ctl = new AbortController();
      abort.current = ctl;
      setSteps(idle());
      setLog([]);
      setError(null);
      setPending({ name: label, size: 0 });
      setScreen("processing");
      try {
        const file = await getFile();
        setPending({ name: file.name, size: file.size });
        const analysis = await analyze(
          file,
          model,
          {
            step: (id, status, fraction) =>
              setSteps((s) => ({ ...s, [id]: { status, fraction: fraction ?? s[id].fraction } })),
            log: (l) => setLog((prev) => [...prev.slice(-30), l]),
          },
          ctl.signal,
        );
        setProject({ file, url: URL.createObjectURL(file), analysis });
        setScreen("studio");
      } catch (e) {
        if (e instanceof AbortError || ctl.signal.aborted) return;
        setError(e instanceof Error ? e.message : String(e));
        setSteps((s) => {
          const active = (Object.keys(s) as Array<keyof Steps>).find((k) => s[k].status === "active");
          return active ? { ...s, [active]: { ...s[active], status: "error" } } : s;
        });
      }
    },
    [model],
  );

  const home = () => {
    abort.current?.abort();
    setScreen("start");
  };

  return (
    <div className="flex min-h-screen flex-col">
      {!demo && <TopBar onHome={home} status={support && !support.usable ? "Checking this browser" : undefined} />}
      {support && !support.usable ? (
        <UnsupportedScreen support={support} />
      ) : (
        <>
          {screen === "start" && (
            <StartScreen
              model={model}
              onModel={setModel}
              onFile={(f) => run(async () => f, f.name)}
              onSamples={() => setScreen("samples")}
            />
          )}
          {screen === "start" && <Landing />}
          {screen === "samples" && (
            <SamplesScreen
              onBack={() => setScreen("start")}
              onPick={(s: Sample) => run(() => fetchSample(s), `demo${s.id}.mp4`)}
            />
          )}
          {screen === "processing" && (
            <ProcessingScreen
              fileName={pending?.name ?? ""}
              meta={pending?.size ? `${(pending.size / 1e6).toFixed(1)} MB · Whisper ${model}` : `Whisper ${model}`}
              steps={steps}
              log={log}
              backend={backend}
              error={error}
              onCancel={home}
            />
          )}
          {screen === "studio" && project && (
            <StudioScreen
              file={project.file}
              url={project.url}
              name={project.file.name}
              analysis={project.analysis}
              settings={settings}
              onSettings={setSettings}
              onAnalysis={(analysis) => setProject((p) => (p ? { ...p, analysis } : p))}
              onExport={() => setScreen("export")}
              onNew={home}
            />
          )}
          {screen === "export" && project && (
            <ExportScreen file={project.file} analysis={project.analysis} settings={settings} onBack={() => setScreen("studio")} />
          )}
        </>
      )}
    </div>
  );
}

