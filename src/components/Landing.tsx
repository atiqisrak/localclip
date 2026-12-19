"use client";

import { useEffect, useRef, type ReactNode } from "react";
import { ArrowUp, Captions, Crop, Cpu, FileDown, Flame, Laptop, ShieldCheck, WifiOff } from "lucide-react";
import { AppleLogo, Btn, LinkBtn, Mono } from "@/components/ui";
import { MAC_DOWNLOAD_URL, useIsDesktop } from "@/lib/download";
import { SAMPLES, useSampleSrc } from "@/lib/samples";

// sample ids for the carousel (skips the near-blank title card)
const GALLERY = [2, 7, 12, 14, 19, 17, 1, 8, 13, 6];

const MARQUEE = [
  "Free & MIT licensed",
  "No account",
  "No watermark",
  "Whisper in your browser",
  "Face-tracked 9:16 crop",
  "1080×1920 MP4",
  "0 bytes uploaded",
  "Now on macOS",
];

const STEPS = [
  {
    n: "1",
    title: "Drop in a long video",
    body: "Podcast, talk or interview. It's decoded as a stream in this tab, so long episodes don't need to fit in memory.",
    bg: "bg-lime",
    sample: 2,
  },
  {
    n: "2",
    title: "We find the hooks",
    body: "Whisper transcribes with word timestamps. A scorer picks the 3–5 best 20–55 s moments, cut at sentence boundaries.",
    bg: "bg-lilac",
    sample: 7,
  },
  {
    n: "3",
    title: "Tweak, then export",
    body: "Choose a caption style, check the face-tracked crop, and render a 1080×1920 MP4 with .srt and .json beside it.",
    bg: "bg-peach",
    sample: 19,
  },
];

const FAQ = [
  {
    q: "Is anything uploaded?",
    a: "No. Your video never leaves the tab. The only network traffic is the one-time download of the model and WASM files, which your browser caches.",
  },
  {
    q: "Which browsers work?",
    a: "Chrome, Edge and other recent Chromium browsers (113+), because export needs WebCodecs video and audio encoding. Other browsers get an explanation instead of a broken page.",
  },
  {
    q: "Which Whisper model should I pick?",
    a: "tiny.en is the fast default for English. base.en is more accurate but slower and a bigger download. “multilingual tiny” handles other languages with lower accuracy.",
  },
  {
    q: "Is there a desktop app?",
    a: "Yes, a free Mac app for Apple Silicon (macOS 14+). It runs Whisper natively on the Metal GPU, so transcription is several times faster than in the browser. It's still in beta and not notarized yet: on first launch, open System Settings → Privacy & Security and click Open Anyway.",
  },
  { q: "What does it cost?", a: "Nothing. It's free and open source under the MIT license." },
  {
    q: "How can I verify it's local?",
    a: "Load a video once so the models are cached, open DevTools, go to the Network tab, switch offline and run it again. No requests go out.",
  },
];

const BREAKDOWN = [
  { k: "Opener", v: 92, note: "question + “you”" },
  { k: "Pace", v: 78, note: "words per second" },
  { k: "Energy", v: 85, note: "loudness envelope" },
  { k: "Dead air", v: 12, note: "penalty", bad: true },
];

function Section({
  id,
  eyebrow,
  title,
  children,
  className = "",
}: {
  id?: string;
  eyebrow: string;
  title: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section id={id} className={`mx-auto w-full max-w-[1280px] px-5 py-14 sm:px-8 md:py-20 ${className}`}>
      <Mono className="uppercase tracking-widest">{eyebrow}</Mono>
      <h2 className="mt-3 mb-8 max-w-[780px] text-[clamp(30px,5vw,54px)] leading-[1.02] font-extrabold tracking-[-0.035em] md:mb-12">
        {title}
      </h2>
      {children}
    </section>
  );
}

/** Muted looping video that plays only while on screen (works on touch, saves CPU). */
function InView({ id, className = "" }: { id: number; className?: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  const s = SAMPLES[id - 1];
  const src = useSampleSrc();
  useEffect(() => {
    const v = ref.current;
    if (!v) return;
    const io = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) void v.play().catch(() => {});
        else v.pause();
      },
      { threshold: 0.4 },
    );
    io.observe(v);
    return () => io.disconnect();
  }, []);
  return (
    <video
      ref={ref}
      src={src.url(s)}
      poster={src.poster(s)}
      muted
      loop
      playsInline
      preload="none"
      className={`absolute inset-0 size-full object-cover ${className}`}
    />
  );
}

