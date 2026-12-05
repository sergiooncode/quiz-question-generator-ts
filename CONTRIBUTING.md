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

## Frontend styling

The frontend uses Tailwind CSS v4 (through `@tailwindcss/vite`). Style components with utility classes in the template, not scoped `<style>` blocks.

- **Colours** come from the theme tokens in `frontend/src/style.css`: `surface`, `fg`, `muted`, `line`, `accent`, `accent-hover`, `success`, `danger`. Use them (`bg-surface`, `text-muted`, `border-line`, `fill-accent`) instead of Tailwind's palette, so light and dark mode stay consistent.
- **Shared patterns** live in `@layer components` in the same file: `.btn`, `.btn-secondary`, `.field`. Add one only when a pattern repeats across components.
- **Charts** are SVG, so use `fill-*` and `stroke-*` utilities. State classes such as `selected` or `hit` stay on chart elements as hooks for tests.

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
