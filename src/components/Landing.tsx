"use client";
/* eslint-disable @next/next/no-img-element */

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { ArrowUpRight, Check, Link2, Menu, X } from "lucide-react";
import { AppleLogo } from "@/components/ui";
import { MAC_DOWNLOAD_URL, useIsDesktop } from "@/lib/download";
import { SAMPLES, useSampleSrc } from "@/lib/samples";
import type { WhisperModel } from "@/workers/whisper.worker";

const STUDIO = "/landing/studio.jpg";
const SITE_URL = "https://clip.atiqisrak.space";
const GITHUB = "https://github.com/atiqisrak/localclip";

const MODELS: Array<{ id: WhisperModel; label: string }> = [
  { id: "tiny.en", label: "Fast · English" },
  { id: "base.en", label: "Accurate · English" },
  { id: "tiny", label: "Other languages" },
];

const SHADOW = "shadow-[0_18px_40px_rgba(20,20,15,.16)]";
const SHADOW_SM = "shadow-[0_14px_30px_rgba(20,20,15,.18)]";
const H2 = "text-[40px] leading-none font-extrabold tracking-[-0.045em] md:text-[clamp(38px,5.6vw,76px)]";
const PILL =
  "inline-flex self-center rounded-full border border-[#cfcfc8] bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#3d3d38] md:px-[18px] md:py-[7px] md:text-sm";
const BODY = "text-[#4a4a44]";
const LIFT = "transition-[translate,background-color] duration-200 hover:-translate-y-0.5";

/** Style with CSS custom properties (motion delays, offsets…). */
const vars = (o: Record<string, string | number | undefined>, extra?: CSSProperties) => ({ ...extra, ...o }) as CSSProperties;
const sec = (n: number) => `${n}s`;

/* ---------------------------------------------------------------- motion */

let revealIO: IntersectionObserver | null = null;

/** Adds `.in` to the element once it scrolls into view, so it and any `.rv` inside it animate in. */
function useReveal<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    revealIO ??= new IntersectionObserver(
      (entries) => {
        for (const e of entries) {
          if (!e.isIntersecting) continue;
          e.target.classList.add("in");
          revealIO?.unobserve(e.target);
        }
      },
      { threshold: 0.15, rootMargin: "0px 0px -6% 0px" },
    );
    revealIO.observe(el);
    return () => revealIO?.unobserve(el);
  }, []);
  return ref;
}

/** A block that fades and slides in on its own when scrolled to. */
function Rv({
  children,
  className = "",
  d = 0,
  from,
  s,
  style,
}: {
  children: ReactNode;
  className?: string;
  d?: number;
  from?: string;
  s?: number;
  style?: CSSProperties;
}) {
  const ref = useReveal<HTMLDivElement>();
  return (
    <div ref={ref} className={`rv ${className}`} style={vars({ "--d": sec(d), "--from": from, "--s": s }, style)}>
      {children}
    </div>
  );
}

let playIO: IntersectionObserver | null = null;

/** Plays a muted video only while it is on screen. Leaves the poster up for reduced motion or Save-Data. */
function watchPlayback(v: HTMLVideoElement) {
  const saveData = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection?.saveData;
  if (saveData || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  playIO ??= new IntersectionObserver(
    (entries) => {
      for (const e of entries) {
        const el = e.target as HTMLVideoElement;
        if (e.isIntersecting) void el.play().catch(() => {});
        else el.pause();
      }
    },
    { rootMargin: "120px 0px", threshold: 0.01 },
  );
  playIO.observe(v);
  return () => {
    playIO?.unobserve(v);
    v.pause();
  };
}

/* ----------------------------------------------------------------- media */

/** A sample id (plays its video, poster as fallback) or the editor screenshot. */
type Pic = number | "studio";

/**
 * A sample reel as a looping muted video, with its poster shown until it plays
 * (and if it can't). `still` keeps just the poster, for decoration that is blurred anyway.
 */
function Media({
  p,
  className = "",
  style,
  alt = "",
  still = false,
}: {
  p: Pic;
  className?: string;
  style?: CSSProperties;
  alt?: string;
  still?: boolean;
}) {
  const src = useSampleSrc();
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    const v = ref.current;
    return v ? watchPlayback(v) : undefined;
  }, []);
  const cls = `block w-full object-cover ${className}`;
  if (p === "studio") return <img src={STUDIO} alt={alt} loading="lazy" className={cls} style={style} />;
  const s = SAMPLES[p - 1];
  if (still) return <img src={src.poster(s)} alt={alt} loading="lazy" className={cls} style={style} />;
  return (
    <video
      ref={ref}
      src={src.url(s)}
      poster={src.poster(s)}
      muted
      loop
      playsInline
      preload="none"
      aria-label={alt || undefined}
      aria-hidden={alt ? undefined : true}
      className={cls}
      style={style}
    />
  );
}

/** Speech-bubble tag, e.g. "Hook 94". `tail` is the corner that stays square. */
function Bubble({
  children,
  className = "",
  tail = "bl",
  style,
}: {
  children: ReactNode;
  className?: string;
  tail?: "bl" | "br";
  style?: CSSProperties;
}) {
  const radius = tail === "bl" ? "rounded-[999px_999px_999px_4px]" : "rounded-[999px_999px_4px_999px]";
  return (
    <span
      className={`absolute z-[6] px-3 py-1.5 text-[13px] font-bold whitespace-nowrap md:px-4 md:py-2 md:text-[15px] ${radius} ${SHADOW} ${className}`}
      style={style}
    >
      {children}
    </span>
  );
}

/** Share this page (phone share sheet), or copy the link when sharing isn't available. */
function useSendLink() {
  const [copied, setCopied] = useState(false);
  const send = async () => {
    const url = typeof location !== "undefined" ? location.origin : SITE_URL;
    if (navigator.share) {
      try {
        await navigator.share({ title: "localclip", text: "Find the hooks in your video. Open this on a computer.", url });
        return;
      } catch (e) {
        if (e instanceof DOMException && e.name === "AbortError") return;
      }
    }
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2400);
    } catch {
      prompt("Copy this link:", url);
    }
  };
  return { send, label: copied ? "Link copied" : "Send the link to my computer" };
}

const MAIL_MAC = `mailto:?subject=${encodeURIComponent("localclip for Mac")}&body=${encodeURIComponent(`Download localclip for Mac: ${MAC_DOWNLOAD_URL}`)}`;

/* ---------------------------------------------------------------- header */