function ReelCard({ id, i }: { id: number; i: number }) {
  const s = SAMPLES[id - 1];
  return (
    <figure
      className={`w-[62vw] max-w-[250px] flex-none snap-center sm:w-[230px] lg:w-[250px] ${i % 2 ? "lg:mt-10" : ""}`}
    >
      <div className="relative aspect-[9/16] overflow-hidden rounded-[26px] bg-line shadow-[0_22px_50px_rgba(30,28,20,.18)]">
        <InView id={id} />
        <span className="absolute top-3 left-3 rounded-full bg-black/55 px-2.5 py-0.5 font-mono text-xs font-semibold text-white backdrop-blur">
          {Math.round(s.duration)}s
        </span>
      </div>
      <figcaption className="mt-3 text-sm font-semibold">{s.title}</figcaption>
    </figure>
  );
}

function Tile({
  className = "",
  icon,
  title,
  body,
  children,
}: {
  className?: string;
  icon: ReactNode;
  title: string;
  body: string;
  children?: ReactNode;
}) {
  return (
    <div className={`flex flex-col gap-3 overflow-hidden rounded-[28px] p-6 md:p-7 ${className}`}>
      <span className="flex size-11 items-center justify-center rounded-2xl bg-white/70">{icon}</span>
      <h3 className="text-xl font-extrabold tracking-[-0.01em]">{title}</h3>
      <p className="max-w-[460px] text-[15px] text-foreground/70">{body}</p>
      {children}
    </div>
  );
}

const MAC_POINTS = [
  "Whisper on the Metal GPU via whisper.cpp",
  "Apple Silicon · macOS 14 Sonoma or later",
  "~13 MB download, models fetched once",
  "Same app, same privacy: nothing uploaded",
];

