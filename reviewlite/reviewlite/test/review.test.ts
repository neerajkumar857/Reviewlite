import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { parseDiff } from "../src/git.ts";
import { loadSkills, reviewFile, chunk } from "../src/review.ts";
import { html, markdown } from "../src/report.ts";

const diff = async (code: string) => (await parseDiff(["diff --git a/a.ts b/a.ts", "+++ b/a.ts", "@@ -0,0 +1 @@", "+" + code]).next()).value!;
const skills = await loadSkills(join(import.meta.dirname, "../skills"));
const reply = '```json\n[{"line":1,"severity":"high","skill":"bugs","message":"<b>x</b>"},{"line":99,"severity":"high","message":"made up"}]\n```';

test("parses line numbers, drops invented ones, caches", async () => {
  let calls = 0;
  const o = { ask: async () => (calls++, reply), skills, maxChars: 9000, cacheDir: await mkdtemp(join(tmpdir(), "r-")), cacheId: () => "test-model" };
  const first = await reviewFile(await diff("x()"), o);
  await reviewFile(await diff("x()"), o);
  assert.equal(first.findings.length, 1);
  assert.equal(calls, 1);
  assert.ok(!html([first], "").includes("<b>x</b>"));
  assert.ok(!markdown([first], "").includes("<b>"));
});
test("secrets are never sent", async () => {
  let calls = 0;
  const r = await reviewFile(await diff('const password = "hunter2hunter2"'), { ask: async () => (calls++, "[]"), skills, maxChars: 9000 });
  assert.equal(r.status, "skipped");
  assert.equal(calls, 0);
});
test("bad JSON is a failure, not a clean review", async () => {
  const r = await reviewFile(await diff("x()"), { ask: async () => "looks good!", skills, maxChars: 9000 });
  assert.equal(r.status, "failed");
});
test("splits big hunks", () => assert.equal(chunk(["aaaa\nbbbb\ncccc"], 5).length, 3));
test("verify pass drops unsupported findings", async () => {
  const ask = async (_r: string, system: string) => (system.includes("VERIFY.") ? "[]" : reply);
  const r = await reviewFile(await diff("x()"), { ask, skills, maxChars: 9000, verify: true });
  assert.equal(r.findings.length, 0);
});
test("added secrets become a high finding", async () => {
  const r = await reviewFile(await diff('const token = "abcdefgh12345678"'), { ask: async () => "[]", skills, maxChars: 9000 });
  assert.equal(r.findings[0].severity, "high");
});
