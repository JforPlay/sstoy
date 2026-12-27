/**
 * Combat Model: Actions
 * Creates the actions that each party member can perform
 */

import { ACTION_FLAG } from '../common/ids';
import type { CombatAction } from '../engine/runtime';
import type { SupportCombatAction } from '../characters/adapter';
import {
  chainCombatCombos,
  compileCombo,
  type CombatTimelineEvent,
  type CompiledCombo,
} from '../engine/timeline';
import type { CombatModel } from './model';
import type { CombatTables } from './types';

// =============================================================================
// TYPES
// =============================================================================

type ComboPart = { combo: CompiledCombo; until?: number };

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Combat action with the cost, cooldown and charges of its skill row.
 */
export function createAction(
  tables: CombatTables,
  id: string,
  skill: number,
  combo: CompiledCombo,
  flag: number,
  extra: Partial<CombatAction> = {},
): CombatAction {
  const row = tables.skills[skill];
  if (!row) throw new Error(`Missing skill ${skill}`);

  return {
    id,
    actor: id.split(':')[0]!,
    combo,
    flag,
    cooldown: (row.SkillCD ?? 0) / 10000,
    cooldownTiming: 'start',
    spCost: row.UltraEnergy ?? 0,
    charges: row.SectionAmount || 1,
    useInterval: (row.UseInterval ?? 0) / 10000,
    skillKey: String(skill),
    spBudget: row.GetEnergyLimit || null,
    ...extra,
  };
}

/**
 * Every action the party can perform.
 */
