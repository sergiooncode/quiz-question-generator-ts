# quiz-question-generator-ts

Generates multiple-choice geography quiz questions with an LLM, scores them with an LLM judge, and stores them in Postgres. The goal is a 1000+ question book, so the project also covers deciding which questions are good enough to publish.

## What's in here

- **CLI** (`backend/apps/cli`): generate, judge and export questions.
- **API** (`backend/apps/api`): Koa REST API for listing, generating and reviewing questions, plus stats.
- **Frontend** (`frontend/`): Vue app with a question list and a dashboard.
- **Libraries** (`backend/libs`):
  - `llm`: question generator and judge (OpenAI).
  - `db`: Prisma client and schema.
  - `qualification`: deterministic checks for whether a question is publishable (see [QUALIFICATION.md](QUALIFICATION.md)).

## Getting started

```bash
cp .env.example .env        # add OPENAI_API_KEY (required by the LLM client)
make up                     # start Postgres, API, frontend
make db-migrate-deploy      # apply migrations
make quiz ARGS="generate-question --count 5 --save-to-db --judge"
```

See [COMMANDS.md](COMMANDS.md) for all Make targets and [PRISMA.md](PRISMA.md) for database workflow.

## Development

```bash
npm ci
npm run db:generate   # generate the Prisma client
npm run type-check
npm test              # Vitest; no database or API key needed

cd frontend && npm ci && npm test   # frontend tests (Vitest + Vue Test Utils)
```

Tests mock the LLM and database. CI ([.github/workflows/ci.yml](.github/workflows/ci.yml)) runs type-check and tests on every push and pull request.

## Qualification roadmap

Not every generated question belongs in the book. Qualification is a funnel, cheapest stage first; the full design is in [QUALIFICATION.md](QUALIFICATION.md).

**Stage 0: mechanical gates (done).** `runMechanicalGates` in [backend/libs/qualification](backend/libs/qualification/src/mechanical-gates.ts) is a pure function with no LLM and no database. It checks that a question has text, an explanation and at least one source, exactly four non-empty and distinct options, consistent `a)`/`b)`/`c)`/`d)` labels if any are used, and a `correct_option` that is a/b/c/d and points to a real option. It reports every failure in one pass.

**Stage 2: judge hard-fails (done).** [`decideQualification`](backend/libs/qualification/src/qualification-decision.ts) combines Stage 0 with the latest judge review. Invalid, off-topic or style-violating questions are rejected; questions with factual concerns wait for Stage 3.

**Running it:** the `qualify` command applies Stages 0–2 to the bank and records each outcome in `QuestionQualification`. Reruns are idempotent: a row is written only when a question's outcome changes. Published questions are never touched.

```bash
npm run quiz -- qualify --dry-run          # report what would change
npm run quiz -- qualify                    # record outcomes
npm run quiz -- qualify --status REJECTED --topic "African rivers"
```

**Coming next:**

| Stage | What it does |
| ----- | ------------ |
| 0 (remaining) | Near-duplicate detection across the question bank |
| 1 | Judge review for every question, so none is left unreviewed. Unreviewed questions stay CANDIDATE. |
| 3 | Independent LLM fact-check, only for questions the judge flagged |
| 4 | Balance the whole set: answer position (~25% each of a/b/c/d), difficulty (250 per band), topic spread, and no repeated facts |

## Quality analytics API

Read-only endpoints behind the quality charts (Epic 6). Status and funnel stage are computed live from the qualification rules, so they work before `qualify` has been run.

| Endpoint | Returns |
| -------- | ------- |
| `GET /api/analytics/band-matrix` | Target band × judged band counts (judged includes `UNREVIEWED`) |
| `GET /api/analytics/funnel` | Questions entering and stopping at each stage: `stage0`, `review`, `stage2`, `fact_check`, `qualified` |
| `GET /api/analytics/topic-band` | Topic × judged band counts |
| `GET /api/analytics/judge-scores` | Count of each AK/CL/OD/TS score (1–5) per judged band |
| `GET /api/analytics/length-bias` | Where the correct answer's length falls among the options (longest, middle, shortest), overall and per judged band, with flagged counts |
| `GET /api/analytics/questions` | The questions behind any bar or cell |

All accept `band` (judged), `targetBand` (the band requested at generation; use it where unreviewed questions must stay in, as in the funnel), `topic`, `status` (`pending`, `qualified`, `rejected`), `from` and `to`. The `questions` drill-down also accepts `judgedBand`, `stoppedAt`, `scoreDimension` with `score`, and `lengthFlagged`.

## Configuration

| Variable | Purpose |
| -------- | ------- |
| `DATABASE_URL` | Postgres connection string |
| `OPENAI_API_KEY` | Required for generating and judging |
| `LLM_MODEL` / `LLM_JUDGE_MODEL` | Override the generator (`gpt-4.1-mini`) and judge (`gpt-4.1`) models |
| `BRAINTRUST_API_KEY` | Optional; enables tracing |

## License

Licensed under the [MIT License](LICENSE).
