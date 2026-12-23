# reviewlite

A small multi-model AI code reviewer. Zero runtime dependencies. Requires Node 22.18 or newer.

## Try it (no keys needed)

```sh
npm test
npm run demo      # fake model demo — opens http://127.0.0.1:4173 (Ctrl+C to stop)
```

Demo mode runs a fake model against two hard-coded patterns to show the pipeline without any API keys.

## Install

```sh
git clone <this-repo>
cd reviewlite
npm pack          # builds dist/ via tsc, then creates reviewlite-0.2.0.tgz
npm install -g ./reviewlite-0.2.0.tgz
```

After installing, the `reviewlite` binary calls the compiled `dist/cli.js`. Config and keys live in `~/.reviewlite/` (or the path set by `REVIEWLITE_HOME`).

## Setup

1. Copy `review.config.example.json` to `~/.reviewlite/review.config.json`. Fill in your provider URL and model names — any OpenAI-compatible API works (OpenAI, Anthropic via compatibility endpoint, local Ollama, etc.).
2. Copy `.env.example` to `~/.reviewlite/.env` and add your API keys. One key can serve all three roles; just repeat it in each `key_env` field.

## Run a review

Stage the files you want reviewed, then:

```sh
# Using the installed binary
reviewlite review

# From source (no install)
node src/cli.ts review
```

To review a range between two git refs:

```sh
reviewlite review --base main --head HEAD
```

## How it works

```
git diff (streamed)
  → secret check (regex; matched diffs are never sent to any model)
  → skill matching by filename glob
  → fast model triage (skip/review decision — skipped when security skill applies)
  → split large diffs + summary notes
  → review model → validate line numbers + JSON
  → deduplicate findings
  → second-opinion verify pass (optional)
  → cache
  → report
```

## Options

| Flag | Default | Description |
|------|---------|-------------|
| `--base <ref>` | — | Base git ref for the diff range |
| `--head <ref>` | `HEAD` | Head git ref |
| `--skills a,b` | auto | Comma-separated skill names. **Replaces** the defaults, so include core skills: `--skills security,bugs,nextjs` |
| `--fail-on high\|medium\|low` | — | Exit 1 if any finding meets or exceeds this severity |
| `--no-verify` | — | Skip the second-opinion verify pass |
| `--no-cache` | — | Disable the result cache |
| `--markdown` | — | Output GitHub-flavored Markdown (for PR comments) |
| `--json` | — | Output raw JSON |
| `--sarif` | — | Output SARIF 2.1.0 (for GitHub code scanning) |
| `--web` | — | Serve an HTML report at http://127.0.0.1:4173 |
| `--demo` | — | Run against a built-in sample diff using a fake model |

**Exit codes:** 0 = no findings at or above `--fail-on` threshold (or no threshold set), 1 = threshold met, 2 = a review failed or uncaught error.

## Privacy and limits

- Your code is sent to the providers you configure.
- The secret check is a regex heuristic and can miss secrets.
- AI findings can be wrong. The tool never edits, merges or blocks code.
- The GitHub Actions workflow assumes this repository is the one being reviewed. See [For CI](#for-ci).

## Skill library

Skills are Markdown files in `skills/` that instruct the review model on what to look for.

**Auto-loaded** (selected by file extension, 15 skills): `bugs`, `security`, `performance`, `go`, `rust`, `csharp`, `dart-n-flutter`, `clojure`, `cmake-vcpkg`, `containerization-docker-best-practices`, `makefile`, `powershell`, `r`, `shell`, `terraform`.

**Opt-in** (require `--skills`): framework and topic skills such as `nextjs`, `a11y`, `blazor`, `langchain-python`, `code-review-generic`, and many others. These are marked `auto: false` in their front-matter. See `skills/THIRD_PARTY_NOTICES` for attribution.

Only the first 4000 characters of each skill are sent to the model, to keep requests small.

### Add a skill

Create a `.md` file in `skills/` with this front-matter:

```
---
name: my-skill
applies_to: *.ts,*.tsx
---
Instructions for the review model...
```

Add `auto: false` to make it opt-in only. Run `npm test` before opening a pull request.

## For CI

The included `.github/workflows/review.yml` runs on every pull request (skipped on forks, which have no access to secrets). It posts the Markdown report as a PR comment and replaces it on subsequent pushes.

```sh
--fail-on high    # exit 1 on serious findings, exit 2 if a review fails
--sarif           # machine-readable output for GitHub code scanning
--json            # raw JSON for custom integrations
```

Commit your model settings to `.github/review.config.json` (without keys). The workflow uses `~/.reviewlite` by default.

## Benchmark

```sh
node bench/run.ts
```

Runs your configured models against six small known cases (four buggy, two clean) and reports how many bugs were caught and how many false alarms occurred. Requires a real `review.config.json` and API keys.

MIT License

Copyright (c) 2026

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
