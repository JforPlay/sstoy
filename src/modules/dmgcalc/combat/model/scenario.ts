/**
 * Combat Model: Scenario
 * Describes the battle to the combat runtime
 */

import { readCombatAttribute } from '../damage/attributes';
import { createRaidBossState, initializeRaidAbility, raidAbilityCast } from '../engine/boss';
import { resolveCombatCooldown } from '../effects/cooldowns';
import type { ResolvedCombatAttributes } from '../effects/effects';
import { ACTION_FLAG, ATTRIBUTE, EFFECT_TYPE } from '../common/ids';
import { DEFAULT_COMBAT_SEED } from '../common/random';
import type { CombatAction, CombatActorSpec, CombatScenario } from '../engine/runtime';
import { combatSkillSlotFromFlags } from '../common/skill-slots';
import { createEventHandler } from './events';
import type { CombatModel, State } from './model';

// =============================================================================
// CONSTANTS
// =============================================================================

const MAIN_SP_EFFICIENCY = 1;
const SUPPORT_SP_EFFICIENCY = 0.75;
const LAST_ATTRIBUTE_TYPE = 96;

/**
 * Second subtype of a value effect: how its amount is combined.
 */
const VALUE_MODE = { additive: 1, percent: 2, absolute: 3 } as const;

/**
 * Skill slots as numbered by cooldown effects.
 */
const COOLDOWN_SLOT = { dodge: 1, skill: 2, ultimate: 4 } as const;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Connect the party's rules to the logic-clock runtime.
 */
