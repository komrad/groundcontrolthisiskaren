// Game server: serves the client (Vite in dev, dist/ in production), creates GPT-Live sessions,
// and stores round transcripts. The OpenAI key stays here and never reaches the browser.
import express from "express";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { buildSessionConfig } from "./karen.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const prod = process.env.NODE_ENV === "production";
const port = Number(process.env.PORT ?? 5173);
const app = express();
app.use(express.json({ limit: "2mb" }));

const allowedOrigins = new Set([`http://localhost:${port}`, `http://127.0.0.1:${port}`]);

// --- GPT-Live session (WebRTC SDP exchange) ---------------------------------------------------
app.post("/api/session", async (req, res) => {
  if (req.headers.origin && !allowedOrigins.has(req.headers.origin)) {
    return res.status(403).json({ error: "Unexpected request origin" });
  }
  const { sdp, voice, difficulty } = req.body ?? {};
  if (typeof sdp !== "string" || !sdp.trim()) return res.status(400).json({ error: "An SDP offer is required" });
  if (!process.env.OPENAI_API_KEY) return res.status(503).json({ error: "Set OPENAI_API_KEY in .env" });

  try {
    const session = await buildSessionConfig({ root, voice, difficulty });
    const r = await fetch("https://api.openai.com/v1/live/sessions", {
      method: "POST",
      headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ session, transport: { type: "webrtc", sdp } }),
    });
    const text = await r.text();
    if (!r.ok) {
      console.error("[live] session creation failed", r.status, text.slice(0, 800));
      return res.status(r.status).json({ error: "Live session creation failed", status: r.status, detail: safeDetail(text) });
    }
    const json = JSON.parse(text);
    console.log("[live] session", json.session?.id);
    res.status(201).json(json);
  } catch (err) {
    console.error("[live] error", err);
    res.status(502).json({ error: "Live session creation failed" });
  }
});

function safeDetail(text) {
  try {
    const j = JSON.parse(text);
    return j.error?.message ?? j.error ?? j;
  } catch {
    return text.slice(0, 300);
  }
}

// --- Manual (for the human-readable manual page and the eval harness) ------------------------
app.get("/api/manual", async (_req, res) => {
  const { loadManual } = await import("./karen.mjs");
  res.type("text/markdown").send(await loadManual(root));
});

// --- Transcripts ------------------------------------------------------------------------------
app.post("/api/transcript", async (req, res) => {
  const body = req.body;
  if (!body || typeof body !== "object") return res.status(400).json({ error: "JSON body required" });
  const dir = resolve(root, "transcripts");
  await mkdir(dir, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const name = `${stamp}_${String(body.seed ?? "round").replace(/[^A-Za-z0-9_-]/g, "")}`;
  await writeFile(resolve(dir, `${name}.json`), JSON.stringify(body, null, 2));
  if (typeof body.text === "string") await writeFile(resolve(dir, `${name}.txt`), body.text);
  res.json({ saved: `transcripts/${name}.json` });
});

// --- Client -----------------------------------------------------------------------------------
if (prod) {
  app.use(express.static(resolve(root, "dist")));
  app.get("/{*splat}", async (_req, res) => res.type("html").send(await readFile(resolve(root, "dist/index.html"), "utf8")));
} else {
  const { createServer } = await import("vite");
  const vite = await createServer({ root, server: { middlewareMode: true, hmr: false }, appType: "spa" });
  app.use(vite.middlewares);
}

app.listen(port, "127.0.0.1", () => {
  console.log(`\n  Ground Control, This Is Karen → http://localhost:${port}\n`);
  if (!process.env.OPENAI_API_KEY) console.warn("  ! OPENAI_API_KEY is not set: Karen will be offline.\n");
});
