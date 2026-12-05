import { defineConfig } from 'vitest/config';

// Backend tests only. The frontend has its own Vitest setup in frontend/.
export default defineConfig({
  test: {
    include: ['backend/**/*.test.ts'],
  },
});
