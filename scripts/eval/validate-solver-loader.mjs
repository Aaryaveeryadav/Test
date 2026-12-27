// Loads the TS solver via node's type stripping for validators that run as .mjs
export async function loadSolver() {
  return import('../src/lib/math-solver.ts')
}
