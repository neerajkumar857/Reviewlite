// Streams `git diff` and yields one file at a time, so big diffs never sit in memory.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";

export type FileDiff = { file: string; hunks: string[]; added: Set<number> };

const SKIP = /(^|\/)(node_modules|dist|build|vendor)\/|(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$|\.min\.(js|css)$/;

export async function* parseDiff(lines: AsyncIterable<string> | Iterable<string>): AsyncGenerator<FileDiff> {
  let cur: FileDiff | null = null;
  let inHunk = false;
  let n = 0;
  const ready = (f: FileDiff | null) => f && f.file && f.hunks.length && !SKIP.test(f.file);
  for await (const line of lines) {
    if (line.startsWith("diff --git ")) {
      if (ready(cur)) yield cur!;
      cur = { file: "", hunks: [], added: new Set() };
      inHunk = false;
    } else if (!cur) {
      continue;
    } else if (line.startsWith("@@")) {
      // Use ?. + fallback so a pure-deletion hunk header (no + section) doesn't throw.
      n = Number(/\+(\d+)/.exec(line)?.[1] ?? "0");
      cur.hunks.push(line);
      inHunk = true;
    } else if (!inHunk) {
      if (line.startsWith("+++ b/")) cur.file = line.slice(6).replace(/\t$/, "");
    } else if (line[0] === "+" && cur.hunks.length) {
      // Guard cur.hunks.length: a content line before the first @@ would otherwise
      // assign to hunks[-1] (a non-numeric property) and silently lose the line.
      cur.added.add(n);
      cur.hunks[cur.hunks.length - 1] += `\n${n++} + ${line.slice(1)}`;
    } else if (line[0] === "-" && cur.hunks.length) {
      cur.hunks[cur.hunks.length - 1] += `\n- ${line.slice(1)}`;
    } else if (line[0] === " " && cur.hunks.length) {
      cur.hunks[cur.hunks.length - 1] += `\n${n++}   ${line.slice(1)}`;
    }
  }
  if (ready(cur)) yield cur!;
}

export async function* gitDiff(base?: string, head = "HEAD") {
  if (base?.startsWith("-") || head.startsWith("-")) throw new Error("A ref cannot start with '-'");
  const range = base ? [`${base}...${head}`] : ["--staged"];
  const child = spawn("git", ["-c", "core.quotepath=off", "diff", "--no-color", "--no-ext-diff",
    "--no-textconv", "-U10", "--diff-filter=d", "--src-prefix=a/", "--dst-prefix=b/", ...range, "--"]);
  let err = "";
  child.stderr.on("data", (d) => (err += d));
  const done = new Promise<number | null>((res, rej) => child.on("error", rej).on("close", res));
  yield* parseDiff(createInterface({ input: child.stdout, crlfDelay: Infinity }));
  if ((await done) !== 0) throw new Error(`git diff failed (is this a Git repository?) ${err.split("\n")[0]}`);
}
