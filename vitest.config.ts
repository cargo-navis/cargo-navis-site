/// <reference types="vitest/config" />
// Unit tests (tests/*.test.ts) run through Astro's Vite config, so site modules that import images or `astro:*` load
// as they do in the build. tests/build/ checks the built .vercel/output and runs after a build (npm run test:build).
import { getViteConfig } from 'astro/config';

export default getViteConfig({
  test: {
    include: process.env.TEST_BUILD ? ['tests/build/**/*.test.ts'] : ['tests/*.test.ts'],
  },
});
