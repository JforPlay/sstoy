/**
 * Combat Runtime: Cooldowns
 * Cooldowns, charges and use intervals of all actions
 */

import type { CombatAction, CombatRuntimeState, CombatScenario } from './runtime';

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Ready time of a cooldown that has not started to run yet.
 */
const NOT_STARTED = Number.MAX_SAFE_INTEGER;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Cooldowns, charges and use intervals of all actions, in logic ticks.
 * Actions sharing a cooldownKey share one cooldown.
 */
export function createCooldownClock(
  scenario: CombatScenario,
  actions: ReadonlyMap<string, CombatAction>,
  ticks: (seconds: number) => number,
) {
  const keyOf = (action: CombatAction) => action.cooldownKey ?? action.id;

  function find(id: string, label: string) {
    const action = actions.get(id);

    if (!action) throw new Error(`${label}: ${id}`);
    const key = keyOf(action);

    return { action, key };
  }

  const periodOf = (state: CombatRuntimeState, action: CombatAction) =>
    state.cooldownPeriods?.[keyOf(action)] ?? ticks(action.cooldown);

  /** Give back a recovered charge and derive when the action is ready. */
  function sync(state: CombatRuntimeState, key: string): void {
    const charge = state.chargeRecovery?.[key];

    if (!charge) return;

    // Native recovery is sequential, not one independent timer per charge.
    // Excess recovery on the completion frame is discarded.
    if (charge.value < charge.maximum && charge.paused === undefined && state.tick >= charge.next) {
      charge.value++;
      charge.next =
        charge.value < charge.maximum ? state.tick + Math.max(1, charge.period) : NOT_STARTED;
    }

    state.ready[key] = Math.max(
      state.useReady?.[key] ?? 0,
      charge.value > 0 ? state.tick : charge.paused === undefined ? charge.next : NOT_STARTED,
    );
  }

  /** Apply cooldown changes from buffs to cooldowns that are already running. */
  function refresh(state: CombatRuntimeState): void {
    if (!scenario.cooldown) return;
    const seen = new Set<string>();
    for (const action of actions.values()) {
      const key = keyOf(action);

      if (seen.has(key)) continue;
      seen.add(key);
      const seconds = scenario.cooldown(state, action);

      if (!Number.isFinite(seconds) || seconds < 0) {
        throw new Error(`Invalid resolved cooldown ${action.id}`);
      }
      const period = ticks(seconds);
      const delta = period - periodOf(state, action);

      state.cooldownPeriods ??= {};
      state.cooldownPeriods[key] = period;
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        charge.period = period;
      }
      if (delta) {
        shift(state, key, delta);
      }
    }
  }

  function shift(state: CombatRuntimeState, key: string, delta: number): void {
    const charge = state.chargeRecovery?.[key];

    if (charge) {
      if (charge.value >= charge.maximum) return;

      if (charge.paused !== undefined) {
        charge.paused = Math.max(0, charge.paused + delta);
      } else if (charge.next !== NOT_STARTED) {
        charge.next = Math.max(state.tick, charge.next + delta);
      }

      return;
    }

    const ready = state.ready[key] ?? 0;

    if (state.pausedCooldowns?.[key] !== undefined) {
      state.pausedCooldowns[key] = Math.max(0, state.pausedCooldowns[key]! + delta);
    } else if (ready > state.tick && ready !== NOT_STARTED) {
      state.ready[key] = Math.max(state.tick, ready + delta);
    }
  }

  return {
    sync,
    refresh,

    /** Full charges for every action that has more than one. */
    initialize(state: CombatRuntimeState): void {
      for (const action of scenario.actions) {
        const maximum = action.charges ?? 1;

        if (maximum <= 1) continue;
        const key = keyOf(action);
        const period = ticks(action.cooldown);

        state.chargeRecovery ??= {};
        const existing = state.chargeRecovery[key];

        if (existing && (existing.maximum !== maximum || existing.period !== period)) {
          throw new Error(`Inconsistent shared skill charges: ${key}`);
        }
        state.chargeRecovery[key] = { value: maximum, maximum, period, next: NOT_STARTED };
      }
    },

    isReady(state: CombatRuntimeState, action: CombatAction): boolean {
      const key = keyOf(action);
      sync(state, key);

      return (
        state.tick >= (state.useReady?.[key] ?? 0) &&
        state.pausedCooldowns?.[key] === undefined &&
        state.tick >= (state.ready[key] ?? 0)
      );
    },

    /** The action was cast. End-timed cooldowns stay unavailable while it runs. */
    actionStarted(state: CombatRuntimeState, action: CombatAction): void {
      const key = keyOf(action);
      const fromStart = action.cooldownTiming === 'start';

      state.useReady ??= {};
      state.useReady[key] = state.tick + ticks(action.useInterval ?? 0);
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        charge.value--;
        if (fromStart && charge.next === NOT_STARTED) {
          charge.next = state.tick + charge.period;
        }
        sync(state, key);
      } else {
        state.ready[key] = fromStart ? state.tick + periodOf(state, action) : NOT_STARTED;
      }
    },

    actionEnded(state: CombatRuntimeState, action: CombatAction): void {
      if (action.cooldownTiming !== 'end') return;
      const key = keyOf(action);
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        if (charge.next === NOT_STARTED && charge.value < charge.maximum) {
          charge.next = state.tick + charge.period;
        }
        sync(state, key);
      } else {
        state.ready[key] = state.tick + periodOf(state, action);
      }
    },

    chargeCount(state: CombatRuntimeState, id: string): number {
      const { key } = find(id, 'Unknown charge action');
      sync(state, key);

      return state.chargeRecovery?.[key]?.value ?? (state.tick >= (state.ready[key] ?? 0) ? 1 : 0);
    },

    /** Spend a charge without casting. Returns the action if one was available. */
    consumeCharge(state: CombatRuntimeState, id: string): CombatAction | null {
      const { action, key } = find(id, 'Unknown charge action');

      sync(state, key);
      const charge = state.chargeRecovery?.[key];

      if (!charge || charge.value <= 0) return null;
      charge.value--;
      if (charge.next === NOT_STARTED) {
        charge.next = state.tick + charge.period;
      }
      sync(state, key);

      return action;
    },

    reset(state: CombatRuntimeState, id: string): void {
      const { key } = find(id, 'Unknown cooldown');

      if (state.useReady) {
        delete state.useReady[key];
      }
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        charge.value = charge.maximum;
        charge.next = NOT_STARTED;
        delete charge.paused;
        sync(state, key);

        return;
      }

      if (state.pausedCooldowns) {
        delete state.pausedCooldowns[key];
      }
      state.ready[key] = state.tick;
    },

    reduce(state: CombatRuntimeState, id: string, seconds: number): void {
      if (!actions.has(id) || !Number.isFinite(seconds) || seconds < 0) {
        throw new Error('Invalid cooldown reduction');
      }
      const { key } = find(id, 'Unknown cooldown');
      const amount = ticks(seconds);
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        if (charge.value < charge.maximum) {
          if (charge.paused !== undefined) {
            charge.paused = Math.max(0, charge.paused - amount);
          } else {
            charge.next = Math.max(state.tick, charge.next - amount);
          }
        }

        sync(state, key);

        return;
      }

      if (state.pausedCooldowns?.[key] !== undefined) {
        state.pausedCooldowns[key] = Math.max(0, state.pausedCooldowns[key]! - amount);
      } else {
        state.ready[key] = Math.max(state.tick, (state.ready[key] ?? 0) - amount);
      }
    },

    pause(state: CombatRuntimeState, id: string): void {
      const { key } = find(id, 'Unknown cooldown');
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        if (charge.value < charge.maximum && charge.paused === undefined) {
          charge.paused = Math.max(0, charge.next - state.tick);
        }
        sync(state, key);

        return;
      }

      state.pausedCooldowns ??= {};
      if (state.pausedCooldowns[key] !== undefined) return;
      if (state.ready[key] === NOT_STARTED) {
        throw new Error(`Cannot pause an unstarted end-timed cooldown: ${id}`);
      }
      state.pausedCooldowns[key] = Math.max(0, (state.ready[key] ?? state.tick) - state.tick);
    },

    resume(state: CombatRuntimeState, id: string): void {
      const { key } = find(id, 'Unknown cooldown');
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        if (charge.paused !== undefined) {
          charge.next = state.tick + charge.paused;
          delete charge.paused;
        }

        sync(state, key);

        return;
      }

      const remaining = state.pausedCooldowns?.[key];

      if (remaining === undefined) return;
      state.ready[key] = state.tick + remaining;
      delete state.pausedCooldowns![key];
    },

    restart(state: CombatRuntimeState, id: string): void {
      const { action, key } = find(id, 'Unknown cooldown reset action');
      const readyAt = state.tick + periodOf(state, action);

      delete state.pausedCooldowns?.[key];
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        charge.value = 0;
        charge.next = readyAt;
        delete charge.paused;
      } else {
        state.ready[key] = readyAt;
      }
    },

    /** Keep only a percentage of the remaining cooldown. */
    retainPercent(state: CombatRuntimeState, id: string, percent: number): void {
      if (!actions.has(id) || !Number.isFinite(percent)) {
        throw new Error('Invalid cooldown percentage');
      }
      const { key } = find(id, 'Unknown cooldown');
      const ratio = Math.max(0, Math.min(100, percent)) / 100;
      const retained = (remaining: number) => Math.ceil(Math.max(0, remaining) * ratio - 1e-9);
      const charge = state.chargeRecovery?.[key];

      if (charge) {
        if (charge.value < charge.maximum) {
          if (charge.paused !== undefined) {
            charge.paused = retained(charge.paused);
          } else {
            charge.next = state.tick + retained(charge.next - state.tick);
          }
        }

        sync(state, key);

        return;
      }

      if (state.pausedCooldowns?.[key] !== undefined) {
        state.pausedCooldowns[key] = retained(state.pausedCooldowns[key]!);
        return;
      }

      if (state.ready[key] === NOT_STARTED) {
        throw new Error(`Cannot scale an unstarted end-timed cooldown: ${id}`);
      }
      state.ready[key] = state.tick + retained((state.ready[key] ?? state.tick) - state.tick);
    },
  };
}
