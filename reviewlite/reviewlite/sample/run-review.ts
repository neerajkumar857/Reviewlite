// Runs reviewlite's pipeline against badcode.ts using the fake demo model
import { readFileSync } from "node:fs";
import { join, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { parseDiff } from "../src/git.ts";
import { loadSkills, reviewFile, type Ask } from "../src/review.ts";
import { terminal, markdown } from "../src/report.ts";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");

// Read badcode.ts and build a synthetic git diff from it
const code = readFileSync(join(root, "sample/badcode.ts"), "utf8");
const lines = code.split("\n");

// Build a unified diff header + hunk
const diffLines = [
  "diff --git a/sample/badcode.ts b/sample/badcode.ts",
  "+++ b/sample/badcode.ts",
  `@@ -0,0 +1,${lines.length} @@`,
  ...lines.map((l) => "+" + l),
];

// Fake model: detects patterns reviewlite's demo model checks,
// plus extra patterns for our new bugs
const fake: Ask = async (_role, system, user) => {
  if (system.includes("VERIFY.")) {
    // Keep all findings
    const match = user.match(/^(\d+)\./gm) ?? [];
    return JSON.stringify(match.map((_, i) => i));
  }
  if (_role === "fast") return '{"decision":"review","reason":"contains security issues"}';

  const out: object[] = [];
  for (const [, lineStr, code] of user.matchAll(/^(\d+) \+ (.*)$/gm)) {
    const line = +lineStr;

    // SQL injection
    if (/SELECT.*\+/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "SQL query built by string concatenation. Use parameterised queries." });

    // Command injection
    if (/execSync\(.*\+/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Shell command constructed from user input — command injection risk." });

    // Hardcoded secrets / keys
    if (/my-api-key-placeholder|api[_-]?key/i.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Hardcoded API key in source. Move to an environment variable." });
    if (/aws-secret-placeholder/i.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Hardcoded AWS secret. Use IAM roles or a secrets manager instead." });
    if (/supersecret/i.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Hardcoded password in source. Use environment variables or a secrets vault." });

    // Path traversal
    if (/readFileSync\(.*\+/.test(code) || /['"]\/var\/.*["']\s*\+/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Path built from user input. Sanitise and validate before filesystem access." });

    // Open redirect
    if (/res\.redirect\(req\.query/.test(code) || /res\.redirect\(url/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Redirect target taken directly from request. Validate against an allowlist." });

    // Weak token generation
    if (/Math\.random\(\)/.test(code) && /token|secret|key/i.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Math.random() is not cryptographically secure. Use crypto.randomBytes()." });

    // Password in logs
    if (/console\.log.*password/i.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Password logged in plaintext. Remove from logs immediately." });

    // XSS — unsanitised HTML interpolation
    if (/`.*\$\{username\}.*`|`.*\$\{bio\}.*`/.test(code) && /writeFile/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "User input interpolated into HTML without escaping — stored XSS." });

    // Divide by length / NaN
    if (/\/\s*\w+\.length/.test(code))
      out.push({ line, severity: "medium", skill: "bugs", message: "Divides by .length — returns NaN when the array is empty." });

    // Off-by-one
    if (/i\s*<=\s*\w+\.length/.test(code))
      out.push({ line, severity: "medium", skill: "bugs", message: "Loop condition uses <= length — reads one past the end of the array (undefined)." });

    // Swallowed errors
    if (/\/\/ do nothing/.test(code))
      out.push({ line, severity: "medium", skill: "bugs", message: "Error caught but silently discarded. At minimum log it, or rethrow." });

    // parseInt without radix
    if (/parseInt\([^,)]+\)/.test(code))
      out.push({ line, severity: "low", skill: "bugs", message: "parseInt() called without a radix. Pass 10 to avoid octal parsing surprises." });

    // Missing await
    if (/^\s*updateRecord\(/.test(code))
      out.push({ line, severity: "medium", skill: "bugs", message: "updateRecord() is async but called without await — fetch may run before update completes." });

    // Prototype pollution
    if (/for.*Object\.keys.*source/.test(code))
      out.push({ line, severity: "high", skill: "security", message: "Iterates all keys from source including __proto__. Guard against prototype pollution." });
  }
  return JSON.stringify(out);
};

const skills = await loadSkills(join(root, "skills"));
const diff = (await parseDiff(diffLines).next()).value!;

console.log("=== reviewlite — scanning sample/badcode.ts ===\n");

const start = performance.now();
const result = await reviewFile(diff, { ask: fake, skills, maxChars: 12000, verify: true });
const elapsed = ((performance.now() - start) / 1000).toFixed(2);

// Terminal output
console.log(terminal([result], `1 file, ${elapsed}s`));

// Markdown summary
console.log("\n--- Markdown report ---\n");
console.log(markdown([result], `1 file, ${elapsed}s`));