function Header({ desktop, onMake }: { desktop: boolean; onMake: () => void }) {
  const [open, setOpen] = useState(false);
  const links = [
    { href: "#hook", label: "How it finds hooks" },
    { href: "#tour", label: "See it work" },
    { href: "#faq", label: "Questions" },
    { href: "/docs", label: "Docs" },
  ];
  return (
    <header className="lc-rise relative z-20 mx-auto flex w-full max-w-[1280px] items-center justify-between gap-4 px-[18px] py-3.5 md:flex-wrap md:px-8 md:py-[22px]">
      <a href="#top" className="flex items-center gap-2 text-[19px] font-extrabold tracking-[-0.02em] md:gap-2.5 md:text-xl">
        <img src="/logo-icon.png" alt="" width={32} height={32} className="size-[30px] md:size-8" />
        localclip
      </a>

      <nav className="hidden flex-wrap items-center gap-[26px] text-[15px] font-semibold md:flex">
        {links.map((l) => (
          <a key={l.href} href={l.href} className="transition-colors hover:text-[#4f48c4]">
            {l.label}
          </a>
        ))}
        {!desktop && (
          <a href="#mac" className={`flex min-h-11 items-center gap-1.5 rounded-full border border-[#deded7] bg-white px-4 hover:text-[#4f48c4] ${LIFT}`}>
            <AppleLogo size={15} className="-mt-0.5" />
            Mac app
          </a>
        )}
        <button onClick={onMake} className={`flex min-h-11 items-center rounded-full bg-foreground px-5 font-semibold text-white hover:bg-black/80 ${LIFT}`}>
          Make my clips
        </button>
      </nav>

      <div className="flex items-center gap-2 md:hidden">
        {!desktop && (
          <a href="#mac" className="flex min-h-11 items-center gap-1.5 rounded-full bg-foreground px-3.5 text-sm font-bold text-white">
            <AppleLogo size={14} className="-mt-0.5" />
            Mac app
          </a>
        )}
        <button
          type="button"
          aria-label={open ? "Close menu" : "Open menu"}
          aria-expanded={open}
          onClick={() => setOpen((o) => !o)}
          className="flex size-11 items-center justify-center rounded-full border border-[#deded7] bg-white"
        >
          {open ? <X size={18} aria-hidden /> : <Menu size={18} aria-hidden />}
        </button>
      </div>
      {open && (
        <nav className="lc-rise absolute top-full right-[18px] left-[18px] flex flex-col rounded-3xl border border-[#deded7] bg-white p-2 text-[17px] font-semibold shadow-[0_18px_40px_rgba(20,20,15,.16)] [--d:0s] md:hidden">
          {[...links, { href: GITHUB, label: "GitHub" }].map((l) => (
            <a key={l.href} href={l.href} onClick={() => setOpen(false)} className="rounded-2xl px-4 py-3 active:bg-[#f4f4f0]">
              {l.label}
            </a>
          ))}
        </nav>
      )}
    </header>
  );
}

/* ------------------------------------------------------------------ hero */

const HERO_BLUR: Array<{ p: Pic; l: string; t: number; w: number; ar?: string; pos?: string }> = [
  { p: 5, l: "22%", t: 250, w: 150 },
  { p: 8, l: "64%", t: 230, w: 160 },
  { p: "studio", l: "30%", t: 600, w: 200, ar: "4 / 3", pos: "60% 50%" },
  { p: 15, l: "60%", t: 620, w: 140 },
];

const HERO_CARDS: Array<{ p: Pic; l: string; t: number; w: number; r: number; z: number; ar?: string; pos?: string; rad?: number }> = [
  { p: 2, l: "2%", t: 150, w: 190, r: -5, z: 3 },
  { p: 19, l: "13%", t: 470, w: 170, r: 4, z: 3 },
  { p: "studio", l: "0%", t: 560, w: 230, r: -3, z: 2, ar: "5 / 4", pos: "97% 8%", rad: 18 },
  { p: 7, l: "26%", t: -12, w: 118, r: -3, z: 2 },
  { p: "studio", l: "60%", t: -14, w: 210, r: 2, z: 2, ar: "16 / 9", pos: "60% 85%", rad: 18 },
  { p: 14, l: "80%", t: 120, w: 180, r: 5, z: 3 },
  { p: 12, l: "75%", t: 470, w: 150, r: -4, z: 3 },
  { p: 1, l: "86%", t: 470, w: 150, r: 3, z: 2 },
];

/** The five-card fan used on phones and narrow screens (designed on a 390px canvas). */
const HERO_FAN = [
  { p: 13, l: 0, t: 40, w: 96, r: -14, z: 3 },
  { p: 7, l: 52, t: 12, w: 110, r: -7, z: 4 },
  { p: 2, l: 128, t: 0, w: 134, r: 0, z: 5, hero: true },
  { p: 14, l: 224, t: 12, w: 110, r: 7, z: 4 },
  { p: 17, l: 292, t: 40, w: 96, r: 14, z: 3 },
];

/** Positioned + rotated card that pops in on load, then bobs gently. */
function Floater({
  i,
  style,
  children,
  className = "",
}: {
  i: number;
  style: CSSProperties;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div
      className={`lc-pop absolute ${className}`}
      style={vars({ "--d": sec(0.15 + i * 0.07) }, style)}
    >
      <div className="lc-float" style={vars({ "--t": sec(6 + (i % 4) * 1.3), "--fd": sec(-i * 1.7), "--fy": `${-8 - (i % 3) * 4}px` })}>
        {children}
      </div>
    </div>
  );
}

