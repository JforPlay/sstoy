/**
 * Combat Runtime
 * Advances the battle frame by frame and runs actions and events
 */

import {
  activateSkillSpBudget,
  clearUltimateSp,
  creditCombatHitSp,
  creditSp,
  tickSkillSpBudget,
  type CombatHitSpState,
  type CombatSpRecipient,
  type SpPool,
} from './sp-ledger';
import { createCooldownClock } from './runtime-cooldowns';
import { comboAllows, type CompiledCombo, type CombatTimelineEvent } from './timeline';
import type { RotationModel } from '../search/rotation-search';
import type { CombatBuffState } from '../effects/buffs';
import type { RaidBossState } from './boss';
import type { RecordRuleState } from '../records/light-rules';
import type { ResolvedCombatAttributes } from '../effects/effects';
import type { SeinaScriptState } from '../characters/162-seina-origin/rules';
import type { HotaruScriptState } from '../characters/115-hotaru/rules';
import type { TiliaScriptState } from '../characters/107-tilia/rules';
import type { KasimiraSupportState } from '../characters/108-kasimira/rules';
import type { GrayState } from '../characters/149-gray/rules';
import type { CombatProcState } from '../effects/procs';
import type { CombatPartyProcState } from '../effects/proc-dispatch';
import type { CombatShieldState } from '../effects/shields';
import {
  isAttackEvent,
  isActionEffectEvent,
  normalAttackPending,
  attackReleasePending,
} from './action-status';

// =============================================================================
// TYPES
// =============================================================================

export interface CombatActorSpec {
  id: string;
  main: boolean;
  spCapacity: number;
  efficiency: number;
}

export interface CombatAction {
  optionalTactic?: boolean;
  id: string;
  actor: string;
  flag: number;
  cooldown: number;
  cooldownTiming: 'start' | 'end';
  cooldownKey?: string;
  charges?: number;
  useInterval?: number;
  spCost: number;
  skillKey: string | null;
  spBudget: number | null;
  combo: CompiledCombo;
  automatic?: boolean;
}

export interface RuntimeEvent {
  tick: number;
  sequence: number;
  kind: string;
  actor: string;
  /** Only animation-bound events are invalidated when an action is interrupted.
   * Already launched projectiles and independent areas have no token. */
  token?: number;
  action?: string;
  comboEvent?: CombatTimelineEvent;
  weaponId?: number;
  priority?: number;
  removeBuffsAfterHit?: { owner: string; id: number }[];
  additionalAttributes?: { id: number; count: number; source?: string }[];
  addBuffsAfterHit?: { owner: string; id: number }[];
  hitId?: number;
  energy?: number;
  skillKey?: string | null;
  data?: Record<string, number | string>;
  snapshot?: ResolvedCombatAttributes;
  scalingActor?: string;
  feature?: Record<string, any>;
  featureFlags?: number;
}

interface ActorMotion {
  action: string;
  token: number;
  started: number;
  ends: number;
  combo: CompiledCombo;
  flag?: number;
  attackEvents?: number;
}

export interface CombatActionLog {
  time: number;
  end: number;
  actor: string;
  action: string;
  automatic: boolean;
  flag: number;
  interrupted: boolean;
  sp: number;
  requiredSp: number;
  endReason?:
    | 'finished'
    | 'recovery-cancel'
    | 'before-attack-cancel'
    | 'partial-cancel'
    | 'transition'
    | 'battle-end';
  attackEvents?: number;
  cancelledAttackEvents?: number;
}

