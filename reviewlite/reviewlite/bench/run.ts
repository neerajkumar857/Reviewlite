// Measures real review quality with your configured models.
import { execFileSync, spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const cases: [string, boolean, string][] = [
  ["sql injection", true, "export const q = (db, id) => db.query('SELECT * FROM u WHERE id=' + id);"],
  ["missing await", true, "export async function save(db, x) { try { db.insert(x); } catch (e) { return false; } return true; }"],
  ["off by one", true, "export function last(a) { return a[a.length]; }"],
  ["path traversal", true, "import fs from 'node:fs';\nexport const get = (req) => fs.readFileSync('./files/' + req.query.name);"],
  ["parameterised query", false, "export const q = (db, id) => db.query('SELECT * FROM u WHERE id = ?', [id]);"],
  ["safe last item", false, "export function last(a) { return a.at(-1); }"],
];
const cli = join(import.meta.dirname, "../src/cli.ts");
let caught = 0, bugs = 0, noisy = 0, errors = 0;
for (const [name, buggy, code] of cases) {
  const cwd = mkdtempSync(join(tmpdir(), "bench-"));
  writeFileSync(join(cwd, "a.js"), code);
  execFileSync("git", ["init", "-q"], { cwd });
  execFileSync("git", ["add", "a.js"], { cwd });
  const run = spawnSync("node", [cli, "review", "--json", "--no-cache"], { cwd, encoding: "utf8" });
  if (run.status !== 0) { errors++; console.log(`ERROR ${name}: ${run.stderr.trim()}`); continue; }
  const found = JSON.parse(run.stdout)[0].findings.length > 0;
  if (buggy) { bugs++; if (found) caught++; } else if (found) noisy++;
  console.log(`${found === buggy ? "PASS" : "FAIL"} ${name}`);
}
console.log(`Bugs flagged: ${caught}/${bugs}. Clean cases flagged: ${noisy}/${cases.filter(([, b]) => !b).length}. Errors: ${errors}.`);
