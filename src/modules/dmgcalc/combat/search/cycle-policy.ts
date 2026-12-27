/**
 * Cycle Policy
 * Picks the next cast for one way of playing the party
 */

import { normalAttackPending } from '../engine/action-status';
import { combatBuffCount } from '../effects/buffs';
import { CHARACTER } from '../common/ids';
import type { CombatPolicy } from './policy-search';
import type { CombatRuntimeState } from '../engine/runtime';

// =============================================================================
// TYPES
// =============================================================================

/**
 * One way of playing the party. Hold values are the longest time in seconds a
 * ready cast waits for the skill it should line up with.
 */
export interface CyclePolicy {
  /** First support's skill waits for the main skill. */
  hotaruHold: number;
  /** Second support's skill waits for the main skill. */
  tiliaHold: number;
  ultimateHold: number;
  /** Main skill waits for a support skill. */
  mainHold: number;
  supportsFirst: boolean;
  longSkillHold?: boolean;
  transform?: 'tank' | 'cannon';
  normalCancelEvery?: number;
  completeAttackEvents?: boolean;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const TRANSFORM_LABELS = {
  tank: '탱크',
  cannon: '기관포',
} as const;
const FPS = 60;

/**
 * Nothing waits any more this close to the end of a 180-second battle.
 */
const LAST_HOLD_SECONDS = 172;

/**
 * Seina does not delay her skill once this record buff is fully stacked.
 */
const SKY_RECORD = { buff: 4039130, stacks: 3 } as const;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Priority list of casts under one policy, evaluated whenever a cast is legal.
 */
export function makeCyclePolicy(
  config: CyclePolicy,
  main: string,
  supports: string[],
): CombatPolicy<CombatRuntimeState> {
  const mainSkill = `${main}:skill`;
  const forms = { tank: `${main}:skill-tank`, cannon: `${main}:skill-cannon` };

  const cooldownLeft = (state: CombatRuntimeState, skill: string, time: number) =>
    Math.max(0, (state.ready[skill] ?? 0) / FPS - time);

  function shouldHold(state: CombatRuntimeState, legal: string[], time: number) {
    const mainReady = legal.some((id) => id.startsWith(mainSkill))
      ? 0
      : cooldownLeft(state, mainSkill, time);
    const waitsForMain = (maximum: number) => mainReady > 0 && mainReady <= maximum;

    return (id: string): boolean => {
      if (time > LAST_HOLD_SECONDS) return false;
      if (id === `${supports[0]}:skill`) return waitsForMain(config.hotaruHold);
      if (id === `${supports[1]}:skill`) return waitsForMain(config.tiliaHold);
      if (isUltimate(id)) return waitsForMain(config.ultimateHold);
      if (id !== mainSkill || !config.mainHold) return false;

      if (
        main === String(CHARACTER.seina) &&
        combatBuffCount(state.buffs, main, SKY_RECORD.buff, time) >= SKY_RECORD.stacks
      ) {
        return false;
      }

      const supportReady = Math.min(
        ...supports.map((actor) => cooldownLeft(state, `${actor}:skill`, time)),
      );

      return supportReady > 0 && supportReady <= config.mainHold;
    };
  }

  function mainPriority(allowed: string[]): string[] {
    const matchesHold = (id: string) =>
      Number(id.endsWith('-hold') === Boolean(config.longSkillHold));
    const others = allowed
      .filter((id) => id.startsWith(`${main}:`))
      .sort((a, b) => matchesHold(b) - matchesHold(a));

    return [
      ...new Set([
        `${main}:extra`,
        `${main}:ultimate:rapier`,
        `${main}:ultimate:claymore`,
        `${main}:ultimate`,
        mainSkill,
        ...others,
      ]),
    ];
  }

  return {
    name: policyName(config),

    choose(state, legal, time) {
      const holds = shouldHold(state, legal, time);
      const allowed = legal.filter(
        (id) => !normalAttackPending(state, id.split(':')[0]!) && !holds(id),
      );
      const supportCasts = supports.flatMap((actor) =>
        allowed.filter((id) => id.startsWith(`${actor}:`)),
      );
      const skills = supportCasts.filter((id) => !isUltimate(id));
      const ultimates = supportCasts.filter(isUltimate);
      const mainCasts = mainPriority(allowed);
      const priority = config.supportsFirst
        ? [...[...skills].reverse(), ...[...ultimates].reverse(), ...mainCasts]
        : [...mainCasts, ...ultimates, ...skills];

      const otherForm = config.transform && forms[config.transform === 'tank' ? 'cannon' : 'tank'];

      return priority.find((id) => allowed.includes(id) && id !== otherForm) ?? null;
    },
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Description shown for a policy
 */
function policyName(config: CyclePolicy): string {
  const parts = [
    `지원 대기 ${config.hotaruHold}/${config.tiliaHold}초`,
    `궁 대기 ${config.ultimateHold}초`,
    `메인 대기 ${config.mainHold}초`,
  ];

  if (config.completeAttackEvents) {
    parts.push('타격 후 전환');
  }
  if (config.longSkillHold) {
    parts.push('길게 유지');
  }
  if (config.transform) {
    parts.push(`${TRANSFORM_LABELS[config.transform]} 변신`);
  }
  if (config.normalCancelEvery) {
    parts.push(`평타 ${config.normalCancelEvery}동작 후 회피 캔슬`);
  }

  return parts.join(' · ');
}

/**
 * Whether an action is an ultimate
 */
function isUltimate(id: string) {
  return id.includes('ultimate');
}