export function createScenario(model: CombatModel): CombatScenario {
  const { tables, options, build, fps, party, main, boss, time, adapters, records, base } = model;
  const { byActor, members, ...characters } = model.characters;
  const actionById = new Map(model.actions.map((action) => [action.id, action]));

  function actorSpec(actor: (typeof build.actors)[number], index: number): CombatActorSpec {
    const id = String(actor.id);
    const character = tables.characters[actor.id]!;
    const ultimates = model.actions.filter(
      (action) => action.actor === id && action.flag === ACTION_FLAG.ultimate,
    );
    const ultimateSkill = index ? character.AssistUltimateId : character.UltimateId;

    return {
      id,
      main: index === 0,
      spCapacity: ultimates.length
        ? Math.max(...ultimates.map((action) => action.spCost))
        : tables.skills[ultimateSkill!]!.UltraEnergy,
      efficiency: index
        ? SUPPORT_SP_EFFICIENCY + actor.supportSpBonus
        : MAIN_SP_EFFICIENCY + actor.mainSpBonus,
    };
  }

  const actors = build.actors.map(actorSpec);

  /** SP gain of an actor after its active energy buffs. */
  function spEfficiency(state: State, actor: CombatActorSpec): number {
    const total = { additive: 0, percent: 0, absolute: 0 };
    for (const buff of Object.values(state.buffs)) {
      if (buff.owner !== actor.id || !model.energyBuffIds.has(buff.id)) continue;
      if (buff.expires !== null && buff.expires <= time(state)) continue;
      const definition = buff.valueId
        ? tables.buffValues[buff.valueId]!
        : model.buffValue(buff.id, buff.source);

      for (const id of definition.Effects ?? []) {
        const effect = model.effectValue(id, buff.source);

        if (
          effect.EffectType !== EFFECT_TYPE.playerAttribute ||
          effect.EffectTypeFirstSubtype !== (actor.main ? 1 : 0)
        ) {
          continue;
        }

        if (Number(effect.EffectTypeParam2 || 0) !== 0) {
          throw new Error(`Player energy conversion requires native source ${id}`);
        }
        const amount = Number(effect.EffectTypeParam1 || 0) * buff.stacks;

        if (effect.EffectTypeSecondSubtype === VALUE_MODE.additive) {
          total.additive += amount;
        } else if (effect.EffectTypeSecondSubtype === VALUE_MODE.percent) {
          total.percent += amount;
        } else if (effect.EffectTypeSecondSubtype === VALUE_MODE.absolute) {
          total.absolute += amount;
        }
      }
    }

    return Math.max(0, (actor.efficiency + total.additive) * (1 + total.percent) + total.absolute);
  }

  function cooldownSlot(flag: number): number {
    if (flag === ACTION_FLAG.dodge) return COOLDOWN_SLOT.dodge;
    return flag === ACTION_FLAG.ultimate ? COOLDOWN_SLOT.ultimate : COOLDOWN_SLOT.skill;
  }

  /** AttributeList.CopyOwnerValue flattens the resolved value into each entry's
   * origin. Later buffs never mutate this initial snapshot. */
  function flattenAttributes(source: ResolvedCombatAttributes): ResolvedCombatAttributes {
    const attributes: ResolvedCombatAttributes['attributes'] = {};
    for (let type = 1; type <= LAST_ATTRIBUTE_TYPE; type++) {
      const origin = readCombatAttribute(source.attributes, type, tables.attributeLimits);
      attributes[type] = { origin, base: 0, percent: 0, absolute: 0 };
    }

    return { attributes, scoped: source.scoped.map((value) => ({ ...value })) };
  }

  return {
    fps,
    actors,
    actions: model.actions,
    spRecipients: (state) =>
      actors.map((actor) => ({
        pool: actor.id,
        role: actor.main ? ('main' as const) : ('support' as const),
        efficiency: spEfficiency(state, actor),
        alive: true,
        recoveryBlocked: false,
      })),

    cooldown(state, action) {
      if (!action.cooldown || action.flag === ACTION_FLAG.normal) return action.cooldown;

      const canChange =
        base[action.actor]?.cooldowns?.length ||
        Object.values(state.buffs).some(
          (buff) => buff.owner === action.actor && model.cooldownBuffIds.has(buff.id),
        );

      if (!canChange) return action.cooldown;
      const changes = model.attributes(state, action.actor).cooldowns ?? [];

      return resolveCombatCooldown(action.cooldown, cooldownSlot(action.flag), changes);
    },

    continuation(state, action, api) {
      const { actor } = action;
      const next = adapters[actor]?.continuation?.(
        state.supportScripts![actor]!,
        model.supportApi(state, api, actor),
        keyOf(action),
      );

      if (!next) return null;
      state.supportScripts![actor] = next.state;

      return model.getCombo(Number(actor), next.tag, next.index ?? 0);
    },

    comboFor(state, action, api) {
      const { actor } = action;
      const attackSpeed = () => model.attribute(state, actor, ATTRIBUTE.attackSpeed);
      const isNormal = action.flag === ACTION_FLAG.normal;
      const tag = adapters[actor]?.comboTag?.(
        state.supportScripts![actor]!,
        model.supportApi(state, api, actor),
        keyOf(action),
      );

      if (tag) return model.getCombo(Number(actor), tag, 0, isNormal ? attackSpeed() : 1);
      const character = byActor[actor];

      return isNormal && character?.comboFor
        ? character.comboFor(state, action, attackSpeed())
        : action.combo;
    },

    initialize(state, api) {
      state.boss = createRaidBossState(boss);
      state.supportScripts = {};
      state.shields = {};
      state.weapons = {};
      state.weaponSequence = 0;
      state.records = records.initial(model.buffApi(state));
      model.recordEvent(state, api, { kind: 'init', actor: main });
      for (const character of members) {
        character.initialize(state, api);
      }
      for (const [actor, adapter] of Object.entries(adapters)) {
        state.supportScripts[actor] = adapter.initialize(model.supportApi(state, api, actor));
      }
      state.script.normalStage = 0;
      state.script.randomSeed = options.randomSeed ?? DEFAULT_COMBAT_SEED;
      model.proc(state, 'initialize');
      state.script.lastNormalEnd = 0;
      initializeRaidAbility(boss, main, model.buffApi(state));
      state.initialAttributes = Object.fromEntries(
        party.map((actor) => [actor, flattenAttributes(model.attributes(state, actor))]),
      );
      api.schedule({ kind: 'profile-tick', actor: main }, 0);
    },

    automatic(state, actor, api) {
      const adapter = adapters[actor];

      if (!adapter?.automatic) return byActor[actor]?.automatic?.(state) ?? null;

      const key = adapter.automatic(
        state.supportScripts![actor]!,
        model.supportApi(state, api, actor),
      );

      if (!key) return null;
      const id = `${actor}:${key}`;
      const motion = state.motions[actor];
      // Buff-maintenance automation must not cancel a selected skill before
      // its shot. Explicit policy actions still use native interruption rules.
      const cancelsSkill =
        actionById.get(id)?.flag === ACTION_FLAG.dodge &&
        motion &&
        actionById.get(motion.action)?.flag !== ACTION_FLAG.normal;

      return cancelsSkill ? null : id;
    },

    canCast(state, action, api) {
      const { actor } = action;
      const adapter = adapters[actor];

      if (
        adapter?.canCast &&
        !adapter.canCast(
          state.supportScripts![actor]!,
          model.supportApi(state, api, actor),
          keyOf(action),
        )
      ) {
        return false;
      }

      return byActor[actor]?.canCast?.(state, action) ?? true;
    },

    onChargeConsumed(state, action, api) {
      if (action.flag !== ACTION_FLAG.skill) return;
      const slot = combatSkillSlotFromFlags(action.flag);

      model.recordEvent(state, api, { kind: 'charge', actor: action.actor, slot });
      model.notifyAdapters(state, api, 'partySkillChargeConsumed', action.actor);
    },

    onCast(state, action, api) {
      const { actor, flag } = action;
      const ultimate = isUltimate(action);
      const skill = flag === ACTION_FLAG.skill;
      const isMain = actor === main;

      model.recordEvent(state, api, { kind: 'cast', actor, slot: combatSkillSlotFromFlags(flag) });

      if (ultimate && isMain) {
        characters.tilia?.mainUltimateCast(state, api);
        model.proc(state, 'main-ultimate', actor);
      }

      if (actor === characters.tilia?.actor) {
        characters.tilia.enterField(state, api, ultimate);
      }

      if (ultimate) {
        if (actor !== characters.kasimira?.actor) {
          characters.kasimira?.otherUltimateCast(state, api);
        }
        model.proc(state, 'other-ultimate', actor, [], undefined, actor);
      }

      if (skill) {
        model.proc(state, 'party-skill-cast', actor);
        model.notifyAdapters(state, api, 'partySkillCast', actor);
        model.proc(state, 'own-skill-cast', actor, [], actor);
      }

      if (ultimate) {
        model.proc(state, 'own-ultimate-start', actor, [], actor);
        model.proc(state, 'own-ultimate-cast', actor, [], actor);
        model.proc(state, 'party-ultimate-cast', actor);
        model.notifyAdapters(state, api, 'partyUltimateCast', actor);
      }

      model.runHook(state, api, actor, 'cast', keyOf(action));

      if (skill || ultimate) {
        const slot = ultimate ? 'ultimate' : 'skill';
        state.records = records.cast(state.records!, model.buffApi(state), actor, slot);
        characters.gray?.partyCast(state, api, actor, slot);
      }

      raidAbilityCast(boss, isMain && ultimate, main, model.buffApi(state));
      byActor[actor]?.cast?.(state, api, action);
    },

    onActionEnd(state, action, interrupted, api) {
      const { actor, flag } = action;
      const ultimate = isUltimate(action);

      model.recordEvent(state, api, {
        kind: 'end',
        actor,
        slot: combatSkillSlotFromFlags(flag),
        spCapacity: state.sp.ledger.pools[actor]?.capacity,
      });
      model.runHook(state, api, actor, 'end', keyOf(action), interrupted);
      byActor[actor]?.actionEnding?.(state, api, action);
      if (ultimate) {
        state.records = records.end(state.records!, actor, 'ultimate');
      }
      if (flag === ACTION_FLAG.skill) {
        model.proc(state, 'own-skill-end', actor, [], actor);
      }
      if (ultimate) {
        model.proc(state, 'own-ultimate-end', actor, [], actor);
      }
      byActor[actor]?.actionEnded?.(state, api, action, interrupted);
    },

    onEvent: createEventHandler(model),
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Adapters know their actions without the "actor:" prefix.
 */
function keyOf(action: CombatAction) {
  return action.id.slice(action.actor.length + 1);
}

/**
 * Whether an action is an ultimate
 */
function isUltimate(action: CombatAction) {
  return action.id.includes('ultimate');
}
