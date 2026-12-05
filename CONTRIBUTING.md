# Contributing

## Running the tests

```bash
npm ci
npm run db:generate   # generate the Prisma client
npm run type-check
npm test              # unit tests; no database or API key needed
npm run test:mutation # optional locally; runs in CI on pull requests

# Frontend
cd frontend
npm ci
npm run build         # type-checks with vue-tsc
npm test
```

## Frontend dependencies in Docker

The `frontend` container installs `node_modules` when its image is built and only mounts `src/`, `index.html` and `vite.config.ts`. After adding or upgrading a frontend dependency, rebuild and recreate it, or Vite reports `Failed to resolve import`:

```bash
docker compose up -d --build --force-recreate frontend
```

## Pull requests

- Keep PRs small and focused on one change.
- Add or update tests for behaviour you change.
- CI must pass: type-check and tests on every push, plus mutation testing on pull requests.
- Never commit `.env`, `.env.local` or API keys.
