/**
 * Cycle Search
 * Compares the cycle configurations and returns the best ones
 */

import type { CombatBuildExample } from '../build/build';
import { cycleConfigurations } from './cycle-configurations';
import { makeCyclePolicy, type CyclePolicy } from './cycle-policy';
import { createCombatModel, type CombatOptions, type CombatTables } from '../model';
import type { LiveCombatInput } from '../build/live-build';
import { withNormalDodgeCancel } from './normal-cancel';
import { evaluateCombatPolicies } from './policy-search';
import { DEFAULT_COMBAT_SEED } from '../common/random';
import {
  createCombatRuntime,
  type CombatActionLog,
  type CombatRuntimeState,
} from '../engine/runtime';
import { MAX_SEARCH_WORKERS } from './limits';
export { makeCyclePolicy, type CyclePolicy } from './cycle-policy';

// =============================================================================
// TYPES
// =============================================================================

export interface CycleCast {
  time: number;
  action: string;
  sp: number;
  requiredSp: number;
}

export interface CycleCandidate {
  name: string;
  policy: CyclePolicy;
  damage: number;
  damageScore: number;
  improvement: number;
  casts: CycleCast[];
  counts: Record<string, number>;
  bossLevel: number;
  sp: CombatRuntimeState['sp']['ledger']['pools'];
  actions: CombatActionLog[];
  strategyIndex: number;
}

export interface CycleSearchResult {
  input?: LiveCombatInput;
  candidates: CycleCandidate[];
  baseline: number;
  tested: number;
  duration: number;
  switchRate: number;
  options: CombatOptions;
  assumptions: string[];
  notes: Record<number, number>;
  buildRank: number;
  technical: { once: number; maximum: number; description: string };
}

type CombatProfile = ReturnType<typeof createCombatModel>;

type PolicyResult = ReturnType<typeof evaluateCombatPolicies<CombatRuntimeState>>[number];

interface IndexedPolicy {
  config: CyclePolicy;
  index: number;
}

interface EvaluatedPolicy extends IndexedPolicy {
  result: PolicyResult;
}

type SearchProgress = (done: number, total: number) => void;

// =============================================================================
// CONSTANTS
// =============================================================================

const FPS = 60;
const MAX_CANDIDATES = 5;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Bounded, reproducible policy search, not a claim of a global optimum.
 * Every candidate is replayed for the whole 180 seconds at the client logic rate.
 */
