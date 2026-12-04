import { solve } from './solver.mjs';

self.addEventListener('message', ({ data }) => {
  try {
    self.postMessage({ result: solve(data) });
  } catch (error) {
    self.postMessage({ error: error.message });
  }
});
