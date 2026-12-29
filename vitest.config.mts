import { defineConfig } from 'vitest/config';

// resolves the @gitroom/* aliases of tsconfig.base.json in specs
export default defineConfig({
  resolve: { tsconfigPaths: true },
});