function MacSection() {
  return (
    <section id="mac" className="mx-auto w-full max-w-[1280px] px-5 py-14 sm:px-8 md:py-20">
      <div className="grid gap-8 overflow-hidden rounded-[32px] bg-sky p-7 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:items-center md:p-12">
        <div className="flex flex-col gap-5">
          <span className="flex size-14 items-center justify-center rounded-2xl bg-foreground text-white">
            <AppleLogo size={30} className="-mt-1" />
          </span>
          <span className="self-start rounded-full bg-foreground px-3.5 py-1 font-mono text-xs text-white">New · Mac app (beta)</span>
          <h2 className="max-w-[640px] text-[clamp(30px,5vw,54px)] leading-[1.02] font-extrabold tracking-[-0.035em]">
            localclip is on <span className="text-accent">macOS</span> too.
          </h2>
          <p className="max-w-[520px] text-lg text-foreground/70">
            The desktop app uses your Mac&apos;s CPU, GPU and memory directly, so long episodes transcribe faster than in a browser tab. Free and
            open source, like the web version.
          </p>
          <div className="flex flex-wrap items-center gap-3">
            <LinkBtn href={MAC_DOWNLOAD_URL} target="_blank" rel="noopener">
              <AppleLogo size={18} className="-mt-0.5" /> Download for Mac
            </LinkBtn>
            <Mono>Apple Silicon · free · MIT</Mono>
          </div>
        </div>
        <ul className="flex flex-col gap-3 font-mono text-sm">
          {MAC_POINTS.map((t) => (
            <li key={t} className="flex items-center gap-3 rounded-2xl bg-white/70 px-4 py-3">
              <Laptop size={16} className="flex-none" aria-hidden />
              {t}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

export function Landing() {
  const top = () => window.scrollTo({ top: 0, behavior: "smooth" });
  const desktop = useIsDesktop();
  const items = [...MARQUEE, ...MARQUEE];

  return (
    <div className="w-full overflow-x-clip">
      {/* marquee */}
      <div className="overflow-hidden border-y border-foreground bg-foreground py-3 text-white" aria-label="Highlights">
        <div className="marquee-track flex w-max gap-10 whitespace-nowrap font-mono text-[13px]">
          {items.map((t, i) => (
            <span key={i} className="flex items-center gap-10" aria-hidden={i >= MARQUEE.length}>
              {t}
              <span className="size-1.5 rounded-full bg-lime" />
            </span>
          ))}
        </div>
      </div>

      {/* steps */}
      <Section id="how" eyebrow="How it works" title={<>Episode in. <span className="text-accent">Reels</span> out. Three steps.</>}>
        <ol className="grid gap-4 lg:grid-cols-3 lg:gap-5">
          {STEPS.map((s) => (
            <li key={s.n} className={`relative flex gap-4 overflow-hidden rounded-[28px] p-6 lg:min-h-[400px] lg:flex-col lg:justify-between lg:p-7 ${s.bg}`}>
              <span className="font-extrabold leading-none tracking-[-0.06em] text-[56px] lg:text-[120px]">{s.n}</span>
              <div className="min-w-0 lg:max-w-[85%]">
                <h3 className="text-xl font-extrabold tracking-[-0.01em] lg:text-2xl">{s.title}</h3>
                <p className="mt-2 text-[15px] text-foreground/75">{s.body}</p>
              </div>
              <div className="absolute top-6 right-6 hidden aspect-[9/16] w-[96px] overflow-hidden rounded-2xl border-2 border-foreground/90 shadow-lg lg:block">
                <InView id={s.sample} />
              </div>
            </li>
          ))}
        </ol>
      </Section>

      {/* reels carousel */}
      <section id="reels" className="py-6 md:py-10">
        <div className="mx-auto max-w-[1280px] px-5 sm:px-8">
          <Mono className="uppercase tracking-widest">Sample reels</Mono>
          <h2 className="mt-3 mb-8 max-w-[780px] text-[clamp(30px,5vw,54px)] leading-[1.02] font-extrabold tracking-[-0.035em]">
            What comes out the other end.
          </h2>
        </div>
        <div className="no-scrollbar flex snap-x snap-mandatory gap-4 overflow-x-auto px-5 pb-6 sm:gap-5 sm:px-8 lg:pb-14 xl:px-[max(2rem,calc((100vw-1280px)/2+2rem))]">
          {GALLERY.map((id, i) => (
            <ReelCard key={id} id={id} i={i} />
          ))}
        </div>
        <p className="mx-auto max-w-[1280px] px-5 text-sm text-muted sm:px-8">
          Swipe or scroll. Pick any of the {SAMPLES.length} samples at the top to run the full pipeline on it.
        </p>
      </section>

      {/* hook scoring */}
      <Section id="scoring" eyebrow="Hook scoring" title="Not a black box. Every clip shows its work.">
        <div className="grid items-center gap-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-14">
          <div className="relative mx-auto aspect-[9/16] w-[min(260px,70vw)] overflow-hidden rounded-[32px] border-[6px] border-foreground shadow-[0_30px_60px_rgba(30,28,20,.25)]">
            <InView id={1} />
            <span className="absolute top-3 left-3 rounded-full bg-blue px-3 py-1 text-sm font-bold text-white">Hook 94</span>
          </div>
          <div className="flex flex-col gap-6">
            <p className="max-w-[520px] text-lg text-muted">
              Candidate clips are scored on how they open, how fast the speaker talks, how loud the moment is, and how much dead air it contains.
              You see the number and the reasons behind it, so you can overrule it.
            </p>
            <div className="card flex flex-col gap-4 p-5 md:p-6">
              {BREAKDOWN.map((b) => (
                <div key={b.k} className="flex flex-col gap-1.5">
                  <div className="flex items-baseline justify-between gap-3 text-sm">
                    <span className="font-bold">{b.k}</span>
                    <Mono>{b.note}</Mono>
                  </div>
                  <div className="h-3 overflow-hidden rounded-full bg-line-soft">
                    <div className={`h-full rounded-full ${b.bad ? "bg-coral" : "bg-lime"}`} style={{ width: `${b.v}%` }} />
                  </div>
                </div>
              ))}
              <Mono className="pt-1">Illustrative breakdown, not a real score</Mono>
            </div>
          </div>
        </div>
      </Section>

      {/* bento features */}
      <Section id="features" eyebrow="Features" title="Everything a clip service does, minus the upload.">
        <div className="grid gap-4 md:grid-cols-6 md:gap-5">
          <Tile className="bg-lilac-soft md:col-span-4" icon={<Captions size={22} aria-hidden />} title="Burned-in captions" body="Word-timed captions in three presets, rendered straight into the video.">
            <div className="mt-2 flex flex-wrap gap-2 font-mono text-sm">
              <span className="rounded-full bg-foreground px-4 py-2 text-lime">HORMOZI POP</span>
              <span className="rounded-full bg-white px-4 py-2 font-serif italic">Minimal Editorial</span>
              <span className="rounded-full bg-black px-4 py-2 text-[#7dffa8]">&gt; terminal_mono</span>
            </div>
          </Tile>
          <Tile className="bg-lime md:col-span-2" icon={<Flame size={22} aria-hidden />} title="Readable scoring" body="Openers, pace, loudness and dead air, each shown." />
          <Tile className="bg-sky md:col-span-2" icon={<Crop size={22} aria-hidden />} title="Face-tracked crop" body="BlazeFace with a 4% deadzone and smoothing, or a split 2-up layout." />
          <Tile className="bg-peach md:col-span-2" icon={<FileDown size={22} aria-hidden />} title="Real files out" body="1080×1920 or 720×1280 MP4, plus .srt and .json. No watermark." />
          <Tile className="bg-mint md:col-span-2" icon={<Cpu size={22} aria-hidden />} title="Your GPU" body="Whisper on WebGPU when present, WASM otherwise. WebCodecs for H.264 + AAC." />
          <Tile className="bg-white md:col-span-6" icon={<WifiOff size={22} aria-hidden />} title="Works offline" body="Once the one-time model download is cached, the whole pipeline runs in airplane mode.">
            <span className="mt-1 self-start rounded-full bg-lime px-4 py-1.5 font-mono text-sm font-semibold">✈ airplane mode: works</span>
          </Tile>
        </div>
      </Section>

      {!desktop && <MacSection />}

      {/* privacy */}
      <section id="privacy" className="mx-auto w-full max-w-[1280px] px-5 py-6 sm:px-8">
        <div className="grid gap-8 rounded-[32px] bg-foreground p-7 text-white md:grid-cols-2 md:items-center md:p-12">
          <div>
            <ShieldCheck size={32} className="text-lime" aria-hidden />
            <div className="mt-4 pb-3 font-extrabold leading-none tracking-[-0.06em] text-lime text-[clamp(72px,12vw,132px)]">0 bytes</div>
            <h2 className="mt-3 text-[clamp(24px,3vw,36px)] leading-[1.05] font-extrabold tracking-[-0.03em]">
              of your footage ever leave your machine.
            </h2>
          </div>
          <div>
            <p className="text-white/70">Don&apos;t take our word for it. Check it yourself:</p>
            <ol className="mt-4 flex flex-col gap-3 font-mono text-sm">
              {["Load a video once (models cache)", "DevTools → Network → Offline", "Run it again. It still works."].map((t, i) => (
                <li key={t} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
                  <span className="flex size-6 flex-none items-center justify-center rounded-full bg-lime text-xs font-bold text-foreground">{i + 1}</span>
                  {t}
                </li>
              ))}
            </ol>
          </div>
        </div>
      </section>

      <Section id="faq" eyebrow="FAQ" title="Questions, answered.">
        <div className="flex max-w-[860px] flex-col gap-3">
          {FAQ.map((f) => (
            <details key={f.q} className="card group px-5 py-4 md:px-6">
              <summary className="cursor-pointer list-none text-base font-bold marker:hidden md:text-lg [&::-webkit-details-marker]:hidden">
                <span className="flex items-center justify-between gap-4">
                  {f.q}
                  <span className="font-mono text-xl transition-transform group-open:rotate-45" aria-hidden>
                    +
                  </span>
                </span>
              </summary>
              <p className="pt-3 text-muted">{f.a}</p>
            </details>
          ))}
        </div>
      </Section>

      <section className="mx-auto w-full max-w-[1280px] px-5 pb-16 sm:px-8 md:pb-24">
        <div className="relative flex flex-col items-center gap-6 overflow-hidden rounded-[32px] bg-lime px-6 py-12 text-center md:py-16">
          <h2 className="max-w-[760px] text-[clamp(32px,5.5vw,68px)] leading-[0.98] font-extrabold tracking-[-0.045em]">
            Make your first Reel in a couple of minutes.
          </h2>
          <div className="flex flex-wrap justify-center gap-3">
            <Btn onClick={top}>
              <ArrowUp size={18} aria-hidden /> Drop a video
            </Btn>
            {!desktop && (
              <LinkBtn variant="ghost" href={MAC_DOWNLOAD_URL} target="_blank" rel="noopener">
                <AppleLogo size={18} className="-mt-0.5" /> Download for Mac
              </LinkBtn>
            )}
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-between gap-4 px-5 py-6 text-sm text-muted sm:px-8">
          <span className="flex items-center gap-2">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo-icon.png" alt="" width={24} height={24} className="size-6" />
            <span className="font-extrabold text-foreground">localclip</span> · MIT licensed
          </span>
          <nav className="flex gap-5">
            {!desktop && (
              <a href={MAC_DOWNLOAD_URL} className="hover:text-foreground">
                Mac app
              </a>
            )}
            <a href="https://github.com/atiqisrak/localclip" className="hover:text-foreground">
              GitHub
            </a>
            <a href="https://atiqisrak.space" className="hover:text-foreground">
              Atiq Israk
            </a>
            <a href="https://atiqisrak.space/tools" className="hover:text-foreground">
              More tools
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