export function createPartyActions(model: CombatModel): CombatAction[] {
  return [
    ...model.characters.members.flatMap((character) => character.actions()),
    ...Object.entries(model.adapters).flatMap(([actor, adapter]) =>
      adapter
        .actions(model.options.cinematics)
        .map((action) => adapterAction(model, actor, action)),
    ),
  ];
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Create an action from the character rules
 */
function adapterAction(
  model: CombatModel,
  actor: string,
  action: SupportCombatAction,
): CombatAction {
  let combo = model.getCombo(Number(actor), action.tag, 0, 1, undefined, action.group);

  if (action.chain) {
    combo = chainedCombo(model, actor, action.chain);
  }
  if (action.reload) {
    combo = reloadCombo(model, actor, action.reloadIndex);
  }

  if (
    action.loopSeconds !== undefined ||
    action.loopCount !== undefined ||
    action.loopBodySeconds !== undefined
  ) {
    combo = loopedCombo(model, actor, action, combo);
  } else if (combo.loop && !action.scriptedLoop) {
    throw new Error(`Native loop ${actor}/${action.kind} needs its script completion condition`);
  }

  const extra: Partial<CombatAction> = {
    cooldownTiming: action.cooldownTiming ?? 'start',
    automatic: action.automatic,
  };

  // Only fields the adapter sets replace the values of the skill row.
  if (action.charges !== undefined) {
    extra.charges = action.charges;
  }
  if (action.spCost !== undefined) {
    extra.spCost = action.spCost;
  }
  if (action.cooldownKey !== undefined) {
    extra.cooldownKey = `${actor}:${action.cooldownKey}`;
  }
  if (action.cooldown !== undefined) {
    extra.cooldown = action.cooldown;
  }
  if (action.spBudget !== undefined) {
    extra.spBudget = action.spBudget;
  }

  return createAction(
    model.tables,
    `${actor}:${action.kind}`,
    action.skill,
    combo,
    action.flag ?? defaultFlag(action),
    extra,
  );
}

/**
 * Get the action type used for cancel rules
 */
function defaultFlag(action: SupportCombatAction): number {
  if (action.kind === 'ultimate') return ACTION_FLAG.ultimate;
  if (action.normal) return ACTION_FLAG.normal;

  return action.automatic ? ACTION_FLAG.automatic : ACTION_FLAG.skill;
}

/**
 * Round a time up to whole frames
 */
function wholeFrames(seconds: number, fps: number) {
  return Math.ceil(seconds * fps) / fps;
}

/**
 * Repeat a combo until the given time is filled, cutting off the last round.
 */
function repeatFor(combo: CompiledCombo, seconds: number): ComboPart[] {
  const parts: ComboPart[] = [];
  let remaining = seconds;

  while (remaining > 1e-9) {
    const until = Math.min(remaining, combo.duration);
    parts.push({ combo, until });
    remaining -= until;
  }

  return parts;
}

/**
 * Join the stages of a multi-stage skill
 */
function chainedCombo(
  model: CombatModel,
  actor: string,
  chain: NonNullable<SupportCombatAction['chain']>,
) {
  const enterEvent = (name: string): CombatTimelineEvent => ({
    skinId: Number(actor) * 100 + 1,
    index: -1,
    type: 0,
    name,
    tag: '',
    hitDamageId: 0,
    startSeconds: 0,
    endSeconds: 0,
    damageDetectIntervalSeconds: 0,
  });

  return chainCombatCombos(
    chain.flatMap((part): ComboPart[] => {
      const combo = model.getCombo(Number(actor), part.tag, part.index ?? 0);

      if (part.repeatSeconds !== undefined) {
        return repeatFor(combo, wholeFrames(part.repeatSeconds, model.fps));
      }

      const entered = part.enterEvent
        ? {
            ...combo,
            events: [
              { time: 0, event: enterEvent(part.enterEvent), occurrence: 0 },
              ...combo.events,
            ],
          }
        : combo;

      if (part.until === 'activation') return [{ combo: entered, until: combo.activationEnd }];
      if (part.until === 'anticipation') {
        return [{ combo: entered, until: combo.anticipationEnd ?? 0 }];
      }
      if (typeof part.until === 'number') {
        return [{ combo: entered, until: Math.ceil(part.until * model.fps - 1e-9) / model.fps }];
      }

      return [{ combo: entered }];
    }),
  );
}

/**
 * Get the reload animation of a character
 */
function reloadCombo(
  { timing, tables, fps }: CombatModel,
  actor: string,
  index?: number,
): CompiledCombo {
  const { reloadClips, timelines } = timing(Number(actor));
  const group = reloadClips?.find((clips) => clips.default !== '0');
  const pathId = index === undefined ? group?.default : group?.alternates[index];
  const clip = timelines.find((timeline) => timeline.pathId === pathId);

  if (!clip) throw new Error(`Missing native reload clip ${actor}`);
  const detectInterval = tables.timings.rules.Combat_HitboxContinuousDamageDetectInterval!;
  const combo = compileCombo(clip, false, 1, Number(actor) * 100 + 1, detectInterval, fps);

  // ActorAttackReloadState triggers visual effects only and exits upon
  // entering recovery.
  return { ...combo, events: [], duration: combo.activationEnd };
}

/**
 * Create an action that repeats its loop animation
 */
function loopedCombo(
  { timing, getCombo, fps }: CombatModel,
  actor: string,
  action: SupportCombatAction,
  start: CompiledCombo,
): CompiledCombo {
  const label = `${actor}/${action.kind}`;

  if (!start.loop) throw new Error(`Scripted loop action is not a native loop ${label}`);

  const { clips } = timing(Number(actor)).comboAliases.find((alias) =>
    typeof action.tag === 'string'
      ? alias.tag === action.tag
      : JSON.stringify(alias.keys) === JSON.stringify(action.tag),
  )!;
  const bodyIndex = action.loopBodyIndex ?? 1;

  if (bodyIndex < 1 || bodyIndex >= clips.length - 1) {
    throw new Error(`Invalid native loop body ${label}`);
  }
  const body = getCombo(Number(actor), action.tag, bodyIndex);
  const end = getCombo(Number(actor), action.tag, clips.length - 1);

  let loops: ComboPart[];

  if (action.loopCount !== undefined) {
    loops = Array.from({ length: action.loopCount }, () => ({ combo: body }));
  } else {
    const seconds =
      action.loopBodySeconds !== undefined
        ? wholeFrames(action.loopBodySeconds, fps)
        : wholeFrames(action.loopSeconds!, fps) - start.duration;

    if (seconds < 0) throw new Error(`Loop cancel occurs before anticipation ends ${label}`);
    loops = repeatFor(body, seconds);
  }

  const finish = action.loopFinishTag ? getCombo(Number(actor), action.loopFinishTag) : end;

  return chainCombatCombos([{ combo: start }, ...loops, { combo: finish }]);
}