export interface CombatRuntimeState {
  actionLog?: CombatActionLog[];
  tick: number;
  sequence: number;
  token: number;
  sp: CombatHitSpState;
  motions: Record<string, ActorMotion>;
  ready: Record<string, number>;
  /** Remaining logic ticks, independent of the wall clock while recovery is
   * paused by a native multi-stage skill. Keys match shared cooldown keys. */
  pausedCooldowns?: Record<string, number>;
  chargeRecovery?: Record<
    string,
    { value: number; maximum: number; period: number; next: number; paused?: number }
  >;
  useReady?: Record<string, number>;
  cooldownPeriods?: Record<string, number>;
  /** Native SaveGroupAttributeSnapshot: immutable, captured after initial
   * passives/record scripts, before the first combat action. */
  initialAttributes?: Record<string, ResolvedCombatAttributes>;
  summons?: Record<
    string,
    { owner: string; entity: number; alive: boolean; attributes: ResolvedCombatAttributes }
  >;
  queue: RuntimeEvent[];
  /** Character scripts store counters, timestamps, form and buff stacks here.
   * All entries are canonical numeric/string values for beam deduplication. */
  script: Record<string, number | string>;
  buffs: CombatBuffState;
  shields?: CombatShieldState;
  boss?: RaidBossState;
  records?: RecordRuleState;
  seina?: SeinaScriptState;
  hotaru?: HotaruScriptState;
  tilia?: TiliaScriptState;
  kasimira?: KasimiraSupportState;
  kasimiraShared?: { lastBreakthroughFour: number; procs?: CombatProcState };
  gray?: GrayState;
  procs?: CombatPartyProcState;
  supportScripts?: Record<string, Record<string, unknown>>;
  weaponSequence?: number;
  drops?: Record<number, { actor: string; name: string; created: number }>;
  dropSequence?: number;
  weapons?: Record<
    number,
    {
      actor: string;
      name: string;
      area: boolean;
      center: string;
      x?: number;
      z?: number;
      started?: number;
      expires: number;
      exit: { target: string; add: number[]; remove: number[]; key?: string }[];
      children?: number[];
      growth?: { interval: number; step: number; maximum: number };
      snapshot?: ResolvedCombatAttributes;
      finishAreas?: { name: string; x: number; z: number; angle: number }[];
    }
  >;
  damage: number;
  hits: number;
  counts: Record<string, number>;
  hitCounts?: Record<string, number>;
}

export interface CombatRuntimeApi {
  schedule(event: Omit<RuntimeEvent, 'sequence' | 'tick'>, delaySeconds: number): void;
  damage(value: number): void;
  directSp(actor: string, rawAmount: number): void;
  hitSp(event: RuntimeEvent, rawAmount: number): void;
  resetCooldown(action: string): void;
  restartCooldown(action: string): void;
  reduceCooldown(action: string, seconds: number): void;
  pauseCooldown(action: string): void;
  resumeCooldown(action: string): void;
  retainCooldownPercent(action: string, percent: number): void;
  chargeCount(action: string): number;
  /** Native proactive charge reduction: no recast, but AddSkillEnergyPool runs. */
  consumeCharge(action: string): boolean;
  /** Script-launched skills may interrupt their owner's current animation,
   * but never bypass their cooldown, SP cost or character-specific gates. */
  cast(action: string, interruptMotion?: boolean): void;
  interrupt(actor: string): void;
}

export interface CombatScenario {
  recordActions?: boolean;
  completeAttackEvents?: boolean;
  fps: number;
  actors: CombatActorSpec[];
  actions: CombatAction[];
  initialize?(state: CombatRuntimeState, api: CombatRuntimeApi): void;
  /** Must return a normal action only when the character's script permits it. */
  automatic?(state: CombatRuntimeState, actor: string, api: CombatRuntimeApi): string | null;
  canCast?(state: CombatRuntimeState, action: CombatAction, api: CombatRuntimeApi): boolean;
  comboFor?(state: CombatRuntimeState, action: CombatAction, api: CombatRuntimeApi): CompiledCombo;
  continuation?(
    state: CombatRuntimeState,
    action: CombatAction,
    api: CombatRuntimeApi,
  ): CompiledCombo | null;
  spRecipients?(state: CombatRuntimeState): CombatSpRecipient[];
  onCast?(state: CombatRuntimeState, action: CombatAction, api: CombatRuntimeApi): void;
  onChargeConsumed?(state: CombatRuntimeState, action: CombatAction, api: CombatRuntimeApi): void;
  cooldown?(state: CombatRuntimeState, action: CombatAction): number;
  onEvent(state: CombatRuntimeState, event: RuntimeEvent, api: CombatRuntimeApi): void;
  onActionEnd?(
    state: CombatRuntimeState,
    action: CombatAction,
    interrupted: boolean,
    api: CombatRuntimeApi,
  ): void;
}

// =============================================================================
// CONSTANTS
// =============================================================================

const MAX_SAME_TICK_EVENTS = 10000;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Fixed logic-clock runtime. Search decisions and automatic normals use the
 * same legality checks. Character rules live in the scenario, not in heuristics.
 */
