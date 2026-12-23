import type { Result } from "./review.ts";

const empty = "No changes to review. Stage some with: git add <file>";
// Strip terminal control codes from model output.
const clean = (s: string) => s.replace(/[\x00-\x1f\x7f-\x9f]/g, " ");

export const terminal = (rs: Result[], stats: string) => (rs.length ? rs.map((r) =>
  [`\n${r.file} [${r.status}]`, ...r.steps.map((s) => `  . ${clean(s)}`),
    ...r.findings.map((f) => `  ${f.severity.toUpperCase()} line ${f.line} (${f.skill}): ${clean(f.message)}${f.fix ? `\n      fix: ${clean(f.fix)}` : ""}`)].join("\n")).join("\n") : empty) + `\n\n${stats}`;

// Escape model text so it cannot add HTML, links or @mentions to a PR comment.
const md = (s: string) => clean(s).replace(/[\\`*_[\]<>|]/g, "\\$&").replace(/@/g, "@\u200b").replace(/:\/\//g, ":\u200b//");

export const markdown = (rs: Result[], stats: string) => ["## Code review", ...rs.map((r) =>
  [`**${md(r.file)}** (${r.status})`, ...r.findings.map((f) => `- ${f.severity}, line ${f.line}: ${md(f.message)}${f.fix ? ` Fix: ${md(f.fix)}` : ""}`),
    ...(r.status === "reviewed" ? (r.findings.length ? [] : ["- No problems reported"]) : [`- ${md(r.steps.at(-1)!)}`])].join("\n")), stats].join("\n\n");

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const html = (rs: Result[], stats: string) => `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Review report</title>
<style>:root{color-scheme:light dark;--bg:#f3f6f8;--fg:#17242d;--line:#b9c6ce;--high:#b3261e;--medium:#8a5a00;--low:#1d5f8a}
@media(prefers-color-scheme:dark){:root{--bg:#13202a;--fg:#e3ecf1;--line:#3a4d5a;--high:#ff9a91;--medium:#f0bd5b;--low:#8cc9ef}}
body{background:var(--bg);color:var(--fg);font:16px/1.5 system-ui,sans-serif;max-width:46rem;margin:auto;padding:1.5rem}
section{border-top:1px solid var(--line);padding:1rem 0}h2{font:600 1.1rem ui-monospace,monospace;overflow-wrap:anywhere}
ol{padding-left:1.2rem}p.f{border-left:4px solid var(--c);padding-left:.75rem}b{color:var(--c)}</style>
<h1>Review report</h1><p>${esc(stats)}</p>${rs.length ? "" : `<p>${esc(empty)}</p>`}${rs.map((r) => `<section><h2>${esc(r.file)}: ${r.status}</h2>
${r.findings.map((f) => `<p class="f" style="--c:var(--${f.severity})"><b>${f.severity}</b>, line ${f.line}, ${esc(f.skill)}<br>${esc(f.message)}${f.fix ? `<br>Fix: ${esc(f.fix)}` : ""}</p>`).join("")}
<details open><summary>How this file was handled</summary><ol>${r.steps.map((s) => `<li>${esc(s)}</li>`).join("")}</ol></details></section>`).join("")}`;

// SARIF is the standard format that code scanning dashboards read.
export const sarif = (rs: Result[]) => JSON.stringify({ version: "2.1.0", $schema: "https://json.schemastore.org/sarif-2.1.0.json",
  runs: [{ tool: { driver: { name: "reviewlite" } }, results: rs.flatMap((r) => r.findings.map((f) => ({
    ruleId: f.skill, level: f.severity === "high" ? "error" : f.severity === "medium" ? "warning" : "note",
    message: { text: f.message }, locations: [{ physicalLocation: { artifactLocation: { uri: encodeURI(f.file) }, region: { startLine: f.line } } }] }))) }] });