export function optimizeCycles(
  example: CombatBuildExample,
  tables: CombatTables,
  options: CombatOptions,
  progress?: SearchProgress,
  partition = { index: 0, count: 1 },
): CycleSearchResult {
  assertPartition(partition);
  const profile = createCombatModel(example, tables, options);
  const search = createCycleSearch(profile, example.durationSeconds);
  const configurations = cycleConfigurations(
    profile.scenario.actions,
    search.main,
    options.searchDepth === 'deep',
  );
  const assigned = configurations
    .map((config, index) => ({ config, index }))
    .filter(({ index }) => index % partition.count === partition.index);

  const results = search.evaluate(assigned, progress);
  const baseline =
    results.find((row) => row.index === 0)?.result.damageScore ??
    search.evaluateOne(configurations[0]!).damageScore;

  return {
    candidates: bestResults(results).map((entry) => search.replay(entry, baseline)),
    baseline,
    tested: assigned.length,
    duration: example.durationSeconds,
    switchRate: profile.boss.switchRate,
    options,
    input: example.live,
    notes: profile.build.notes,
    buildRank: profile.build.rank,
    technical: technicalScore(tables, options.boss),
    assumptions: describeAssumptions(profile, example, options),
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Check the part of the search assigned to a worker
 */
function assertPartition({ index, count }: { index: number; count: number }): void {
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > MAX_SEARCH_WORKERS ||
    !Number.isInteger(index) ||
    index < 0 ||
    index >= count
  ) {
    throw new Error('Invalid search partition');
  }
}

/**
 * Create the functions that evaluate and replay policies
 */
function createCycleSearch({ scenario, boss }: CombatProfile, durationSeconds: number) {
  const main = scenario.actors.find((actor) => actor.main)!.id;
  const supports = scenario.actors.filter((actor) => !actor.main).map((actor) => actor.id);
  const policyFor = (config: CyclePolicy) => makeCyclePolicy(config, main, supports);

  const modelFor = (config: CyclePolicy, recordActions = false) =>
    createCombatRuntime({
      ...(config.normalCancelEvery
        ? withNormalDodgeCancel(scenario, config.normalCancelEvery)
        : scenario),
      recordActions,
      completeAttackEvents: config.completeAttackEvents,
    });

  const evaluateOne = (config: CyclePolicy): PolicyResult =>
    evaluateCombatPolicies(
      modelFor(config),
      [policyFor(config)],
      durationSeconds,
      FPS,
      boss.switchRate,
      1,
    )[0]!;

  function evaluate(assigned: IndexedPolicy[], progress?: SearchProgress): EvaluatedPolicy[] {
    progress?.(0, assigned.length);

    return assigned.map((entry, completed) => {
      const result = evaluateOne(entry.config);
      progress?.(completed + 1, assigned.length);

      return { ...entry, result };
    });
  }

  /** Replay a selected policy to attach actual SP immediately before each cast.
   * This is also a second legality check, not a generated timeline. */
  function replay({ config, index, result }: EvaluatedPolicy, baseline: number): CycleCandidate {
    const model = modelFor(config, true);
    let state = model.initial();
    const casts: CycleCast[] = [];

    for (const cast of result.trace) {
      state = model.advance(state, cast.time).state;
      const action = scenario.actions.find((candidate) => candidate.id === cast.action)!;

      casts.push({
        ...cast,
        sp: state.sp.ledger.pools[action.actor]!.value / 10000,
        requiredSp: action.spCost / 10000,
      });
      state = model.cast(state, cast.action, cast.time).state;
    }

    state = model.advance(state, durationSeconds).state;
    if (Math.abs(state.damage - result.damage) > 0.01) {
      throw new Error('Cycle replay disagrees with search');
    }

    return {
      name: result.name,
      policy: config,
      damage: result.damage,
      damageScore: result.damageScore,
      improvement: result.damageScore - baseline,
      casts,
      counts: state.counts,
      bossLevel: state.boss!.level,
      sp: state.sp.ledger.pools,
      actions: (state.actionLog ?? []).map((row) => ({
        ...row,
        end: Math.min(row.end, durationSeconds),
        endReason: row.endReason ?? 'battle-end',
      })),
      strategyIndex: index,
    };
  }

  return { main, evaluate, evaluateOne, replay };
}

/**
 * Highest damage first, listing policies with identical play only once.
 */
function bestResults(results: EvaluatedPolicy[]): EvaluatedPolicy[] {
  const unique = new Map<string, EvaluatedPolicy>();
  for (const entry of [...results].sort(
    (a, b) => b.result.damage - a.result.damage || a.index - b.index,
  )) {
    const key = JSON.stringify([entry.result.trace, entry.result.damage]);
    if (!unique.has(key)) {
      unique.set(key, entry);
    }
    if (unique.size === MAX_CANDIDATES) break;
  }

  return [...unique.values()];
}

/**
 * Read the technical score of the boss
 */
function technicalScore(
  { bossTables }: CombatTables,
  boss: number,
): CycleSearchResult['technical'] {
  const { OnceScore, MaxLimit, Desc } =
    bossTables.technical[bossTables.levels[boss].NonDamageScoreGet];
  return {
    once: OnceScore,
    maximum: MaxLimit,
    description: String(bossTables.technicalText[Desc] ?? Desc)
      .replace(/<[^>]*>/g, '')
      .replaceAll('&Param1&', String(OnceScore))
      .replaceAll('&Param2&', String(Math.floor(MaxLimit / OnceScore)))
      .replaceAll('&Param3&', String(MaxLimit)),
  };
}

/**
 * Conditions of the calculation, listed below the result.
 */
function describeAssumptions(
  { build, scenario }: CombatProfile,
  { live }: CombatBuildExample,
  options: CombatOptions,
): string[] {
  const lines = [
    `캐릭터 레벨 ${build.assumedActorLevels.join(' / ')} · 스킬 레벨 ${build.assumedSkillLevels.join(' / ')}`,
    '돌파 능력치 노드: 모두 활성',
  ];

  if (live) {
    const records = live.records.map(({ id, level, limitBreak }) =>
      id ? `${id} Lv.${level} 돌파 ${limitBreak}` : '빈 슬롯',
    );
    const concertos = Object.entries(build.actors[0]!.context.concertos).map(
      ([id, level]) => `${id} Lv.${level}`,
    );
    lines.push(
      '입력값: 현재 파티·잠재력·소리·배지·레코드',
      `레코드 ${records.join(' / ')}`,
      `활성 협주 ${concertos.join(' / ') || '없음'}`,
    );
  } else {
    lines.push(
      '레코드 Lv81 / 돌파 511111 · 협주 555331',
      '음표는 협주 최소치 · 배지 옵션 없음 · 프리셋은 제공된 코드 사용',
    );
  }

  lines.push('대상: 보스 1명, 명중 유지 · 이동·피격 손실 제외');
  if (scenario.actors.some((actor) => actor.main && actor.id === '110')) {
    lines.push('분신: 시작 능력치 복사 · 버프·수명·명령 공격·흡수·소멸 피해 반영');
  }

  if (scenario.actors.some((actor) => actor.id === '133')) {
    lines.push(
      '회전 무기: 보스 접촉 유지, 재타격 간격 반영',
      '곡선 유도탄: 비행 종료 후 첫 타격에 명중',
    );
  }

  lines.push(
    '치명타: 확률 평균 · 시간: 초당 60프레임, 연출 정지 제외',
    '회피 캔슬: 평타 1~4동작 후 비교 · 취소 가능 구간·충전·쿨타임 반영 · 이동 캔슬 제외',
    `확률 효과: 고정 난수 시드 ${options.randomSeed ?? DEFAULT_COMBAT_SEED}로 1회 계산`,
    '기술 점수: 성공 횟수 직접 입력 · 결과: 탐색한 조합 중 최고 점수',
    '예측값이며 실전과 차이가 날 수 있습니다.',
  );

  return lines;
}
