/**
 * Cycle Search Worker
 * Runs one part of the cycle search outside the UI thread
 */

import { assetURL } from '@/shared/asset-url';
import { loadCombatTables } from '../build/data';
import { optimizeCycles } from './optimizer';
import type { CombatOptions } from '../model';
import type { LiveCombatInput } from '../build/live-build';
import type { CombatBuildExample } from '../build/build';

self.onmessage = async (
  event: MessageEvent<{
    base: string;
    options: CombatOptions;
    input: LiveCombatInput;
    partition?: { index: number; count: number };
  }>,
) => {
  try {
    const read = async (path: string) => {
      const response = await fetch(new URL(assetURL(path), event.data.base));
      if (!response.ok) throw new Error(`${path}: ${response.status}`);

      return response.json();
    };

    if (!event.data.input) throw new Error('화면의 파티 설정이 전달되지 않았습니다.');

    const tables = await loadCombatTables(
      (name) => read(`data/${name}.json`),
      event.data.input.actors.map((actor) => actor.id),
    );
    const input = event.data.input;
    const example: CombatBuildExample = {
      potentialPreset: '',
      durationSeconds: 180,
      notes: 'concertoMinimum',
      badgeOptions: input.badgeOptions,
      characters: input.actors.map((actor) => ({ id: actor.id, limitBreak: actor.limitBreak })),
      records: input.records,
      concertos: [],
      live: input,
    };

    const result = optimizeCycles(
      example,
      tables,
      event.data.options,
      (done, total) => self.postMessage({ type: 'progress', done, total }),
      event.data.partition,
    );

    self.postMessage({ type: 'result', result });
  } catch (error) {
    self.postMessage({
      type: 'error',
      message: error instanceof Error ? error.message : String(error),
    });
  }
};
