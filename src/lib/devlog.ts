// Dev-only: forwards console output, errors and rejections (main thread and
// workers) to scripts/log-server.mjs. No-op in production builds.
const URL = "http://127.0.0.1:3067";

export function installDevLog(tag: string) {
  if (process.env.NODE_ENV !== "development") return;
  const g = globalThis as typeof globalThis & { __devlog?: boolean };
  if (g.__devlog) return;
  g.__devlog = true;

  let buf: string[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  const flush = () => {
    timer = null;
    if (!buf.length) return;
    const body = JSON.stringify(buf);
    buf = [];
    fetch(URL, { method: "POST", mode: "no-cors", body, keepalive: true }).catch(() => {});
  };
  const push = (level: string, args: unknown[]) => {
    const msg = args
      .map((a) =>
        a instanceof Error ? `${a.name}: ${a.message}\n${a.stack ?? ""}` :
        typeof a === "string" ? a : safe(a),
      )
      .join(" ");
    buf.push(`${new Date().toISOString().slice(11, 23)} [${tag}] ${level.toUpperCase()} ${msg.slice(0, 4000)}`);
    if (!timer) timer = setTimeout(flush, 150);
  };

  for (const level of ["log", "info", "warn", "error", "debug"] as const) {
    const orig = console[level].bind(console);
    console[level] = (...args: unknown[]) => {
      push(level, args);
      // MediaPipe prints its INFO lines via console.error, which trips the Next dev overlay.
      const noise = level === "error" && typeof args[0] === "string" && /^(INFO|WARNING):/.test(args[0]);
      (noise ? console.info.bind(console) : orig)(...args);
    };
  }
  g.addEventListener("error", (e) => {
    const ev = e as ErrorEvent;
    push("uncaught", [ev.message, `${ev.filename ?? ""}:${ev.lineno ?? ""}`, ev.error]);
  });
  g.addEventListener("unhandledrejection", (e) =>
    push("rejection", [(e as PromiseRejectionEvent).reason]),
  );
  push("info", [`devlog on (${tag})`]);
}

function safe(v: unknown) {
  try { return JSON.stringify(v); } catch { return String(v); }
}
