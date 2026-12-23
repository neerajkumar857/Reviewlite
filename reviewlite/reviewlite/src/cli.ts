#!/usr/bin/env node
import { readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { homedir } from "node:os";
import { gitDiff, parseDiff } from "./git.ts";
import { loadSkills, reviewAll, type Ask, type Role } from "./review.ts";
import { markdown, terminal, html, sarif } from "./report.ts";

// Config, keys and cache live outside the repo being reviewed: REVIEWLITE_HOME or ~/.reviewlite.
const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const home = process.env.REVIEWLITE_HOME ?? join(homedir(), ".reviewlite");
const { values: a, positionals } = parseArgs({ allowPositionals: true, options: {
  base: { type: "string" }, head: { type: "string" }, skills: { type: "string" }, demo: { type: "boolean" },
  web: { type: "boolean" }, json: { type: "boolean" }, sarif: { type: "boolean" }, "fail-on": { type: "string" }, "no-verify": { type: "boolean" }, markdown: { type: "boolean" }, "no-cache": { type: "boolean" } } });

async function main() {
  if (positionals[0] !== "review") throw new Error("Usage: node src/cli.ts review [--demo] [--web] [--base ref] [--skills security,bugs] [--markdown|--json|--sarif] [--fail-on high|medium|low] [--no-verify] [--no-cache]\nSettings: REVIEWLITE_HOME or ~/.reviewlite (review.config.json, .env)");
  const levels = ["high", "medium", "low"];
  if (a["fail-on"] && !levels.includes(a["fail-on"])) throw new Error("--fail-on must be high, medium or low");
  if (existsSync(join(home, ".env"))) process.loadEnvFile(join(home, ".env"));
  const config = a.demo ? { concurrency: 4, maxChars: 12000, models: {} as any }
    : JSON.parse(await readFile(join(home, "review.config.json"), "utf8").catch(() => { throw new Error(`No review.config.json in ${home}. See the README, or try --demo.`); }));
  let calls = 0;

  const live: Ask = async (role, system, user) => {
    const m = config.models[role];
    const key = process.env[m.key_env];
    if (!key) throw new Error(`Missing ${m.key_env} in .env`);
    for (let i = 0; ; i++) {
      calls++;
      const res = await fetch(`${m.base_url.replace(/\/$/, "")}/chat/completions`, {
        method: "POST", signal: AbortSignal.timeout(60_000),
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
        body: JSON.stringify({ model: m.model, messages: [{ role: "system", content: system }, { role: "user", content: user }] }),
      });
      if (res.status === 429 && i < 3) { await new Promise((r) => setTimeout(r, 2000 * 2 ** i)); continue; }
      if (!res.ok) throw new Error(`${role} model returned HTTP ${res.status}`);
      return ((await res.json()) as any).choices[0].message.content;
    }
  };

  // Demo mode: a FAKE model with two hard-coded checks, only to show the pipeline without keys.
  const fake: Ask = async (role, system, user) => {
    calls++;
    if (system.includes("VERIFY.")) return "[0,1]";
    if (role === "fast") return '{"decision":"skip","reason":"documentation only"}';
    const out: object[] = [];
    for (const [, line, code] of user.matchAll(/^(\d+) \+ (.*)$/gm)) {
      if (/SELECT .*\+/.test(code)) out.push({ line: +line, severity: "high", skill: "security", message: "SQL built by joining input. Use a parameterised query." });
      if (/\/ *\w+\.length/.test(code)) out.push({ line: +line, severity: "medium", skill: "bugs", message: "Divides by length; an empty list gives NaN." });
    }
    return JSON.stringify(out);
  };

  const sample = `diff --git a/app.ts b/app.ts
+++ b/app.ts
@@ -0,0 +1,3 @@
+const q = "SELECT * FROM users WHERE id=" + userId;
+const avg = total / items.length;
+export { q, avg };
diff --git a/README.md b/README.md
+++ b/README.md
@@ -1 +1 @@
-Helo
+Hello`;

  const start = performance.now();
  const skills = await loadSkills(join(root, "skills"), a.skills?.split(","));
  const results = await reviewAll(a.demo ? parseDiff(sample.split("\n")) : gitDiff(a.base, a.head), {
    ask: a.demo ? fake : live, skills, maxChars: config.maxChars, verify: !a["no-verify"],
    cacheDir: a.demo || a["no-cache"] ? undefined : join(home, ".review-cache"),
    cacheId: (r: Role) => `${config.models[r]?.base_url}|${config.models[r]?.model}`,
  }, config.concurrency);

  const stats = `${a.demo ? "DEMO (fake model). " : ""}${results.length} files, ${calls} model calls, ` +
    `${((performance.now() - start) / 1000).toFixed(2)}s, peak memory ${Math.round(process.resourceUsage().maxRSS / 1024)} MB`;
  console.log(a.json ? JSON.stringify(results) : a.sarif ? sarif(results) : a.markdown ? markdown(results, stats) : terminal(results, stats));
  if (a["fail-on"] && results.some((r) => r.findings.some((f) => levels.indexOf(f.severity) <= levels.indexOf(a["fail-on"]!)))) process.exitCode = 1;
  if (results.some((r) => r.status === "failed")) process.exitCode = 2;

  if (a.web) {
    const page = html(results, stats);
    createServer((_q, res) => res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" }).end(page))
      .listen(4173, "127.0.0.1", () => console.error("Report: http://127.0.0.1:4173  (Ctrl+C to stop)"));
  }
}

main().catch((e) => { console.error(e.message); process.exitCode = 2; });
