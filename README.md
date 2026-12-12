# Unthreaded

**Language:** English · [Tiếng Việt](README.vi.md) · [Français](README.fr.md)

[![CI](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml/badge.svg)](https://github.com/hmnthy/threads-ai-content/actions/workflows/ci.yml)
![Status](https://img.shields.io/badge/status-in%20progress-orange)
![Tests](https://img.shields.io/badge/tests-1653%20passing-brightgreen)
![License](https://img.shields.io/badge/license-all%20rights%20reserved-lightgrey)

> The algorithm, read back to you.

**Live site:** [unthreaded-analytics.vercel.app](https://unthreaded-analytics.vercel.app) — updated
every 4 hours while the author's laptop is on; otherwise it keeps the last update, dated on the page.

Threads doesn't tell creators why one post takes off and the next one doesn't.
This project treats one real Threads channel, **[@thydilammuon](https://www.threads.net/@thydilammuon)**
(a Vietnamese creator living in France), as a live case study: every number on the dashboard is
computed from a documented, cited formula — never a black-box score.

**At a glance**

- **NLP:** multilingual sentence embeddings → topics found with UMAP + HDBSCAN, labeled in English
  by Claude; a Code-Mixing Index for posts that mix Vietnamese, French and English.
- **Statistics:** every group shows its median, IQR and n; topics are compared with Brunner-Munzel
  permutation tests, Cliff's delta with a 95% confidence interval, and Holm correction.
- **Retrieval (RAG) demo:** on 19 frozen threads (each an opening post plus any follow-up posts
  by the author) and 10 questions whose correct answers were fixed in advance (one has no answer in these
  threads, to catch false matches), compare BM25, dense and hybrid retrieval, with optional
  cross-encoder or LLM reranking. It ranks source passages; it
  writes no answer.
- **Engineering:** decisions are recorded as ADRs (Architecture Decision Records), most backed by
  machine-checked rules; CI runs on every pull request; and AI-made commits that touch logic must
  pass a mandatory review gate ([how](#how-this-repo-is-built)).
- **Where it's heading:** a searchable knowledge base of the channel's posts and the author's
  answers to follower questions; a Q&A assistant only once that knowledge base passes a
  retrieval-quality bar.

---

## Screenshots

The product in five steps — from the pitch to the discovered topics, how each compares with the rest of the channel, and a retrieval demo on the channel's own posts.

<p align="center">
  <img src="docs/screenshots/landing.png" alt="Landing page: one content unit placed against its channel, the three layers, three dashboard panels, the pipeline diagram" width="820"><br>
  <sub><b>1. Landing</b> — one real content unit placed against its own channel (median, spread, n), the three layers (statistics → NLP → knowledge base) followed through it, the three Topics panels of the dashboard on live data, and the pipeline from the Threads API to the page, each step with its real status.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/overview.png" alt="Overview tab: Timeline Brush, hero band and Key numbers" width="820"><br>
  <sub><b>2. Overview</b> — the daily-views chart with the drag-to-rescale Timeline Brush, then the window's median engagement rate in a hero band with Key numbers, and the top content units in the selected window.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/analytics.png" alt="Analytics tab: top content units, one content unit against the channel, and posting-time breakdown" width="820"><br>
  <sub><b>3. Analytics</b> — top content units by engagement/share rate/conversation, any one content unit placed against the channel or its own topic, and posting-time performance broken down by both Europe/Paris and Asia/Ho_Chi_Minh.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/topics.png" alt="Topic Explorer: topics found from the text alone on a colour-coded 3D map, with each topic's keywords and most typical posts" width="820"><br>
  <sub><b>4. Topic Explorer</b> — topics discovered from the text alone (UMAP 3D + HDBSCAN), each compared with the rest of the channel on three rates, with every test, its effect size and its Holm-corrected p shown.</sub>
</p>

<p align="center">
  <img src="docs/screenshots/rag-pipeline.png" alt="RAG pipeline: a map of the nine pipeline steps with what this page covers, then how the content units are loaded" width="820"><br>
  <sub><b>5. RAG pipeline</b> — a first version of a retrieval demo on 19 frozen content units and 10 fixed questions: a map of the nine steps of a standard RAG pipeline shows which ones the page covers; see how each content unit is loaded from its Threads thread, then choose the chunking, a rewrite of the question, BM25 / dense / hybrid retrieval with an optional metadata filter, and the steps after retrieval (reranking with a cross-encoder or Claude Haiku, two filters, MMR), and see where the correct answer lands. It ranks source passages only; no answer is written.</sub>
</p>

---

## Table of contents

- [The problem](#the-problem)
- [How it's solved](#how-its-solved)
- [Tech stack](#tech-stack)
- [Architecture](#architecture)
- [Methodology highlights](#methodology-highlights)
- [How this repo is built](#how-this-repo-is-built)
- [Project status](#project-status)
- [Local setup](#local-setup)
- [About the channel](#about-the-channel)
- [License](#license)

---

## The problem

Threads gives creators just enough data to make confident-sounding, unfounded decisions.

- **No real analytics depth.** Threads' own Insights expose `views`, `likes`, `replies`, `reposts`
  and `quotes` — no impressions, no reach, no shares, no timezone breakdown. Creators are left
  estimating.
- **No topic-level insight.** Every post is judged in isolation. There's no built-in way to see
  which subjects, told which way, actually perform better across a channel's real history.
- **No statistically honest reporting.** A single breakout post drags a mean far above what a typical
  post looks like, and a 2-post "best hour" bucket gets reported with the same confidence as a
  50-post one.

## How it's solved

Three layers, built in that order — each grounded in cited methodology, not intuition.

| Layer | Status | What it does |
|---|---|---|
| **Statistics layer** | Live | Six intrinsic indices are specified and kept separate, never blended into one score. Four are live: popularity, engagement, share rate and conversation. Velocity has tested scoring functions that no endpoint or page uses yet; longevity is specified only. Longevity needs readings exactly 24 h and 72 h after posting, and velocity needs readings close together; metrics are re-read only while the collecting laptop is awake, so overnight gaps allow neither yet. Every group of posts (a topic, an hour, a time window) shows its median, its IQR (interquartile range: the range the middle 50% of posts fall in) and its number of posts (n), flagged when n is too small to interpret. Reach tiers (via the API) are measured against the channel's recent level (median of up to 20 prior posts), not an arbitrary fixed threshold. Group comparisons use a Brunner-Munzel permutation test (a rank test that does not assume both groups are equally spread) and report Cliff's delta, P(A > B) − P(A < B), with a 95% confidence interval; p-values are Holm-corrected across each family of comparisons (for topics: every topic × engagement, share rate and conversation), the intervals are not. Each topic is compared with the rest of the channel by the daily job after every clustering run; the landing page shows the engagement results, and the Topics page shows every test with its effect size, interval and corrected p, plus a glossary of every term it uses. Top-post tables rank only posts with at least the channel's 25th-percentile views, because a rate measured on few views swings too much to compare. |
| **NLP layer** | Live | Multilingual sentence embeddings (content mixes Vietnamese, French and English naturally, so no per-language tokenizer before embedding; topic keywords use a Vietnamese word segmenter) feed UMAP + HDBSCAN for unsupervised topic discovery, then Claude labels each discovered cluster in English. A Code-Mixing Index — a continuous score, not a boolean flag — measures how much a post actually switches languages. |
| **Knowledge base** | Next | The channel's own posts and the author's answers to follower questions, turned into a searchable knowledge base: hybrid keyword (BM25) + semantic retrieval with a reranker, evaluated against real follower questions (recall@k, MRR, nDCG) before anything — such as a Q&A assistant — is built on top of it. A frozen demo of these retrieval steps is already live as the RAG pipeline tab; it ranks source passages, writes no answer, and is not the knowledge base. |

## Tech stack

Shown as it actually stands today — nothing implied that isn't built yet.

| Layer | Technology | Status |
|---|---|---|
| Backend / API | FastAPI | Live |
| Package manager | uv (`pyproject.toml` + `uv.lock`) | Live |
| Threads API client | httpx (async) | Live |
| Validation | Pydantic v2 | Live |
| AI / LLM | Claude API (`claude-sonnet-5-5`, cluster labeling; `claude-haiku-5-5` for the RAG demo, precomputed: an English translation of every passage, a context sentence for every passage that is not a whole content unit (BM25 can search with it), a 0–3 relevance score for every question–passage pair, and the question rewrites the page can search instead of the question) | Live |
| Dashboard | Next.js 16 + Tailwind v4, hand-built HTML/CSS charts (SVG for the daily-views chart) + Plotly (3D topic map) | Live |
| Database | SQLite — one file, one writer; the knowledge base will live in it too | Live |
| Metric scoring | 6-index architecture: popularity/engagement/share rate/conversation live; velocity/longevity not live yet | Live (4 of 6) |
| Language ID | lingua-py + Code-Mixing Index | Live |
| NLP feature extraction | sentence-transformers, multilingual (bge-m3 / multilingual-e5-large) | Live |
| Topic discovery | UMAP + HDBSCAN (unsupervised clustering) | Live |
| Code quality | ruff (lint+format), mypy (strict), pytest, pre-commit | Live |
| Fixed-category classification | SVM-RBF + Logistic Regression (baseline ladder vs. the unsupervised clusters) | Research, not started |
| RAG pipeline demo | Computed once in advance: OpenAI `text-embedding-3-small` similarities (OpenAI API), `bge-reranker-v2-m3` cross-encoder scores (laptop GPU), Claude Haiku outputs (Anthropic API); ranked in the browser (BM25, RRF / weighted / DBSF fusion, reranking order, filters, MMR) in TypeScript; data file on private Vercel Blob | Live (first version) |
| Knowledge base retrieval | SQLite FTS5 (BM25) + dense embeddings + cross-encoder reranker | Next |

## Architecture

```
threads-ai-content/
├── src/
│   ├── api/            Threads Graph API client (auth, pagination, caching) — live
│   ├── models/          ContentUnit / InsightSnapshot domain models — live
│   ├── processing/       thread reconstruction (root + self-reply chains), text cleaning — live
│   ├── analysis/         metric scoring (4 of 6 indices live) + windowed statistics (median/IQR/n) — live
│   ├── nlp/              language ID, multilingual embeddings, UMAP+HDBSCAN clustering — live
│   ├── db/                SQLite schema (posts, content_units, insights_snapshots, topics, embeddings, cluster_runs) — live
│   ├── pipeline/           ingest, 4h snapshot cron, Windows↔WSL2 clustering bridge — live
│   ├── rag_demo/           RAG demo build: frozen content units, 7 chunkers, 10 questions, precomputed scores — live
│   ├── main.py             FastAPI entry point — live
│   └── dashboard/          Next.js app: landing page + Overview/Analytics/Topic Explorer/RAG pipeline — live
├── scripts/              jobs and reports; rag_demo_build.py checks, assembles and publishes the demo file — live
└── tests/                pytest suite, ruff + mypy strict clean
```

Data flow, end to end:

```
Threads Graph API  ──(4h cron)──>  SQLite  ──>  FastAPI  ──>  Next.js dashboard
        │                              │
        └── posts, replies,            └── NLP pipeline (WSL2: embeddings, UMAP, HDBSCAN)
            account daily views            re-clusters daily, Claude labels clusters

RAG demo: frozen content units ──(laptop, by hand)──> one demo file on private Blob
          ──> FastAPI GET /rag-demo/common ──> /rag-pipeline ranks in the browser
```

The batch ML pipeline (embeddings, clustering) runs as a separate job that writes to SQLite —
FastAPI only ever reads precomputed results, it never loads a transformer model per request.

## Methodology highlights

A few decisions this project treats as load-bearing, each recorded in
[`docs/decisions/`](docs/decisions/) (one file per decision) and
[`docs/claude/data-model.md`](docs/claude/data-model.md):

- **Median as the headline — no pooled ratio, no mean on screen.** A single windowed
  Σinteractions/Σviews ratio is dominated by whichever post got the most views, and a few breakout
  posts pull the mean up. Every rate leads with the median across posts, with the IQR and sample
  size (`n`) beside it; the API still returns the mean for analysis.
- **Six indices, never one blended score.** Popularity, engagement, share rate, conversation,
  velocity and longevity answer different questions and are never averaged together into a single
  "score."
- **Every heuristic constant is either derived from real data or explicitly labeled as an
  uncalibrated hypothesis** — no unlabeled magic numbers.
- **Clustering space chosen by experiment, not by theory.** HDBSCAN was tried on both the raw
  1024-D embedding space and the UMAP-reduced space; raw-embedding space degenerated (one cluster
  absorbing 82% of the data), UMAP space produced stable, balanced clusters — the empirical result
  overrode the original design assumption. Full numbers in `data-model.md`.
- **Code-mixing is a continuous score, not a boolean.** Following the code-switching NLP
  literature, document-level language ID on short text is unreliable and shouldn't gate downstream
  pipeline steps — the Code-Mixing Index quantifies *how much* a post mixes languages instead of
  classifying it into one.

## How this repo is built

Built with Claude Code as an AI pair programmer. The agents propose, review and test; the author
makes every decision. Every change passes the same gates a team would set.

- **Decisions are written down.** Since 2026-09-30, each architecture, methodology or metric
  decision is an ADR in [`docs/decisions/`](docs/decisions/) (written in Vietnamese): context,
  options considered, the reason, and when to revisit it. Earlier decisions are kept in a
  [legacy log](docs/decisions/legacy-log.md).
- **Decisions become machine checks.** Most ADRs add rules to a rule book
  ([`invariants.toml`](docs/decisions/invariants.toml)): for example, a phrase the decision
  retired, or a screenshot not retaken since the decision changed the page it shows. A checker
  scans the whole repo on every commit and in CI; one violation blocks the commit or fails the CI
  run.
- **Gates before every commit.** pre-commit runs ruff, mypy (strict), the rule-book checker and the
  fast pytest suite, plus ESLint and TypeScript checks when the dashboard changes. CI re-runs them
  on a clean machine for every pull request, including a full `next build`.
- **One branch, one pull request.** Each change lives on its own branch in a separate git worktree,
  is merged only after CI passes (a working rule; no branch protection yet), and lands as a merge
  commit. The main checkout stays on `main` because
  the scheduled jobs run from it.
- **AI agents behind a review gate.** Specialised subagents (code-reviewer, consistency-auditor,
  qa-tester, ux-reviewer with real screenshots at several widths and accessibility checks,
  copy-reviewer, researcher, promise-auditor), skills for repeatable workflows (`/checkpoint`,
  `/record-decision`, `/decision-sweep`, `/git-flow`), and MCP servers for cited sources (Hugging
  Face Hub, Context7 library docs). A git hook blocks any agent-made commit that touches logic
  unless code-reviewer reviewed exactly that content ([`review_gate.py`](scripts/review_gate.py),
  ADR-0015). The agent configuration itself stays private (ADR-0027).
- **Rules fixed before results.** Research question RQ-01 asked whether a topic's "higher or lower
  than the rest of the channel" conclusions survive re-running the clustering with a new random
  seed and thread order: 100 times on all 165 threads, and 100 times with 3% of them (5 threads)
  dropped. Its pass rule (hold in at least 75 of the 100 runs with threads dropped) was fixed
  before the run.
  No conclusion passed: none was significant even on the original run, and the result is reported
  as is
  ([`RQ-01`](docs/rq/RQ-01-seed-stability.md)).

## Project status

**Live:** Threads API client, NLP topic-discovery pipeline, 4 of the 6 metric indices, windowed
statistics, and a four-tab dashboard (Overview, Analytics, Topic Explorer, and RAG pipeline — a
first version of a retrieval demo that ranks source passages and writes no answer) plus this
landing page, all running against real production data (full test suite passing, ruff + mypy
strict clean).

**Next — deliberately narrow scope ("less is more"):**
1. Deeper NLP analysis written up as explicit research questions (cluster stability, embedding
   model comparison, code-mixing vs. engagement, a supervised classifier baseline ladder).
2. A continuously updated knowledge base with measured retrieval quality.
3. Only once that knowledge base passes its quality gate: a Q&A assistant grounded in it, and a
   brand landing page for the channel.

<!-- consistency: allow ADR0001-generation ADR0001-carousel ADR0001-image-gen -->
Voice-matched post generation and carousel image generation were considered and deliberately
dropped to keep the project focused.

## Local setup

```bash
# Backend (Python 3.12 via uv)
pip install --user uv
uv sync
uv run pre-commit install          # commit gates: lint, types, consistency, fast tests
cp .env.example .env               # fill in THREADS_* and ANTHROPIC_API_KEY
uv run pytest -q                   # full test suite (a few minutes)
uv run uvicorn src.main:app --reload --port 8000

# Dashboard (Next.js)
cd src/dashboard
npm install
npm run dev                        # http://localhost:3000
```

Locally, the dashboard reads real data from the FastAPI backend above, so both must be running. The
public site runs the same read-only API on Vercel, reading a copy of the database that the author's
laptop uploads after each scheduled job (4-hourly collection, daily NLP run).

## About the channel

Built by Thy ([@thydilammuon](https://www.threads.net/@thydilammuon)), a Vietnamese creator living
and working in France who posts about *alternance*, job hunting, and everyday life as an expat.
This project started as a way to actually understand her own channel — not vanity metrics, but a
rigorous look at what her real posts do — and grew into the full statistics + NLP case study
described above.

## License

This repository is public for viewing only. All rights are reserved: no part of it may be used,
copied, modified, redistributed or sold without the author's prior written permission. The full
terms, and the third-party components that keep their own licenses, are in [LICENSE](LICENSE).
This is not open-source software, and external contributions are not accepted. For licensing
enquiries: thydilammuon@gmail.com.

Built as a portfolio piece demonstrating applied NLP/ML engineering on real production data.

Not affiliated with Meta. Threads is a trademark of Meta Platforms, Inc. The repository keeps its
working slug `threads-ai-content`.