export function createCombatRuntime(scenario: CombatScenario): RotationModel<CombatRuntimeState> {
  if (!Number.isInteger(scenario.fps) || scenario.fps < 1) throw new Error('Invalid logic FPS');
  const actions = new Map(scenario.actions.map((action) => [action.id, action]));
  const actors = new Map(scenario.actors.map((actor) => [actor.id, actor]));

  if (actions.size !== scenario.actions.length || actors.size !== scenario.actors.length) {
    throw new Error('Duplicate combat IDs');
  }

  for (const action of actions.values()) {
    if (
      !actors.has(action.actor) ||
      !Number.isFinite(action.cooldown) ||
      action.cooldown < 0 ||
      action.spCost < 0 ||
      !Number.isFinite(action.useInterval ?? 0) ||
      (action.useInterval ?? 0) < 0 ||
      !Number.isInteger(action.charges ?? 1) ||
      (action.charges ?? 1) < 1
    ) {
      throw new Error(`Invalid combat action: ${action.id}`);
    }
  }

  const ticks = (seconds: number) => Math.ceil((seconds - 1e-9) * scenario.fps);
  const cooldowns = createCooldownClock(scenario, actions, ticks);
  const recipients = (): CombatSpRecipient[] =>
    scenario.actors.map((actor) => ({
      pool: actor.id,
      role: actor.main ? 'main' : 'support',
      efficiency: actor.efficiency,
      alive: true,
      recoveryBlocked: false,
    }));

  const activateSpBudget = (state: CombatRuntimeState, { skillKey, spBudget }: CombatAction) => {
    if (!skillKey || spBudget === null) return;

    const budget = state.sp.budgets[skillKey] ?? {
      collected: 0,
      maximum: 0,
      delta: spBudget,
      expiresAt: [],
    };

    state.sp.budgets[skillKey] = activateSkillSpBudget(budget, state.tick / scenario.fps);
  };

  const apiFor = (state: CombatRuntimeState): CombatRuntimeApi => ({
    chargeCount: (action) => cooldowns.chargeCount(state, action),

    consumeCharge(id) {
      const action = cooldowns.consumeCharge(state, id);

      if (!action) return false;
      activateSpBudget(state, action);
      const countKey = `${id}:charge-consumed`;

      state.counts[countKey] = (state.counts[countKey] ?? 0) + 1;
      scenario.onChargeConsumed?.(state, action, apiFor(state));

      return true;
    },

    resetCooldown: (action) => cooldowns.reset(state, action),
    reduceCooldown: (action, seconds) => cooldowns.reduce(state, action, seconds),
    pauseCooldown: (action) => cooldowns.pause(state, action),
    resumeCooldown: (action) => cooldowns.resume(state, action),
    restartCooldown: (action) => cooldowns.restart(state, action),
    retainCooldownPercent: (action, percent) => cooldowns.retainPercent(state, action, percent),

    schedule(event, delaySeconds) {
      if (!Number.isFinite(delaySeconds) || delaySeconds < 0) {
        throw new Error('Invalid event delay');
      }
      state.queue.push({
        ...event,
        tick: state.tick + ticks(delaySeconds),
        sequence: state.sequence++,
      });
    },

    damage(value) {
      if (!Number.isFinite(value) || value < 0) throw new Error('Invalid runtime damage');
      state.damage += value;
      state.hits++;
    },

    directSp(actor, amount) {
      state.sp = { ...state.sp, ledger: creditSp(state.sp.ledger, { pool: actor, amount }) };
    },

    hitSp(event, amount) {
      state.sp = creditCombatHitSp(
        state.sp,
        `attack:${event.sequence}`,
        event.skillKey ?? null,
        amount,
        scenario.spRecipients?.(state) ?? recipients(),
      );
    },

    cast(actionId, interruptMotion = false) {
      const action = actions.get(actionId);
      if (!action) throw new Error(`Unknown script action ${actionId}`);
      begin(state, action, interruptMotion);
    },

    interrupt(actor) {
      if (!actors.has(actor)) throw new Error(`Unknown combat actor ${actor}`);
      endMotion(state, actor, true);
    },
  });

  const allowed = (
    state: CombatRuntimeState,
    action: CombatAction,
    interruptMotion = false,
  ): boolean => {
    if (!cooldowns.isReady(state, action)) return false;
    if (state.sp.ledger.pools[action.actor]!.value < action.spCost) return false;
    const motion = state.motions[action.actor];

    if (motion && !interruptMotion) {
      if (scenario.completeAttackEvents && attackReleasePending(state, action.actor)) return false;
      const elapsed = (state.tick - motion.started) / scenario.fps;
      const skill = action.skillKey === null ? undefined : Number(action.skillKey);

      if (!comboAllows(motion.combo, elapsed, action.flag, skill)) return false;
    }

    return scenario.canCast?.(state, action, apiFor(state)) !== false;
  };

  /** How an ending motion shows in the action log. */
  const describeEnd = (state: CombatRuntimeState, motion: ActorMotion, interrupted: boolean) => {
    const pending = state.queue.filter(
      (event) => event.token === motion.token && event.kind === 'combo' && event.comboEvent,
    );
    const cancelledAttackEvents = pending.filter((event) =>
      isAttackEvent(event.comboEvent!),
    ).length;
    const attackEvents = motion.attackEvents ?? 0;
    let endReason: CombatActionLog['endReason'] = 'recovery-cancel';

    if (!interrupted) {
      endReason = 'finished';
    } else if (cancelledAttackEvents) {
      endReason = attackEvents ? 'partial-cancel' : 'before-attack-cancel';
    } else if (pending.some((event) => isActionEffectEvent(event.comboEvent!))) {
      endReason = 'transition';
    }

    return {
      end: state.tick / scenario.fps,
      interrupted,
      endReason,
      attackEvents,
      cancelledAttackEvents,
    };
  };

  const endMotion = (state: CombatRuntimeState, actor: string, interrupted: boolean) => {
    const motion = state.motions[actor];

    if (!motion) return;
    if (state.actionLog) {
      updateLastLog(state, actor, describeEnd(state, motion, interrupted));
    }
    const action = actions.get(motion.action)!;

    delete state.motions[actor];
    cooldowns.actionEnded(state, action);
    scenario.onActionEnd?.(state, action, interrupted, apiFor(state));
  };

  const setMotion = (
    state: CombatRuntimeState,
    action: CombatAction,
    token: number,
    combo: CompiledCombo,
  ) => {
    state.motions[action.actor] = {
      action: action.id,
      token,
      started: state.tick,
      ends: state.tick + ticks(combo.duration),
      combo,
      flag: action.flag,
      attackEvents: 0,
    };
  };

  /** Schedule a combo's animation events and phases under the motion's token. */
  const scheduleCombo = (
    state: CombatRuntimeState,
    { id, actor, skillKey }: CombatAction,
    token: number,
    combo: CompiledCombo,
  ) => {
    const api = apiFor(state);
    const bound = { actor, action: id, token };

    for (const { event, time } of combo.events) {
      api.schedule({ kind: 'combo', ...bound, comboEvent: event, skillKey }, time);
    }
    api.schedule({ kind: 'activation-end', ...bound }, combo.activationEnd);
    api.schedule({ kind: 'anticipation-end', ...bound }, combo.anticipationEnd ?? 0);
    api.schedule({ kind: 'action-end', ...bound }, combo.duration);
  };

  const logAction = (
    state: CombatRuntimeState,
    action: CombatAction,
    entry: Partial<CombatActionLog>,
    combo: CompiledCombo,
  ) => {
    const time = state.tick / scenario.fps;
    state.actionLog = [
      ...(state.actionLog ?? []),
      {
        time,
        end: time + combo.duration,
        actor: action.actor,
        action: action.id,
        automatic: Boolean(action.automatic),
        flag: action.flag,
        interrupted: false,
        sp: state.sp.ledger.pools[action.actor]!.value / 10000,
        requiredSp: action.spCost / 10000,
        ...entry,
      },
    ];
  };

  const begin = (state: CombatRuntimeState, action: CombatAction, interruptMotion = false) => {
    const sp = state.sp.ledger.pools[action.actor]!.value / 10000;

    if (!allowed(state, action, interruptMotion)) {
      throw new Error(`Illegal action ${action.id} at ${state.tick / scenario.fps}s`);
    }
    endMotion(state, action.actor, true);
    const token = ++state.token;

    setMotion(state, action, token, action.combo);
    cooldowns.actionStarted(state, action);

    if (action.spCost) {
      state.sp = {
        ...state.sp,
        ledger: clearUltimateSp(state.sp.ledger, action.actor, action.spCost),
      };
    }

    activateSpBudget(state, action);
    state.counts[action.id] = (state.counts[action.id] ?? 0) + 1;
    const api = apiFor(state);

    scenario.onCast?.(state, action, api);
    // The cast may have changed the attack speed or the form of the combo.
    const combo = scenario.comboFor?.(state, action, api) ?? action.combo;

    if (scenario.recordActions) {
      logAction(state, action, { sp }, combo);
    }
    setMotion(state, action, token, combo);
    scheduleCombo(state, action, token, combo);
  };

  /** A native chained combo is still the same skill invocation: no additional
   * SP, charge, cast proc or cooldown restart. */
  const continueMotion = (
    state: CombatRuntimeState,
    action: CombatAction,
    combo: CompiledCombo,
  ) => {
    const id = `${action.id}:continuation`;

    if (state.actionLog) {
      updateLastLog(state, action.actor, {
        end: state.tick / scenario.fps,
        endReason: 'finished',
        attackEvents: state.motions[action.actor]?.attackEvents ?? 0,
        cancelledAttackEvents: 0,
      });
      logAction(state, action, { action: id, automatic: true, requiredSp: 0 }, combo);
    }

    const token = ++state.token;

    state.counts[id] = (state.counts[id] ?? 0) + 1;
    setMotion(state, action, token, combo);
    scheduleCombo(state, action, token, combo);
  };

  const dispatchEvent = (state: CombatRuntimeState, event: RuntimeEvent) => {
    const motion = state.motions[event.actor];

    if (event.kind === 'action-end') {
      const action = actions.get(event.action!)!;
      const next = scenario.continuation?.(state, action, apiFor(state));

      if (next) {
        continueMotion(state, action, next);
      } else {
        endMotion(state, event.actor, false);
      }

      return;
    }

    const isBoundAttack =
      event.kind === 'combo' &&
      event.token !== undefined &&
      event.comboEvent &&
      isAttackEvent(event.comboEvent);

    if (isBoundAttack && motion) {
      state.motions[event.actor] = { ...motion, attackEvents: (motion.attackEvents ?? 0) + 1 };
    }
    scenario.onEvent(state, event, apiFor(state));
  };

  /** Run everything due by the current tick, including what it triggers. */
  const dispatch = (state: CombatRuntimeState) => {
    for (let count = 1; ; count++) {
      state.queue.sort(compareEvents);
      const event = state.queue[0];

      if (!event || event.tick > state.tick) break;
      state.queue.shift();
      if (count > MAX_SAME_TICK_EVENTS) throw new Error('Runaway same-tick combat events');
      const isStale =
        (event.token !== undefined && event.token !== state.motions[event.actor]?.token) ||
        (event.weaponId !== undefined && !state.weapons?.[event.weaponId]);

      if (!isStale) {
        dispatchEvent(state, event);
      }
    }
  };

  return {
    initial() {
      const pool = (capacity: number): SpPool => ({
        capacity,
        value: 0,
        spent: 0,
        gained: 0,
        overflow: 0,
      });
      const state: CombatRuntimeState = {
        tick: 0,
        sequence: 0,
        token: 0,
        motions: {},
        ready: {},
        queue: [],
        script: {},
        buffs: {},
        damage: 0,
        hits: 0,
        counts: {},
        sp: {
          ledger: {
            pools: Object.fromEntries(
              scenario.actors.map((actor) => [actor.id, pool(actor.spCapacity)]),
            ),
            castGains: {},
          },
          budgets: {},
          creditedAttackIds: {},
        },
      };

      cooldowns.initialize(state);
      scenario.initialize?.(state, apiFor(state));
      cooldowns.refresh(state);

      return state;
    },

    advance(original, time) {
      const state = cloneState(original);
      const target = ticks(time);

      if (target < state.tick) throw new Error('Combat clock cannot move backwards');
      const previousDamage = state.damage;

      while (state.tick < target) {
        dispatch(state);
        cooldowns.refresh(state);

        for (const actor of scenario.actors) {
          const actionId = scenario.automatic?.(state, actor.id, apiFor(state));
          const action = actionId ? actions.get(actionId) : undefined;
          if (
            action &&
            !normalAttackPending(state, actor.id, scenario.fps) &&
            allowed(state, action)
          ) {
            begin(state, action);
          }
        }

        dispatch(state);
        state.tick++;
        // An attack only repeats within its own tick, so older IDs are not needed.
        state.sp.creditedAttackIds = {};
        for (const key of Object.keys(state.chargeRecovery ?? {})) {
          cooldowns.sync(state, key);
        }
        state.sp.budgets = Object.fromEntries(
          Object.entries(state.sp.budgets).map(([key, budget]) => [
            key,
            tickSkillSpBudget(budget, state.tick / scenario.fps),
          ]),
        );
      }

      dispatch(state);

      return { state, damage: state.damage - previousDamage };
    },

    actions(state) {
      cooldowns.refresh(state);
      return scenario.actions
        .filter((action) => !action.automatic && allowed(state, action))
        .map((action) => action.id);
    },

    cast(original, actionId) {
      const state = cloneState(original);

      cooldowns.refresh(state);
      const action = actions.get(actionId);

      if (!action) throw new Error(`Unknown action: ${actionId}`);
      const previousDamage = state.damage;

      begin(state, action);
      dispatch(state);

      return { state, damage: state.damage - previousDamage };
    },

    key(state) {
      // Counters used only for reporting and damage already earned do not alter
      // future legality. Resource, event and script state do.
      return JSON.stringify([
        state.tick,
        state.motions,
        state.ready,
        state.pausedCooldowns,
        state.chargeRecovery,
        state.useReady,
        state.cooldownPeriods,
        state.queue,
        state.script,
        state.buffs,
        state.shields,
        state.weapons,
        state.weaponSequence,
        state.drops,
        state.dropSequence,
        state.boss,
        state.records,
        state.seina,
        state.hotaru,
        state.tilia,
        state.kasimira,
        state.kasimiraShared,
        state.gray,
        state.procs,
        state.supportScripts,
        state.summons,
        Object.fromEntries(
          Object.entries(state.sp.ledger.pools).map(([id, pool]) => [id, pool.value]),
        ),
        state.sp.budgets,
      ]);
    },
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Copy for branching searches: containers are copied, entries stay shared.
 */
function cloneState(state: CombatRuntimeState): CombatRuntimeState {
  return {
    ...state,
    supportScripts: state.supportScripts ? { ...state.supportScripts } : undefined,
    summons: state.summons ? { ...state.summons } : undefined,
    pausedCooldowns: state.pausedCooldowns ? { ...state.pausedCooldowns } : undefined,
    chargeRecovery: state.chargeRecovery
      ? Object.fromEntries(
          Object.entries(state.chargeRecovery).map(([key, value]) => [key, { ...value }]),
        )
      : undefined,
    useReady: state.useReady ? { ...state.useReady } : undefined,
    cooldownPeriods: state.cooldownPeriods ? { ...state.cooldownPeriods } : undefined,
    hitCounts: state.hitCounts ? { ...state.hitCounts } : undefined,
    weapons: state.weapons ? { ...state.weapons } : undefined,
    drops: state.drops ? { ...state.drops } : undefined,
    motions: { ...state.motions },
    ready: { ...state.ready },
    script: { ...state.script },
    buffs: { ...state.buffs },
    counts: { ...state.counts },
    queue: [...state.queue],
    sp: { ...state.sp, budgets: { ...state.sp.budgets } },
  };
}

/**
 * Order of events: time, priority, then creation order
 */
function compareEvents(a: RuntimeEvent, b: RuntimeEvent) {
  return a.tick - b.tick || (a.priority ?? 1) - (b.priority ?? 1) || a.sequence - b.sequence;
}

/**
 * Change the actor's latest entry in the action log.
 */
function updateLastLog(
  state: CombatRuntimeState,
  actor: string,
  change: Partial<CombatActionLog>,
): void {
  const index = state.actionLog!.map((row) => row.actor).lastIndexOf(actor);
  state.actionLog = state.actionLog!.map((row, i) => (i === index ? { ...row, ...change } : row));
}
