# reviewlite

A small multi-model code reviewer. No dependencies. Needs Node 22.18 or newer.

## Try it (no keys)
    npm test
    npm run demo      # then open http://127.0.0.1:4173

Demo mode uses a fake model, to show the pipeline only.

## Use it
Install from a clone: `npm install && npm pack && npm install -g ./reviewlite-0.2.0.tgz`. Put `review.config.json` and `.env` in `~/.reviewlite/`.

### From source
1. Copy `review.config.example.json` to `~/.reviewlite/review.config.json` and set your provider URL and model names (any OpenAI-compatible API).
2. Copy `.env.example` to `~/.reviewlite/.env` and add your keys. One key can be repeated.
3. In the project you want reviewed: `git add <files>`, then `node /path/to/reviewlite/src/cli.ts review`

## How it works
git diff (streamed) → secret check → skills → fast model (only for files without the security skill)
→ split large diffs + summary notes → review model → validate → second-opinion check → cache → report

## Privacy and limits
- Your code is sent to the providers you configure.
- The secret check is a simple pattern match and can miss secrets.
- AI findings can be wrong. It never edits, merges or blocks code.
- The GitHub workflow assumes this tool is the repository being reviewed. Commit your model settings to `.github/review.config.json` (no keys).

## Contributing
Add a skill: a Markdown file in `skills/` with `name`, `applies_to` and instructions. Run `npm test` before a pull request.

## Skill library
The files in `skills/` are either on by default (picked by file type) or marked `auto: false` (framework and topic skills).
Turn extras on by name. `--skills` replaces the defaults, so include the core ones:

    node src/cli.ts review --skills security,bugs,nextjs

Only the first 4000 characters of each skill are sent, to keep requests small. Third-party skills: see `skills/THIRD_PARTY_NOTICES`.

## For CI
`--fail-on high` exits 1 on serious findings (2 if a review failed). `--sarif` and `--json` give machine-readable output.

## Benchmark
`node bench/run.ts` runs your configured models on small known cases and reports bugs caught and false alarms.
