// Testele planificatorului (etapa 3), separate de `npm test`: pornesc solverul într-un container, deci au nevoie
// de Docker (nu și de baza de date).
// Rulare: npm run test:planner

import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['tests/planner/**/*.plantest.ts'],
    testTimeout: 120_000,
    hookTimeout: 600_000, // prima construire a imaginii descarcă solverul
    maxConcurrency: 4,
  },
});
