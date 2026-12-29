import { TokenRejected } from './homeAssistant.js';

const HOUR = 3_600_000;
const RETRY = 5 * 60_000;
const DUMMY = 'replace-me';

/** Keeps the last result. Call tick() regularly: it decides itself whether to load. */
export function createLoader({ load, readToken, now = Date.now, log = console.log }) {
  let data = null, loadedAt = null, problem = 'loading';
  let nextTry = 0, rejected = null, running = null;

  async function run(token) {
    try {
      data = await load(token);
      loadedAt = now();
      nextTry = loadedAt + HOUR;
      rejected = null;
      if (problem) log('Data loaded');
      problem = null;
    } catch (error) {
      rejected = error instanceof TokenRejected ? token : null;
      problem = rejected ? 'token-rejected' : 'unreachable';
      nextTry = now() + RETRY;
      log(`Loading failed: ${error.message}`);
    }
  }

  return {
    state: () => ({ data, loadedAt, problem }),
    async tick() {
      if (running) return running;
      const token = readToken().trim();
      if (!token || token === DUMMY) {
        problem = 'token-missing';
        return;
      }
      if (token === rejected) return;
      if (rejected === null && problem !== 'token-missing' && now() < nextTry) return;
      running = run(token).finally(() => { running = null; });
      return running;
    },
  };
}