function Hero({
  desktop,
  model,
  onModel,
  onPick,
  onSamples,
  onLink,
}: {
  desktop: boolean;
  model: WhisperModel;
  onModel: (m: WhisperModel) => void;
  onPick: () => void;
  onSamples: () => void;
  /** desktop app only: paste a web link instead of picking a file */
  onLink?: () => void;
}) {
  const share = useSendLink();
  const rise = (i: number) => vars({ "--d": sec(0.1 + i * 0.09) });
  return (
    <section id="top" className="relative mx-auto max-w-[1360px] px-[18px] pt-[18px] pb-14 md:px-6 xl:min-h-[900px] xl:pt-0 xl:pb-8">
      {/* wide screens: scattered collage */}
      <div className="hidden xl:block" aria-hidden>
        {HERO_BLUR.map((c, i) => (
          <Floater key={`b${i}`} i={i + 3} className="z-[1]" style={{ left: c.l, top: c.t, width: c.w }}>
            <Media p={c.p} still className="rounded-[22px] opacity-55 blur-[7px]" style={{ aspectRatio: c.ar ?? "9 / 16", objectPosition: c.pos }} />
          </Floater>
        ))}
        {HERO_CARDS.map((c, i) => (
          <Floater key={`c${i}`} i={i} style={{ left: c.l, top: c.t, width: c.w, zIndex: c.z, transform: `rotate(${c.r}deg)` }}>
            <Media p={c.p} className={SHADOW} style={{ aspectRatio: c.ar ?? "9 / 16", objectPosition: c.pos, borderRadius: c.rad ?? 22 }} />
          </Floater>
        ))}
        <Bubble className="lc-pop lc-float bg-blue text-white" style={vars({ "--d": "0.8s", "--t": "5s" }, { left: "11%", top: 128 })}>
          Hook 94
        </Bubble>
        <Bubble tail="br" className="lc-pop lc-float bg-lime text-foreground" style={vars({ "--d": "0.95s", "--t": "6s", "--fd": "-2s" }, { right: "3%", top: 92 })}>
          “Most people think…”
        </Bubble>
        <Bubble tail="br" className="lc-pop lc-float bg-foreground text-white" style={vars({ "--d": "1.1s", "--t": "5.5s", "--fd": "-1s" }, { left: "19%", top: 440 })}>
          Strong opener
        </Bubble>
      </div>

      {/* narrow screens: fan of reels */}
      <div className="relative mx-auto h-[290px] w-[390px] max-w-[calc(100%+36px)] xl:hidden" aria-hidden>
        <div className="absolute top-0 left-1/2 h-full w-[390px] -translate-x-1/2">
          {HERO_FAN.map((c, i) => (
            <Floater key={c.p} i={i} style={{ left: c.l, top: c.t, width: c.w, zIndex: c.z, transform: `rotate(${c.r}deg)` }}>
              <Media p={c.p} className={`aspect-[9/16] rounded-[18px] ${SHADOW_SM} ${c.hero ? "border-4 border-lime" : ""}`} />
            </Floater>
          ))}
          <Bubble className="lc-pop lc-float bg-blue text-white" style={vars({ "--d": "0.7s", "--t": "5s" }, { left: 150, top: -10 })}>
            Hook 94
          </Bubble>
          <Bubble className="lc-pop lc-float bg-foreground text-white" style={vars({ "--d": "0.85s", "--t": "5.5s", "--fd": "-1s" }, { left: 14, top: 228 })}>
            Strong opener
          </Bubble>
          <Bubble tail="br" className="lc-pop lc-float bg-lime text-foreground" style={vars({ "--d": "1s", "--t": "6s", "--fd": "-2s" }, { right: 10, top: 236 })}>
            “Most people think…”
          </Bubble>
        </div>
      </div>

      <div className="relative z-[4] mx-auto mt-10 flex max-w-[640px] flex-col items-center gap-6 text-center xl:mt-0 xl:pt-[180px]">
        <span className="lc-rise hidden items-center gap-2 rounded-full border border-[#deded7] bg-white px-4 py-1.5 text-sm font-semibold md:inline-flex" style={rise(0)}>
          <span className="relative flex size-[7px]">
            <span className="lc-ring absolute inset-0 rounded-full bg-[#7fb800]" />
            <span className="relative size-[7px] rounded-full bg-[#7fb800]" />
          </span>
          Free · No sign-up · Nothing uploaded
        </span>
        <h1 className="lc-rise m-0 text-[54px] leading-[0.92] font-extrabold tracking-[-0.06em] md:text-[clamp(52px,8vw,118px)] md:leading-[0.9]" style={rise(1)}>
          Find the hooks in your video.
        </h1>
        <p className={`lc-rise -mt-1.5 max-w-[500px] text-[17px] md:mt-0 md:text-[19px] ${BODY}`} style={rise(2)}>
          localclip scores every sentence of your podcast or talk for how hard it grabs attention, then turns the best ones into captioned Reels.
        </p>

        {/* computer: make clips right here */}
        <div className="lc-rise hidden flex-wrap justify-center gap-2.5 md:flex" style={rise(3)}>
          <button
            onClick={onPick}
            className={`group flex min-h-[52px] items-center gap-2 rounded-full bg-lime px-[26px] text-base font-bold hover:bg-lime-soft ${LIFT}`}
          >
            Drop a video{" "}
            <ArrowUpRight size={16} strokeWidth={2.5} aria-hidden className="transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
          <button
            onClick={onSamples}
            className={`flex min-h-[52px] items-center rounded-full border border-[#deded7] bg-white px-[26px] text-base font-bold hover:bg-[#fafaf8] ${LIFT}`}
          >
            Try an example
          </button>
          {desktop && onLink && (
            <button
              onClick={onLink}
              className={`flex min-h-[52px] items-center rounded-full border border-[#deded7] bg-white px-[26px] text-base font-bold hover:bg-[#fafaf8] ${LIFT}`}
            >
              Paste a link
            </button>
          )}
        </div>
        <label className="lc-rise -mt-2 hidden items-center gap-2 text-sm font-semibold text-[#55554e] md:flex" style={rise(4)}>
          Listening model
          <select
            value={model}
            onChange={(e) => onModel(e.target.value as WhisperModel)}
            className="cursor-pointer rounded-full border border-[#deded7] bg-white px-3 py-1.5 text-sm font-semibold text-foreground"
          >
            {MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        {!desktop && (
          <a href="#mac" className="lc-rise group hidden items-center gap-2 px-1 py-2 text-[15px] font-semibold hover:text-[#4f48c4] md:flex" style={rise(5)}>
            <AppleLogo size={16} className="-mt-0.5" /> New: localclip for Mac, several times faster
            <span className="transition-transform group-hover:translate-x-1">→</span>
          </a>
        )}

        {/* phone: browse, then send the link to a computer */}
        <div className="lc-rise -mt-0.5 flex w-full flex-col gap-2.5 md:hidden" style={rise(3)}>
          <a href="#reels" className="flex min-h-14 items-center justify-center rounded-full bg-lime text-[17px] font-extrabold active:scale-[.98]">
            See what it makes
          </a>
          <button
            onClick={share.send}
            className="flex min-h-[52px] items-center justify-center gap-2 rounded-full border border-[#deded7] bg-white text-base font-bold active:scale-[.98]"
          >
            <Link2 size={16} aria-hidden />
            {share.label}
          </button>
        </div>
        <p className="lc-rise -mt-2.5 text-[13px] text-[#55554e] md:hidden" style={rise(4)}>
          Free · No sign-up · Nothing uploaded · Makes clips on a computer
        </p>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- reels in */

const FAN = [
  { p: 11, y: 60, r: -14, z: 7 },
  { p: 6, y: 24, r: -9, z: 8 },
  { p: 7, y: 6, r: -4, z: 9 },
  { p: 2, y: 0, r: 0, z: 10, hero: true },
  { p: 14, y: 6, r: 4, z: 9 },
  { p: 13, y: 24, r: 9, z: 8 },
  { p: 17, y: 60, r: 14, z: 7, pos: "97% 8%" },
];

const SWIPE = [
  { p: 2, score: 94, bg: "bg-blue", title: "Podcaster to camera" },
  { p: 7, score: 88, bg: "bg-[#2f9e62]", title: "Armchair interview" },
  { p: 14, score: 85, bg: "bg-[#e8642a]", title: "Before and after" },
  { p: 12, score: 81, bg: "bg-foreground", title: "Psychology explainer" },
];

const STEPS = [
  { t: "Drop a video", b: "Podcast, interview or talk. An hour is fine." },
  { t: "We score every sentence", b: "The strongest openings become clips under a minute." },
  { t: "Pick, caption, download", b: "Choose a caption style and save a vertical video." },
];

function Dots({ n, active }: { n: number; active: number }) {
  return (
    <div className="flex justify-center gap-1.5 px-[18px]" aria-hidden>
      {Array.from({ length: n }, (_, i) => (
        <span key={i} className={`h-1.5 rounded-full transition-all duration-300 ${i === active ? "w-5 bg-foreground" : "w-1.5 bg-[#cfcfc8]"}`} />
      ))}
    </div>
  );
}

/** Horizontal snap scroller that reports which card is in front. */
function Swipe({ children, onIndex, className = "" }: { children: ReactNode; onIndex?: (i: number) => void; className?: string }) {
  return (
    <div
      className={`no-scrollbar flex snap-x snap-mandatory gap-3.5 overflow-x-auto px-[18px] pt-1 pb-5 ${className}`}
      onScroll={(e) => {
        const el = e.currentTarget;
        const first = el.children[0] as HTMLElement | undefined;
        if (!first || !onIndex) return;
        onIndex(Math.round(el.scrollLeft / (first.offsetWidth + 14)));
      }}
    >
      {children}
    </div>
  );
}

function ReelsIn() {
  const [idx, setIdx] = useState(0);
  const fan = useReveal<HTMLDivElement>();
  const swipe = useReveal<HTMLDivElement>();
  return (
    <section id="reels" className="scroll-mt-4 bg-white pt-16 pb-14 md:px-6 md:pt-[120px] md:pb-[110px]">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center text-center">
        <Rv className="max-w-[900px] px-[18px]">
          <h2 className={H2}>
            One long video in.
            <br />
            <span className="text-[#6f6f68]">Only the hooks come out.</span>
          </h2>
        </Rv>

        {/* cards start stacked in the middle and fan out */}
        <div ref={fan} className="relative mt-[72px] hidden w-full items-start justify-center md:flex" aria-hidden>
          {FAN.map((c, i) => (
            <div
              key={c.p}
              className="rv min-w-0 flex-[0_1_200px]"
              style={vars(
                { "--from": `${(3 - i) * 150}px 90px`, "--d": sec(0.1 + Math.abs(3 - i) * 0.08), "--s": c.hero ? 1.08 : 0.85 },
                { marginLeft: i ? -46 : 0, zIndex: c.z, transform: `translateY(${c.y}px) rotate(${c.r}deg)` },
              )}
            >
              <div className="lc-float" style={vars({ "--t": "7s", "--fd": sec(-i * 0.9), "--fy": "-8px" })}>
                <Media
                  p={c.p}
                  className={`aspect-[4/5] rounded-[22px] transition-[scale] duration-500 hover:scale-[1.04] ${SHADOW} ${c.hero ? "border-[5px] border-lime" : ""}`}
                  style={{ objectPosition: c.pos }}
                />
              </div>
            </div>
          ))}
          <Bubble className="rv bg-blue text-white" style={vars({ "--d": "0.8s", "--s": 0.4, "--from": "0 10px" }, { left: "22%", top: -26 })}>
            Hook 92
          </Bubble>
          <Bubble tail="br" className="rv bg-[#2f9e62] text-white" style={vars({ "--d": "0.95s", "--s": 0.4, "--from": "0 10px" }, { right: "20%", top: -18 })}>
            Hook 88
          </Bubble>
        </div>
        <Rv className="mt-[72px] hidden max-w-[640px] md:block">
          <p className={`text-[19px] ${BODY}`}>
            Drop in an hour-long episode. localclip reads every sentence, ranks the moments that open strongest, and cuts each one on a full sentence,
            ready to post.
          </p>
        </Rv>
        <Rv d={0.15} className="mt-7 hidden flex-wrap items-center justify-center gap-x-[18px] gap-y-3 text-base font-bold md:flex">
          <span>Drop a video</span>
          <span className="text-[#6f6f68]">→</span>
          <span>We score every sentence</span>
          <span className="text-[#6f6f68]">→</span>
          <span>Pick, caption, download</span>
        </Rv>
      </div>

      {/* phone: swipeable reels + steps */}
      <div className="md:hidden">
        <div ref={swipe}>
          <Swipe onIndex={setIdx} className="mt-8">
            {SWIPE.map((s, i) => (
              <figure key={s.p} className="rv relative flex-[0_0_200px] snap-center" style={vars({ "--d": sec(i * 0.1), "--from": "60px 0" })}>
                <Media p={s.p} className={`aspect-[9/16] rounded-[22px] ${SHADOW_SM}`} alt={s.title} />
                <span className={`absolute top-3 left-3 rounded-full px-[11px] py-[5px] text-[13px] font-extrabold text-white ${s.bg}`}>Hook {s.score}</span>
                <figcaption className="mt-2.5 text-sm font-bold">{s.title}</figcaption>
              </figure>
            ))}
          </Swipe>
        </div>
        <Dots n={SWIPE.length} active={idx} />
        <ol className="mx-[18px] mt-11 list-none p-0">
          {STEPS.map((s, i) => (
            <li key={s.t} className={`relative ${i < STEPS.length - 1 ? "pb-7" : ""}`}>
              {i < STEPS.length - 1 && <span className="absolute top-9 bottom-0 left-[17px] w-0.5 bg-[#d5d5ce]" />}
              <Rv d={i * 0.08} from="-24px 0" className="flex gap-4">
                <span className="flex size-9 flex-none items-center justify-center rounded-full bg-foreground font-extrabold text-lime">{i + 1}</span>
                <div>
                  <strong className="text-lg">{s.t}</strong>
                  <p className={`mt-0.5 text-[15px] ${BODY}`}>{s.b}</p>
                </div>
              </Rv>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------ hook reading */

/** A phrase that gets highlighted (sweep) and tagged (pop) as the section scrolls in. */
function Mark({ children, hl, tag, tagBg, d }: { children: ReactNode; hl: string; tag: string; tagBg: string; d: number }) {
  return (
    <span className="lc-mark relative rounded-lg px-1.5 md:rounded-[14px] md:px-2.5" style={vars({ "--hl": hl, "--d": sec(d) })}>
      {children}
      <span
        className={`rv absolute -top-10 left-2 hidden rounded-[999px_999px_999px_4px] px-3 py-1.5 text-sm leading-[1.2] font-bold tracking-normal whitespace-nowrap text-white md:block ${tagBg}`}
        style={vars({ "--d": sec(d + 0.45), "--s": 0.4, "--from": "0 12px" })}
      >
        {tag}
      </span>
    </span>
  );
}

function HookReading() {
  const ref = useReveal<HTMLDivElement>();
  return (
    <section id="hook" className="scroll-mt-4 px-[18px] pt-16 pb-14 md:px-6 md:pt-[130px] md:pb-[120px]">
      <div ref={ref} className="mx-auto flex max-w-[1180px] flex-col items-center gap-6 text-center md:gap-14">
        <span className={`rv ${PILL}`}>What we listen for</span>
        <p className="rv m-0 text-[31px] leading-[1.3] font-extrabold tracking-[-0.035em] md:text-[clamp(32px,4.8vw,64px)] md:leading-[1.95]" style={vars({ "--d": "0.1s" })}>
          “
          <Mark hl="#e3f9a8" tag="Bold opener" tagBg="bg-foreground" d={0.5}>
            Most people think
          </Mark>{" "}
          that lowering the price will help{" "}
          <Mark hl="#e6dcff" tag="Talks to you" tagBg="bg-[#4f48c4]" d={1}>
            you
          </Mark>{" "}
          close the deal.{" "}
          <Mark hl="#ffe0cc" tag="The twist" tagBg="bg-[#e8642a]" d={1.5}>
            But
          </Mark>{" "}
          premium clients don&apos;t want cheap.”
        </p>
        <div className="flex flex-wrap justify-center gap-2 text-sm font-bold md:hidden">
          {[
            ["Bold opener", "bg-foreground text-white"],
            ["Talks to you", "bg-[#4f48c4] text-white"],
            ["The twist", "bg-[#e8642a] text-white"],
            ["Pace and energy", "border border-[#deded7] bg-white"],
          ].map(([t, c], i) => (
            <span key={t} className={`rv rounded-full px-3 py-1.5 ${c}`} style={vars({ "--d": sec(0.9 + i * 0.12), "--s": 0.5, "--from": "0 8px" })}>
              {t}
            </span>
          ))}
        </div>
        <p className={`rv m-0 max-w-[640px] text-base md:text-[19px] ${BODY}`} style={vars({ "--d": "0.3s" })}>
          <span className="hidden md:inline">Every sentence gets a hook score from its opener, its pace and its energy. Long silences lose points. </span>
          Other tools cut by the clock<span className="md:hidden">.</span>
          <span className="hidden md:inline">;</span> localclip cuts where the hook is.
        </p>
      </div>
    </section>
  );
}

/* -------------------------------------------------------------- editor tour */

const MARKERS = [
  { l: "15.6%", t: "12.5%" },
  { l: "79.5%", t: "5.5%" },
  { l: "63%", t: "22%" },
  { l: "34%", t: "54.5%" },
  { l: "94.5%", t: "50%" },
];
const LEGEND: Array<[string, string]> = [
  ["Ranked clips,", "best first"],
  ["Why it scored,", "signal by signal"],
  ["Speaker in frame,", "tap to change"],
  ["Caption styles,", "word-synced"],
  ["Export", "in full HD"],
];
const TOUR_SWIPE = [
  { title: "Captioned preview", body: "Word-synced captions, three styles.", ar: "3 / 4", pos: "25% 40%" },
  { title: "Speaker in frame", body: "The crop follows the face.", ar: "3 / 4", pos: "58% 30%" },
  { title: "Fix any word", body: "Double-click the transcript and type.", ar: "16 / 9", pos: "62% 82%" },
];

function Tour() {
  const shot = useReveal<HTMLDivElement>();
  const swipe = useReveal<HTMLDivElement>();
  return (
    <section id="tour" className="scroll-mt-4 bg-white pt-16 pb-14 md:px-6 md:py-[120px]">
      <div className="mx-auto flex max-w-[1200px] flex-col items-center text-center">
        <Rv className="flex flex-col items-center px-[18px]">
          <span className={PILL}>The real editor</span>
          <h2 className={`mt-3.5 md:mt-[22px] ${H2}`}>Every clip shows its work.</h2>
          <p className={`mt-[18px] hidden max-w-[560px] text-[19px] md:block ${BODY}`}>See the score, see why, and overrule anything you disagree with.</p>
        </Rv>

        <div ref={shot} className="mt-14 hidden w-full md:block">
          <div
            className="rv overflow-hidden rounded-[22px] border border-[#e4e4dd] bg-white text-left shadow-[0_50px_100px_rgba(20,20,15,.18)]"
            style={vars({ "--from": "0 80px", "--s": 0.94 })}
          >
            <div className="flex items-center gap-2 border-b border-[#e4e4dd] bg-[#fafaf8] px-4 py-3">
              <span className="size-[11px] rounded-full bg-[#ff6b5e]" />
              <span className="size-[11px] rounded-full bg-[#ffc35e]" />
              <span className="size-[11px] rounded-full bg-[#7fd15e]" />
              <span className="ml-3 font-mono text-xs text-[#55554e]">clip.atiqisrak.space</span>
            </div>
            <div className="relative">
              <img
                src={STUDIO}
                alt="The localclip editor: ranked clips, captioned vertical preview, face-tracked crop, hook score breakdown, transcript and timeline"
                loading="lazy"
                className="block w-full"
              />
              {MARKERS.map((m, i) => (
                <span
                  key={i}
                  className="rv absolute flex size-[34px] items-center justify-center"
                  style={vars({ "--d": sec(0.7 + i * 0.15), "--s": 0.2, "--from": "0 0" }, { left: m.l, top: m.t })}
                >
                  <span className="lc-ring absolute inset-0 rounded-full bg-blue" style={vars({ "--d": sec(i * 0.45) })} />
                  <span className="relative flex size-full items-center justify-center rounded-full border-[3px] border-white bg-blue font-extrabold text-white shadow-[0_6px_16px_rgba(0,0,0,.25)]">
                    {i + 1}
                  </span>
                </span>
              ))}
            </div>
          </div>
          <div className="mt-9 flex flex-wrap justify-center gap-x-8 gap-y-4 text-left text-base text-[#3d3d38]">
            {LEGEND.map(([b, rest], i) => (
              <span key={b} className="rv flex items-baseline gap-2" style={vars({ "--d": sec(0.8 + i * 0.1), "--from": "0 14px" })}>
                <span className="inline-flex size-6 flex-none items-center justify-center rounded-full bg-blue text-xs font-extrabold text-white">{i + 1}</span>
                <span>
                  <strong>{b}</strong> {rest}
                </span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* phone: score card + swipe of editor details */}
      <div className="md:hidden">
        <Rv s={0.94} className={`mx-[18px] mt-7 rounded-[20px] border border-[#e4e4dd] bg-white p-[18px] ${SHADOW_SM}`}>
          <img src="/landing/hook-score.png" alt="Hook score breakdown in the localclip editor" loading="lazy" className="block w-full rounded-[10px]" />
        </Rv>
        <p className={`mx-[18px] mt-3 text-center text-sm ${BODY}`}>The score and the reasons behind it. Swipe to see the rest.</p>
        <div ref={swipe}>
          <Swipe className="mt-[22px]">
            {TOUR_SWIPE.map((t, i) => (
              <div key={t.title} className="rv flex-[0_0_280px] snap-center" style={vars({ "--d": sec(i * 0.1), "--from": "60px 0" })}>
                <div className={`overflow-hidden rounded-[18px] border border-[#e4e4dd] bg-white ${SHADOW_SM}`}>
                  <img
                    src={STUDIO}
                    alt={`${t.title} in the localclip editor`}
                    loading="lazy"
                    className="block w-[280px] object-cover"
                    style={{ aspectRatio: t.ar, objectPosition: t.pos }}
                  />
                </div>
                <div className="mt-2.5">
                  <strong>{t.title}</strong>
                  <p className={`mt-0.5 text-sm ${BODY}`}>{t.body}</p>
                </div>
              </div>
            ))}
          </Swipe>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------- who it's for */

type Col = { mt: number; side?: boolean; items: Array<{ p: Pic; h: number; pos?: string }> };
const WALL: Col[] = [
  { mt: 100, side: true, items: [{ p: 19, h: 150 }, { p: "studio", h: 150, pos: "97% 8%" }] },
  { mt: 60, side: true, items: [{ p: 5, h: 110 }, { p: 1, h: 110, pos: "50% 20%" }] },
  { mt: 50, items: [{ p: 12, h: 230 }] },
  { mt: 50, items: [{ p: 14, h: 260 }] },
  { mt: 40, items: [{ p: 2, h: 270 }] },
  { mt: 50, items: [{ p: 8, h: 260 }] },
  { mt: 50, items: [{ p: 17, h: 230 }] },
  { mt: 60, side: true, items: [{ p: 6, h: 110 }, { p: "studio", h: 110, pos: "25% 40%" }] },
  { mt: 100, side: true, items: [{ p: 15, h: 150 }, { p: 11, h: 150 }] },
];
const WALL_PHONE = [
  { p: 19, h: 120, mt: 40 },
  { p: 5, h: 150, mt: 20 },
  { p: 2, h: 180, mt: 0 },
  { p: 8, h: 150, mt: 20 },
  { p: 15, h: 120, mt: 40 },
];
const AUDIENCE = [
  { who: "Podcasters", desk: "Promote every episode without an evening in an editor.", phone: "promote every episode in minutes." },
  { who: "Coaches and teachers", desk: "Turn one workshop into a week of short tips.", phone: "turn one workshop into a week of tips." },
  { who: "Small businesses", desk: "Reuse interviews and webinars as social posts.", phone: "reuse interviews as social posts." },
];

/** Columns rise in from the centre outwards, then drift. */
const colStyle = (i: number, n: number, mt: number) =>
  vars({ "--d": sec(Math.abs(i - (n - 1) / 2) * 0.08), "--from": "0 90px" }, { marginTop: mt });

function WhoFor() {
  const wall = useReveal<HTMLDivElement>();
  return (
    <section className="px-[18px] pt-16 pb-14 md:px-6 md:pt-20 md:pb-[120px]">
      <div className="mx-auto max-w-[1280px]">
        <div ref={wall} aria-hidden>
          <div className="hidden items-start gap-3 md:flex">
            {WALL.map((c, i) => (
              <div key={i} className={`rv min-w-0 flex-1 flex-col gap-3 ${c.side ? "hidden lg:flex" : "flex"}`} style={colStyle(i, WALL.length, c.mt)}>
                <div className="lc-float flex flex-col gap-3" style={vars({ "--t": sec(7 + (i % 3)), "--fd": sec(-i * 1.1), "--fy": "-9px" })}>
                  {c.items.map((it, j) => (
                    <Media key={j} p={it.p} className="rounded-[20px]" style={{ height: it.h, objectPosition: it.pos }} />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="flex items-start gap-2 md:hidden">
            {WALL_PHONE.map((c, i) => (
              <div key={c.p} className="rv min-w-0 flex-1" style={colStyle(i, WALL_PHONE.length, c.mt)}>
                <div className="lc-float" style={vars({ "--t": sec(6 + i), "--fd": sec(-i * 1.3), "--fy": "-6px" })}>
                  <Media p={c.p} className="rounded-[14px]" style={{ height: c.h }} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <Rv className="relative mt-[26px] flex flex-col items-center gap-4 text-center md:-mt-[72px] md:gap-[18px]">
          <span className={PILL}>Who it&apos;s for</span>
          <h2 className="text-[32px] leading-[1.05] font-extrabold tracking-[-0.04em] md:text-[clamp(32px,4.2vw,54px)] md:leading-[1.04]">
            Made for people who talk for a living
            <br className="hidden md:block" /> <span className="text-[#6f6f68]">but don&apos;t have time to edit.</span>
          </h2>
        </Rv>

        <div className="mt-16 hidden flex-wrap justify-center gap-x-[72px] gap-y-8 md:flex">
          {AUDIENCE.map((a, i) => (
            <Rv key={a.who} d={i * 0.1} className="flex-[0_1_300px]">
              <strong className="text-lg">{a.who}</strong>
              <p className={`mt-1.5 ${BODY}`}>{a.desk}</p>
            </Rv>
          ))}
        </div>
        <div className="mt-7 border-t border-[#deded7] md:hidden">
          {AUDIENCE.map((a, i) => (
            <Rv key={a.who} d={i * 0.08} from="-20px 0" className="border-b border-[#deded7] py-4">
              <strong>{a.who}</strong> <span className={BODY}>{a.phone}</span>
            </Rv>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ---------------------------------------------------------- does the editing */

const EDIT_FEATURES = [
  { t: "Captions, word by word", b: "Three styles. People follow along with the sound off.", side: "l", top: 70, x: "0" },
  { t: "Speaker stays in frame", b: "The crop follows whoever is talking. Tap a face to switch.", side: "l", top: 330, x: "2%" },
  { t: "Fix any word", b: "Double-click it in the transcript and type.", side: "l", top: 560, x: "0", wide: true },
  { t: "Full HD, no watermark", b: "Vertical video sized for Reels, TikTok and Shorts.", side: "r", top: 110, x: "0" },
  { t: "Works offline", b: "After the first use, no internet needed.", side: "r", top: 380, x: "2%" },
  { t: "Two guests?", b: "Show them stacked, one above the other.", side: "r", top: 590, x: "0", wide: true },
];

function Sticker({ className = "" }: { className?: string }) {
  return (
    <span
      className={`rv absolute z-[3] -rotate-3 rounded-xl bg-foreground font-extrabold tracking-[-0.02em] whitespace-nowrap text-white ${className}`}
      style={vars({ "--d": "0.6s", "--s": 0.3, "--from": "-30px 0" })}
    >
      <span className="lc-float inline-block" style={vars({ "--t": "4s", "--fy": "-5px" })}>
        MOST <span className="text-lime">PEOPLE</span> THINK
      </span>
    </span>
  );
}

function Phone({ className = "" }: { className?: string }) {
  return (
    <div className={`relative aspect-[9/16] overflow-hidden border-foreground ${className}`}>
      <Media p={2} alt="A finished localclip reel" className="absolute inset-0 size-full" />
    </div>
  );
}

function DoesEditing() {
  const wide = useReveal<HTMLDivElement>();
  const narrow = useReveal<HTMLDivElement>();
  return (
    <section className="bg-white px-[18px] pt-16 pb-12 md:px-6 md:py-[120px]">
      <div className="mx-auto flex max-w-[1180px] flex-col items-center text-center">
        <Rv>
          <h2 className={H2}>
            Then it does the editing.
            <br className="hidden md:block" /> <span className="text-[#6f6f68]">For free.</span>
          </h2>
        </Rv>

        {/* wide: phone with notes around it */}
        <div ref={wide} className="relative mt-16 hidden h-[720px] w-full lg:block">
          <div className="rv absolute top-0 left-1/2 z-[2] -ml-[165px] w-[330px]" style={vars({ "--from": "0 100px", "--s": 0.9 })}>
            <Phone className="rounded-[40px] border-8 shadow-[0_50px_100px_rgba(20,20,15,.25)]" />
          </div>
          <Sticker className="top-[420px] left-1/2 -ml-[230px] px-[22px] py-2.5 text-[26px]" />
          {EDIT_FEATURES.map((f, i) => (
            <div
              key={f.t}
              className={`rv absolute z-[3] max-w-[250px] ${f.side === "l" ? "text-right" : "text-left"}`}
              style={vars(
                { "--d": sec(0.35 + (i % 3) * 0.15), "--from": f.side === "l" ? "60px 0" : "-60px 0" },
                { top: f.top, [f.side === "l" ? "left" : "right"]: f.x },
              )}
            >
              <strong className="text-[19px] tracking-[-0.01em]">{f.t}</strong>
              <p className={`mt-1 text-[15px] ${BODY}`}>{f.b}</p>
            </div>
          ))}
        </div>

        {/* narrow: phone, then a list */}
        <div ref={narrow} className="relative mx-auto mt-8 w-[220px] lg:hidden">
          <div className="rv" style={vars({ "--from": "0 60px", "--s": 0.92 })}>
            <Phone className="rounded-[30px] border-[6px] shadow-[0_30px_60px_rgba(20,20,15,.25)]" />
          </div>
          <Sticker className="top-[250px] -left-[26px] px-3.5 py-[7px] text-[17px]" />
        </div>
        <div className="mt-6 w-full max-w-[560px] border-t border-[#deded7] text-left lg:hidden">
          {EDIT_FEATURES.map((f, i) => (
            <Rv key={f.t} d={(i % 4) * 0.06} from="-20px 0" className={`gap-3.5 border-b border-[#deded7] py-[18px] ${f.wide ? "hidden md:flex" : "flex"}`}>
              <span className="mt-2 size-2.5 flex-none rounded-[3px] bg-lime" />
              <div>
                <strong className="text-[17px]">{f.t}</strong>
                <p className={`mt-0.5 text-[15px] ${BODY}`}>{f.b}</p>
              </div>
            </Rv>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------- privacy + mac app */

function Privacy() {
  const ref = useReveal<HTMLDivElement>();
  return (
    <section className="px-3 py-6 md:px-6 md:py-10">
      <div
        ref={ref}
        className="mx-auto flex max-w-[1280px] flex-col items-center gap-3 rounded-[30px] border border-[#e4e4dd] bg-white px-[22px] py-11 text-center md:gap-[22px] md:rounded-[36px] md:border-0 md:bg-foreground md:px-8 md:py-[110px] md:text-white"
      >
        <div className="rv pb-2 text-[92px] leading-none font-extrabold tracking-[-0.07em] md:text-[clamp(90px,15vw,200px)] md:text-lime" style={vars({ "--s": 0.6, "--from": "0 0" })}>
          0 bytes
        </div>
        <h2 className="rv max-w-[760px] text-2xl leading-[1.15] font-extrabold tracking-[-0.03em] md:text-[clamp(26px,3.4vw,42px)] md:leading-[1.1]" style={vars({ "--d": "0.25s" })}>
          of your video ever leave your computer.
        </h2>
        <p className={`rv max-w-[560px] text-[15px] md:text-lg md:text-white/75 ${BODY}`} style={vars({ "--d": "0.4s" })}>
          <span className="hidden md:inline">Most clip tools upload your footage. localclip does everything on your own device, so client calls</span>
          <span className="md:hidden">Client calls</span> and unreleased episodes stay private.
        </p>
        <a
          href="/docs#verify"
          className="rv group py-2.5 text-[15px] font-bold text-[#4f48c4] underline-offset-4 hover:underline md:text-[17px] md:text-lime md:underline"
          style={vars({ "--d": "0.55s" })}
        >
          <span className="hidden md:inline">Want proof? See</span>
          <span className="md:hidden">See</span> how to check it yourself <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
        </a>
      </div>
    </section>
  );
}

const MAC_POINTS = [
  { t: "Several times faster", b: "Transcribes on the Mac’s GPU instead of in a browser tab." },
  { t: "About a 13 MB download", b: "The listening model downloads once, then it’s saved." },
  { t: "Same privacy, same price", b: "Nothing uploaded. Free and open source." },
];

function MacApp() {
  const ref = useReveal<HTMLDivElement>();
  const win = useReveal<HTMLDivElement>();
  return (
    <section id="mac" className="scroll-mt-4 px-3 py-6 md:px-6 md:py-10">
      <div className="mx-auto flex max-w-[1280px] flex-col items-center overflow-hidden rounded-[30px] bg-[#0d0d0c] px-[22px] pt-12 text-center text-white md:rounded-[36px] md:px-14 md:pt-24">
        <div ref={ref} className="flex flex-col items-center">
          <span className="rv flex size-[60px] items-center justify-center rounded-2xl bg-white text-foreground md:size-[72px] md:rounded-[20px]" style={vars({ "--s": 0.4, "--from": "0 0" })}>
            <AppleLogo size={34} className="-mt-1 md:hidden" />
            <AppleLogo size={40} className="-mt-1 hidden md:block" />
          </span>
          <span
            className="rv mt-5 rounded-full bg-lime px-3 py-[5px] text-[13px] font-bold text-foreground md:mt-[26px] md:px-3.5 md:py-1.5 md:text-sm"
            style={vars({ "--d": "0.15s" })}
          >
            New · Mac app (beta)
          </span>
          <h2
            className="rv mt-[18px] max-w-[980px] text-[44px] leading-[0.94] font-extrabold tracking-[-0.05em] md:mt-[22px] md:text-[clamp(44px,6.6vw,96px)] md:leading-[0.92] md:tracking-[-0.055em]"
            style={vars({ "--d": "0.25s" })}
          >
            localclip for Mac.
            <br className="hidden md:block" /> <span className="text-lime">Several times faster.</span>
          </h2>
          <p className="rv mt-4 max-w-[620px] text-base text-white/75 md:mt-6 md:text-[19px]" style={vars({ "--d": "0.35s" })}>
            The same hook finder<span className="hidden md:inline">, running</span> on your Mac&apos;s<span className="hidden md:inline"> own</span> graphics chip.{" "}
            <span className="hidden md:inline">Hour-long episodes are ready sooner, and your video still never leaves your computer.</span>
            <span className="md:hidden">Long episodes are ready sooner, and nothing is uploaded.</span>
          </p>
          <div
            className="rv mt-6 flex w-full flex-col items-center gap-3 md:mt-[34px] md:w-auto md:flex-row md:flex-wrap md:justify-center md:gap-3.5"
            style={vars({ "--d": "0.45s" })}
          >
            <a
              href={MAC_DOWNLOAD_URL}
              target="_blank"
              rel="noopener"
              className={`hidden min-h-[62px] items-center gap-2.5 rounded-full bg-white px-8 text-lg font-extrabold text-foreground hover:bg-white/90 md:flex ${LIFT}`}
            >
              <AppleLogo size={22} className="-mt-0.5" /> Download for Mac
            </a>
            <a href={MAIL_MAC} className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-white text-[17px] font-extrabold text-foreground active:scale-[.98] md:hidden">
              <AppleLogo size={20} className="-mt-0.5" /> Email me the download link
            </a>
            <span className="text-[13px] text-white/65 md:text-[15px]">Free · Apple chip (M1 or newer) · macOS 14+</span>
          </div>
          <div className="mt-14 hidden max-w-[1040px] flex-wrap justify-center gap-x-12 gap-y-6 text-left md:flex">
            {MAC_POINTS.map((m, i) => (
              <div key={m.t} className="rv flex items-start gap-3.5" style={vars({ "--d": sec(0.55 + i * 0.1), "--from": "0 16px" })}>
                <span className="mt-0.5 flex size-[26px] flex-none items-center justify-center rounded-full bg-lime text-foreground">
                  <Check size={14} strokeWidth={3} aria-hidden />
                </span>
                <div>
                  <strong className="text-[17px]">{m.t}</strong>
                  <p className="mt-0.5 text-[15px] text-white/70">{m.b}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
        <div ref={win} className="mt-8 w-full max-w-[1080px] md:mt-[72px]">
          <div
            className="rv overflow-hidden rounded-t-xl border border-b-0 border-[#333] bg-[#1e1e1c] shadow-[0_-16px_50px_rgba(184,242,51,.18)] md:rounded-t-2xl md:shadow-[0_-20px_80px_rgba(184,242,51,.18)]"
            style={vars({ "--from": "0 160px" })}
          >
            <div className="flex items-center gap-1.5 bg-[#2a2a27] px-3 py-[9px] md:gap-2 md:px-4 md:py-3">
              <span className="size-[9px] rounded-full bg-[#ff5f57] md:size-3" />
              <span className="size-[9px] rounded-full bg-[#febc2e] md:size-3" />
              <span className="size-[9px] rounded-full bg-[#28c840] md:size-3" />
              <span className="hidden flex-1 pr-12 text-center text-[13px] font-semibold text-white/60 md:block">LocalClip</span>
            </div>
            <img
              src={STUDIO}
              alt="localclip running as a Mac app"
              loading="lazy"
              className="block h-[190px] w-full object-cover object-[20%_top] md:h-[360px] md:object-top"
            />
          </div>
        </div>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------------- faq */

const FAQ: Array<{ q: string; a: string; phone?: string; only?: "desk" | "phone" }> = [
  {
    q: "Is it really free?",
    a: "Yes. No trial, no credits, no watermark. It is open source, so anyone can see how it works.",
    phone: "Yes. No trial, no credits, no watermark. It is open source.",
  },
  {
    q: "Will my clips go viral?",
    a: "Nobody can promise that. localclip finds the moments with the traits that make people stop scrolling, so you post your strongest openings instead of random ones.",
    phone: "Nobody can promise that. localclip finds the moments with the traits that make people stop scrolling.",
  },
  {
    q: "Can I use it on my phone?",
    a: "Making clips needs Chrome or Edge on a computer, or the Mac app. On your phone you can browse examples and send yourself the link.",
    only: "phone",
  },
  { q: "Do I need to sign up?", a: "No. Open the page, drop in a video, done." },
  {
    q: "Which browser should I use?",
    a: "Google Chrome or Microsoft Edge on a computer, kept up to date. If your browser can’t do it, we’ll tell you instead of showing a broken page.",
    only: "desk",
  },
  {
    q: "Does it work in other languages?",
    a: "English works best. Other languages work too, with a few more caption mistakes you can fix by hand.",
    phone: "English works best. Others work too, with a few more caption fixes.",
  },
];

function Faq() {
  const list = useReveal<HTMLDivElement>();
  const docs = (
    <>
      Curious how it works<span className="hidden md:inline"> under the hood</span>?{" "}
      <a href="/docs" className="group font-bold hover:text-[#4f48c4]">
        Read the docs <span className="inline-block transition-transform group-hover:translate-x-1">→</span>
      </a>
    </>
  );
  return (
    <section id="faq" className="mx-auto flex max-w-[1280px] scroll-mt-4 flex-wrap gap-x-20 gap-y-10 px-[18px] pt-12 pb-10 md:px-8 md:pt-[110px] md:pb-20">
      <Rv className="flex min-w-0 flex-[1_1_300px] flex-col gap-[18px]">
        <h2 className="text-[40px] leading-none font-extrabold tracking-[-0.045em] md:text-[clamp(34px,4.6vw,56px)] md:tracking-[-0.04em]">
          Questions people ask first.
        </h2>
        <p className={`hidden text-[17px] md:block ${BODY}`}>{docs}</p>
      </Rv>
      <div ref={list} className="-mt-[18px] min-w-0 flex-[2_1_560px] border-t-2 border-foreground md:mt-0">
        {FAQ.map((f, i) => (
          <details
            key={f.q}
            open={i === 0}
            className={`rv group border-b border-[#d5d5ce] py-[18px] md:py-[22px] ${f.only === "phone" ? "md:hidden" : f.only === "desk" ? "hidden md:block" : ""}`}
            style={vars({ "--d": sec(i * 0.07), "--from": "0 18px" })}
          >
            <summary className="flex cursor-pointer list-none justify-between gap-3 text-[17px] font-bold transition-colors hover:text-[#4f48c4] md:gap-4 md:text-xl [&::-webkit-details-marker]:hidden">
              {f.q}
              <span className="text-[22px] leading-none transition-transform duration-300 group-open:rotate-45 md:text-[26px]" aria-hidden>
                +
              </span>
            </summary>
            <p className={`max-w-[620px] pt-2 text-[15px] md:pt-2.5 md:text-[17px] ${BODY}`}>
              {f.phone ? (
                <>
                  <span className="hidden md:inline">{f.a}</span>
                  <span className="md:hidden">{f.phone}</span>
                </>
              ) : (
                f.a
              )}
            </p>
          </details>
        ))}
        <p className={`mt-[18px] text-[15px] md:hidden ${BODY}`}>{docs}</p>
      </div>
    </section>
  );
}

/* --------------------------------------------------------------- final cta */

const CTA_FAN = [
  { p: 13, y: 20, r: -10, z: 3 },
  { p: 5, y: 6, r: -5, z: 4 },
  { p: 2, y: 0, r: 0, z: 5 },
  { p: 17, y: 6, r: 5, z: 4 },
  { p: 11, y: 20, r: 10, z: 3 },
];

function FinalCta({ onPick }: { onPick: () => void }) {
  const share = useSendLink();
  const ref = useReveal<HTMLDivElement>();
  return (
    <section className="px-3 pt-4 pb-10 md:px-6 md:pt-[60px] md:pb-[120px]">
      <div
        ref={ref}
        className="mx-auto flex max-w-[1280px] flex-col items-center gap-[22px] overflow-hidden rounded-[30px] bg-lime px-[22px] py-11 text-center md:gap-[30px] md:rounded-[36px] md:px-8 md:py-20"
      >
        <div className="flex items-start justify-center" aria-hidden>
          {CTA_FAN.map((c, i) => (
            <div
              key={c.p}
              className={`rv w-[72px] flex-none md:w-[110px] ${i ? "-ml-5 md:-ml-7" : ""}`}
              style={vars(
                { "--from": `${(2 - i) * 70}px 60px`, "--d": sec(Math.abs(2 - i) * 0.08), "--s": 0.8 },
                { zIndex: c.z, transform: `translateY(${c.y}px) rotate(${c.r}deg)` },
              )}
            >
              <div className="lc-float" style={vars({ "--t": "5.5s", "--fd": sec(-i * 0.7), "--fy": "-7px" })}>
                <Media p={c.p} className={`aspect-[9/16] rounded-xl md:rounded-2xl ${SHADOW}`} />
              </div>
            </div>
          ))}
        </div>
        <h2
          className="rv max-w-[900px] text-[42px] leading-[0.94] font-extrabold tracking-[-0.05em] md:text-[clamp(40px,6.4vw,96px)] md:leading-[0.92] md:tracking-[-0.055em]"
          style={vars({ "--d": "0.3s" })}
        >
          Your best hook is already in your video.
        </h2>
        <div className="rv w-full md:w-auto" style={vars({ "--d": "0.45s" })}>
          <button
            onClick={onPick}
            className={`hidden min-h-[60px] items-center rounded-full bg-foreground px-8 text-lg font-bold text-white hover:bg-black/80 md:flex ${LIFT}`}
          >
            Find it now, free
          </button>
          <button
            onClick={share.send}
            className="flex min-h-14 w-full items-center justify-center rounded-full bg-foreground text-[17px] font-extrabold text-white active:scale-[.98] md:hidden"
          >
            {share.label}
          </button>
        </div>
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------- page */

export function Landing({
  model,
  onModel,
  onFile,
  onSamples,
  onLink,
}: {
  model: WhisperModel;
  onModel: (m: WhisperModel) => void;
  /** a video was picked or dropped */
  onFile: (f: File) => void;
  onSamples: () => void;
  /** paste a web link (desktop app only; the button is hidden when omitted or on the web) */
  onLink?: () => void;
}) {
  const desktop = useIsDesktop();
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const pick = () => input.current?.click();

  return (
    <div
      className="relative w-full overflow-x-clip bg-[#f4f4f0] text-base leading-normal text-foreground"
      onDragOver={(e) => {
        if (!e.dataTransfer.types.includes("Files")) return;
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setOver(false);
        const f = e.dataTransfer.files[0];
        if (f) onFile(f);
      }}
    >
      <input
        ref={input}
        type="file"
        accept="video/*,audio/*"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) onFile(f);
        }}
      />
      {over && (
        <div className="pointer-events-none fixed inset-3 z-50 flex items-center justify-center rounded-[36px] border-4 border-dashed border-foreground bg-lime/85 text-center backdrop-blur-sm">
          <div className="lc-pop" style={vars({ "--d": "0s" })}>
            <div className="text-[clamp(40px,6vw,80px)] leading-none font-extrabold tracking-[-0.05em]">Drop it.</div>
            <p className="mt-3 text-lg font-semibold">We&apos;ll find the hooks. Nothing is uploaded.</p>
          </div>
        </div>
      )}

      <Header desktop={desktop} onMake={pick} />
      <Hero desktop={desktop} model={model} onModel={onModel} onPick={pick} onSamples={onSamples} onLink={onLink} />
      <ReelsIn />
      <HookReading />
      <Tour />
      <WhoFor />
      <DoesEditing />
      {/* phones see the Mac app before the privacy card; computers the other way round */}
      <div className="flex flex-col">
        <div className="order-2 md:order-1">
          <Privacy />
        </div>
        {!desktop && (
          <div className="order-1 md:order-2">
            <MacApp />
          </div>
        )}
      </div>
      <Faq />
      <FinalCta onPick={pick} />

      <footer className="border-t border-[#deded7]">
        <div className="mx-auto flex max-w-[1280px] flex-col gap-3.5 px-[18px] pt-6 pb-8 text-[15px] text-[#55554e] md:flex-row md:flex-wrap md:justify-between md:gap-4 md:px-8 md:pb-6">
          <span>
            <strong className="text-foreground">localclip</strong> · free and open source
          </span>
          <nav className="flex flex-wrap gap-x-5 gap-y-1.5 md:gap-[22px]">
            <a href="/docs" className="py-1.5 transition-colors hover:text-foreground md:py-0">
              Docs
            </a>
            {!desktop && (
              <a href="#mac" className="py-1.5 transition-colors hover:text-foreground md:py-0">
                Mac app
              </a>
            )}
            <a href={GITHUB} className="py-1.5 transition-colors hover:text-foreground md:py-0">
              GitHub
            </a>
            <a href="https://atiqisrak.space" className="py-1.5 transition-colors hover:text-foreground md:py-0">
              Atiq Israk
            </a>
            <a href="https://atiqisrak.space/tools" className="py-1.5 transition-colors hover:text-foreground md:py-0">
              More tools
            </a>
          </nav>
        </div>
      </footer>
    </div>
  );
}
