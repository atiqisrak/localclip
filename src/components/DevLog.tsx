"use client";
import { useEffect } from "react";
import { installDevLog } from "@/lib/devlog";

export default function DevLog() {
  useEffect(() => {
    installDevLog("main");
    if (process.env.NODE_ENV === "development") {
      const t = performance.now();
      console.info("ua", navigator.userAgent, "webgpu", "gpu" in navigator, "coi", crossOriginIsolated, "t", Math.round(t));
    }
    if (process.env.NODE_ENV !== "development") return;
    const mem = () => {
      const m = (performance as unknown as { memory?: { usedJSHeapSize: number; jsHeapSizeLimit: number } }).memory;
      if (m) console.info("heap", Math.round(m.usedJSHeapSize / 1e6), "MB /", Math.round(m.jsHeapSizeLimit / 1e6));
    };
    const id = setInterval(mem, 2000);
    const bye = () => console.warn("pagehide/unload");
    addEventListener("pagehide", bye);
    return () => { clearInterval(id); removeEventListener("pagehide", bye); };
  }, []);
  return null;
}
