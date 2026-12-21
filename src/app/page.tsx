"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { TopBar } from "@/components/TopBar";
import { Landing } from "@/components/Landing";
import { SamplesScreen } from "@/components/screens/SamplesScreen";
import { LinkScreen } from "@/components/screens/LinkScreen";
import { ProcessingScreen, type Steps } from "@/components/screens/ProcessingScreen";
import { StudioScreen } from "@/components/screens/StudioScreen";
import { ExportScreen } from "@/components/screens/ExportScreen";
import { defaultSettings, type ExportSettings } from "@/lib/render/export";
import { UnsupportedScreen } from "@/components/screens/UnsupportedScreen";
import { AbortError, analyze, type Analysis } from "@/lib/pipeline";
import { fetchSample, type Sample } from "@/lib/samples";
import { computeLabel, detectSupport, type ComputeLabel, type Support } from "@/lib/support";
import type { WhisperModel } from "@/workers/whisper.worker";

type Screen = "start" | "samples" | "link" | "processing" | "studio" | "export";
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
  // unsupported browsers (phones, Safari, Firefox) still get the landing; the explanation shows when they try to make clips
  const [blocked, setBlocked] = useState(false);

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

  const [backend, setBackend] = useState<ComputeLabel>("WASM");
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSupport(detectSupport());
    let live = true;
    computeLabel().then((b) => live && setBackend(b));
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
    setBlocked(false);
    setScreen("start");
  };

  const unsupported = support !== null && !support.usable;
  const onLanding = screen === "start" && !blocked;

  return (
    <div className="flex min-h-screen flex-col">
      {!demo && !onLanding && <TopBar onHome={home} status={unsupported ? "Checking this browser" : undefined} />}
      {blocked && support ? (
        <UnsupportedScreen support={support} />
      ) : (
        <>
          {screen === "start" && (
            <Landing
              model={model}
              onModel={setModel}
              onFile={(f) => (unsupported ? setBlocked(true) : run(async () => f, f.name))}
              onSamples={() => (unsupported ? setBlocked(true) : setScreen("samples"))}
              onLink={() => (unsupported ? setBlocked(true) : setScreen("link"))}
            />
          )}
          {screen === "link" && (
            <LinkScreen onBack={() => setScreen("start")} onFile={(f) => run(async () => f, f.name)} />
          )}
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

