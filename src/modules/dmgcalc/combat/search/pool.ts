/**
 * Search Worker Pool
 * Splits the cycle search over several workers
 */

import { mergeCycleSearchResults } from './results';
import type { CycleSearchResult } from './optimizer';
import { MAX_SEARCH_WORKERS } from './limits';

/**
 * Get the number of workers for this device
 */
export function searchWorkerCount(cores: number, local = false): number {
  if (local) return MAX_SEARCH_WORKERS;
  return Number.isFinite(cores) && cores >= 6 ? 4 : 2;
}

/**
 * Start the workers and merge their results
 */
export function startCycleSearchPool(
  factory: () => Worker,
  count: number,
  payload: unknown,
  callbacks: {
    progress: (done: number, total: number) => void;
    result: (result: CycleSearchResult) => void;
    error: (message: string) => void;
  },
): { cancel: () => void } {
  if (!Number.isInteger(count) || count < 1 || count > MAX_SEARCH_WORKERS) {
    throw new Error('Invalid worker count');
  }
  const workers: Worker[] = [];
  const progress = Array.from({ length: count }, () => ({ done: 0, total: 0 }));
  const results: CycleSearchResult[] = [];
  let closed = false;
  let completed = 0;
  const cancel = () => {
    closed = true;
    for (const worker of workers) {
      worker.terminate();
    }
  };
  const fail = (message: string) => {
    if (closed) return;
    cancel();
    callbacks.error(message);
  };

  try {
    for (let index = 0; index < count; index++) {
      const worker = factory();

      workers.push(worker);
      worker.onmessage = (event) => {
        if (closed) return;
        const data = event.data;
        if (data.type === 'progress') {
          progress[index] = { done: data.done, total: data.total };
          callbacks.progress(
            progress.reduce((sum, row) => sum + row.done, 0),
            progress.every((row) => row.total > 0)
              ? progress.reduce((sum, row) => sum + row.total, 0)
              : 0,
          );
        } else if (data.type === 'result') {
          if (results[index]) return;
          results[index] = data.result;
          completed++;
          worker.terminate();

          if (completed === count) {
            try {
              const result = mergeCycleSearchResults(results);
              cancel();
              callbacks.result(result);
            } catch (error) {
              fail(String(error));
            }
          }
        } else {
          fail(data.message || '계산 작업 오류');
        }
      };
      worker.onerror = (event) => fail(event.message || '계산 작업 오류');
      worker.postMessage({ ...(payload as object), partition: { index, count } });
    }
  } catch (error) {
    fail(error instanceof Error ? error.message : String(error));
  }

  return { cancel };
}
