// Dev-only log collector. Browser + workers POST lines here; they land in
// logs/browser.log so they can be tailed. Localhost only, nothing leaves the machine.
import http from "node:http";
import fs from "node:fs";

const PORT = 3067;
fs.mkdirSync("logs", { recursive: true });
const out = fs.createWriteStream("logs/browser.log", { flags: "w" });
const write = (s) => { out.write(s + "\n"); console.log(s); };

http
  .createServer((req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    if (req.method === "OPTIONS") { res.writeHead(204); return res.end(); }
    if (req.method !== "POST") { res.writeHead(200); return res.end("localclip log server"); }
    let body = "";
    req.on("data", (c) => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on("end", () => {
      try { for (const l of JSON.parse(body)) write(l); } catch { write(body.slice(0, 2000)); }
      res.writeHead(204); res.end();
    });
  })
  .listen(PORT, "127.0.0.1", () => write(`[log-server] listening on http://127.0.0.1:${PORT} -> logs/browser.log`));
