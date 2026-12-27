/**
 * Combat Model: Procs
 * Sends combat events to the breakthrough rules
 */

import { reviewedBreakthroughRules } from '../characters/registry';
import { CHARACTER, ELEMENT } from '../common/ids';
import { dispatchCombatProcs, type CombatProcListener } from '../effects/proc-dispatch';
import type { CombatProcContext, CombatProcOnce } from '../effects/procs';
import { rollCombatPercent } from '../common/random';
import { cacheByBuffs } from './buff-cache';
import type { CombatModel, State } from './model';

// =============================================================================
// TYPES
// =============================================================================

interface ProcEvent {
  state: State;
  event: string;
  attacker: string;
  tags: number[];
  owner?: string;
  excludeOwner?: string;
  facts: CombatProcContext['facts'];
}

// =============================================================================
// CONSTANTS
// =============================================================================

const MAX_NESTED_EVENTS = 10000;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Party members with registered breakthrough procs; Seina resolves her own.
 */
export function createProcListeners(build: CombatModel['build']): CombatProcListener[] {
  return build.actors
    .filter((actor) => actor.id !== CHARACTER.seina)
    .map((actor) => ({
      actor: String(actor.id),
      character: actor.id,
      breakthrough: actor.context.limitBreak,
    }));
}

/**
 * Dispatch breakthrough procs. Events raised by a proc wait until it is done.
 */
export function createProcDispatcher(model: CombatModel): CombatModel['proc'] {
  const { party, main, time, lightParty, partyOfElement, hasBuffTag, hasShield } = model;
  const listeners = createProcListeners(model.build);
  const elementParties = {
    'earth-players': partyOfElement(ELEMENT.earth),
    'fire-players': partyOfElement(ELEMENT.fire),
    'wind-players': partyOfElement(ELEMENT.wind),
    'dark-players': partyOfElement(ELEMENT.dark),
    'water-players': partyOfElement(ELEMENT.water),
    'light-players': lightParty,
  };

  const partyFacts = {
    eliteOrBoss: true,
    boss: true,
    lightCount: lightParty.length,
    windCount: elementParties['wind-players'].length,
    allEarth: elementParties['earth-players'].length === party.length,
    allFire: elementParties['fire-players'].length === party.length,
    allWater: elementParties['water-players'].length === party.length,
    allDark: elementParties['dark-players'].length === party.length,
    mainHpFraction: 1,
    hpFraction: 1,
    hitTargetCount: 1,
  };

  const bossMarkFacts = cacheByBuffs((state) => {
    const has = (tag: string) => hasBuffTag(state, 'boss', tag);
    const waterMark1 = has('WaterMark1');
    const coldOrFrozen = has('Cold') || has('Frozen');

    return {
      waterMark: has('Water'),
      waterMark1,
      lightMark1: has('LightMark1'),
      earthMark1: has('EarthMark1'),
      windMark1: has('WindMark1'),
      fireMark: has('Fire'),
      coldOrFrozen,
      waterMark1OrColdOrFrozen: waterMark1 || coldOrFrozen,
    };
  });

  function listenerContext(current: ProcEvent, listener: CombatProcListener) {
    const { state } = current;
    const script = state.supportScripts?.[listener.actor];
    const minions = Object.entries(state.summons ?? {})
      .filter(([, summon]) => summon.owner === listener.actor && summon.alive)
      .map(([id]) => id);

    return {
      attacker: current.attacker,
      target: typeof current.facts.procTarget === 'string' ? current.facts.procTarget : 'boss',
      main,
      party,
      time: time(state),
      tags: current.tags,
      buffs: model.buffApi(state),
      facts: {
        ...partyFacts,
        ...bossMarkFacts(state),
        hasShield: hasShield(state, listener.actor),
        firstStageUltraBuff:
          listener.character === 139 && hasBuffTag(state, listener.actor, '139_Ultra_Buff'),
        ...(script ? model.adapters[listener.actor]?.procFacts?.(script) : {}),
        ...current.facts,
      },
      groups: { friends: party, avatars: minions, 'owned-minions': minions, ...elementParties },
      parameter: (id: number) => model.parameter(listener.actor, id),
      randomPercent: () => rollCombatPercent(state.script),
    };
  }

  const pending: ProcEvent[] = [];
  let dispatching = false;

  return (state, event, attacker = main, tags = [], owner, excludeOwner, facts = {}) => {
    pending.push({ state, event, attacker, tags, owner, excludeOwner, facts });
    if (dispatching) return [];
    dispatching = true;
    const once: CombatProcOnce[] = [];

    try {
      for (let count = 1; pending.length; count++) {
        if (count > MAX_NESTED_EVENTS) throw new Error('Runaway nested character proc events');
        const current = pending.shift()!;
        const result = dispatchCombatProcs(
          reviewedBreakthroughRules,
          listeners,
          current.state.procs ?? {},
          {
            ...current,
            context: (listener) => listenerContext(current, listener),
          },
        );

        current.state.procs = result.state;
        once.push(...result.once);
      }
    } finally {
      dispatching = false;
      pending.length = 0;
    }

    return once;
  };
}
