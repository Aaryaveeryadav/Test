// Loads the TS solver via node's type stripping for validators that run as .mjs
// NOTE: relative to scripts/eval/, the repo root is ../../ (one ../ lands in scripts/).
export async function loadSolver() {
  return import('../../src/lib/math-solver.ts')
}
