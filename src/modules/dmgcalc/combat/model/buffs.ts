/**
 * Combat Model: Buffs and Shields
 * Adds, removes and counts buffs and shields
 */

import { readCombatAttribute } from '../damage/attributes';
import { syncRaidAbilityShield } from '../engine/boss';
import {
  addCombatBuff,
  combatBuffCount,
  removeCombatBuff,
  type CombatBuffState,
} from '../effects/buffs';
import {
  collectCombatBuffAttributes,
  type CombatConditionFacts,
  type CombatCooldownChange,
  type ResolvedCombatAttributes,
} from '../effects/effects';
import { ATTRIBUTE, EFFECT_TYPE, ELEMENT_TAGS } from '../common/ids';
import type { RecordRuleBuffs } from '../records/light-rules';
import { addCombatShield, combatShieldTotal, extendCombatShield } from '../effects/shields';
import type { Api, CombatModel, State } from './model';

// =============================================================================
// CONSTANTS
// =============================================================================

const SHIELD_BOSS_ABILITY = 100027;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Buffs, shields and the attributes that result from them.
 */
export function createBuffRules(model: CombatModel) {
  const {
    tables,
    contexts,
    boss,
    main,
    party,
    time,
    records,
    nativeRecords,
    buffFacts,
    taggedBuffIds,
  } = model;

  const lightMarkBuffs = taggedBuffIds('LightMark1');

  const changesAttribute = (id: number, source: string, effectType: number) =>
    (model.buffValue(id, source).Effects ?? []).some(
      (effect) => model.effectValue(effect, source).EffectType === effectType,
    );

  /** Character procs listening for elemental buffs and marks. */
  function announceBuff(state: State, owner: string, id: number, source: string) {
    const byPlayer = party.includes(source);
    for (const element of Object.values(ELEMENT_TAGS)) {
      const name = element.toLowerCase();
      if (taggedBuffIds(element).has(id)) {
        model.proc(state, `${name}-buff-added`, source);
        if (owner === 'boss') {
          model.proc(state, `monster-${name}-buff-added`, source);
        }

        if (byPlayer) {
          model.proc(state, `player-${name}-buff-added`, source);
          if (element === 'Light') {
            model.proc(state, 'player-light-buff', source);
          }

          if (owner === 'boss') {
            model.proc(state, `player-${name}-buff-added-to-monster`, source);
            model.proc(state, `player-or-summon-${name}-buff-added-to-monster`, source);
          }
        }
      }

      if (byPlayer && taggedBuffIds(`${element}Mark1`).has(id)) {
        model.proc(state, `own-${name}-mark-1-applied`, source, [], source);
        model.proc(state, `player-${name}-mark-1-applied`, source);
      }
    }
  }

  const buffApi = (state: State): RecordRuleBuffs => ({
    add(owner, id, source = owner) {
      if (!contexts[source]) throw new Error(`Missing buff source ${source}`);
      const definition = model.buffValue(id, source);

      if (changesAttribute(id, source, EFFECT_TYPE.cooldown)) {
        model.cooldownBuffIds.add(id);
      }
      if (changesAttribute(id, source, EFFECT_TYPE.playerAttribute)) {
        model.energyBuffIds.add(id);
      }
      // The resolved value row has a level-specific ID. Buff identity remains
      // the base Buff ID for remove/count and subsequent level resolution.
      const previous = state.buffs;
      const facts = buffFacts(id);

      state.buffs = addCombatBuff(
        state.buffs,
        { ...definition, Id: id, ValueId: definition.Id, GroupId: facts.group },
        owner,
        source,
        time(state),
      );
      // A refused addition at the stack/instance/group limit raises no native
      // ACTOR_GET_BUFF event. Do not grant wish stacks or listener procs for it.
      if (state.buffs === previous) return;
      model.queueRecordEvent(state, {
        kind: 'buff',
        actor: source,
        owner,
        buff: id,
        buffTags: facts.tags,
      });

      if (lightMarkBuffs.has(id)) {
        if (state.records && party.includes(source)) {
          state.records = records.applyLightMark(state.records, buffApi(state), source);
        }
        model.characters.tilia?.lightMarkApplied(state, source);
      }

      announceBuff(state, owner, id, source);
    },

    remove(owner, id) {
      const had = combatBuffCount(state.buffs, owner, id, time(state));
      state.buffs = removeCombatBuff(state.buffs, owner, id);

      if (had) {
        model.queueRecordEvent(state, {
          kind: 'remove',
          actor: owner.split('#')[0]!,
          owner,
          buff: id,
        });
      }
    },

    count: (owner, id) => combatBuffCount(state.buffs, owner, id, time(state)),
  });

  const hasBuffTag = (state: State, owner: string, tag: string) => {
    const ids = taggedBuffIds(tag);
    const now = time(state);

    for (const key in state.buffs) {
      const buff = state.buffs[key]!;

      if (buff.owner === owner && ids.has(buff.id) && (buff.expires === null || buff.expires > now))
        return true;
    }

    return false;
  };

  /** Add the owner's active buffs to a set of base attributes. */
  const withBuffs = (
    state: State,
    owner: string,
    source: ResolvedCombatAttributes,
    damageType?: number,
    conditions?: CombatConditionFacts,
    fromSnapshot?: boolean,
  ) =>
    collectCombatBuffAttributes(
      source.attributes,
      owner,
      state.buffs,
      time(state),
      tables.buffDefinitions,
      tables.buffValues,
      tables.effects,
      tables.effectValues,
      contexts,
      damageType === undefined ? undefined : { damageType, conditions },
      source.scoped,
      fromSnapshot,
    );

  function attributes(
    state: State,
    actor: string,
    damageType?: number,
    conditions?: CombatConditionFacts,
  ) {
    let source: ResolvedCombatAttributes =
      actor === 'boss' ? { attributes: state.boss!.attributes, scoped: [] } : model.base[actor]!;

    if (nativeRecords.enabled && actor !== 'boss') {
      for (const id of nativeRecords.staticEffects(
        actor,
        model.recordConditions(state, actor),
        tables.effects,
        tables.effectValues,
      )) {
        source = model.applyEffect(source, id, actor);
      }
    }

    const resolved = withBuffs(state, actor, source, damageType, conditions);

    return source.cooldowns?.length
      ? { ...resolved, cooldowns: [...source.cooldowns, ...(resolved.cooldowns ?? [])] }
      : resolved;
  }

  /** Cooldown changes stay the same until a buff is changed or runs out. */
  const cooldownCache = new WeakMap<
    CombatBuffState,
    Record<string, { until: number; changes: CombatCooldownChange[] }>
  >();

  /** Cooldown changes of an actor, from its build and its active buffs. */
  function cooldownChanges(state: State, actor: string): CombatCooldownChange[] {
    let cached = cooldownCache.get(state.buffs);
    if (!cached) {
      cached = {};
      cooldownCache.set(state.buffs, cached);
    }

    const now = time(state);
    const entry = cached[actor];

    if (entry && now < entry.until) return entry.changes;
    const base = model.base[actor]!;
    const buffs = Object.values(state.buffs).filter((buff) => buff.owner === actor);
    const canChange =
      base.cooldowns?.length || buffs.some((buff) => model.cooldownBuffIds.has(buff.id));
    const changes = canChange
      ? [...(base.cooldowns ?? []), ...(withBuffs(state, actor, base).cooldowns ?? [])]
      : [];
    const ends = buffs.map((buff) => buff.expires ?? Infinity).filter((expires) => expires > now);

    cached[actor] = { until: Math.min(...ends), changes };

    return changes;
  }

  const attribute = (state: State, actor: string, type: number) =>
    readCombatAttribute(attributes(state, actor).attributes, type, tables.attributeLimits);

  function summonAttributes(
    state: State,
    key: string,
    damageType?: number,
    conditions?: CombatConditionFacts,
  ) {
    const summon = state.summons?.[key];
    if (!summon) throw new Error(`Missing native summon ${key}`);

    return withBuffs(state, key, summon.attributes, damageType, conditions);
  }

  function addShield(
    state: State,
    id: number,
    owner: string,
    source: string,
    api?: Api,
    extraSeconds = 0,
  ) {
    state.shields = addCombatShield(state.shields ?? {}, id, owner, source, time(state), {
      definitions: tables.shieldDefinitions,
      values: tables.shieldValues,
      levels: contexts,
      limits: tables.attributeLimits,
      attributes: (actor) => attributes(state, actor).attributes,
      hp: (actor) => (actor === 'boss' ? state.boss!.hp : attribute(state, actor, ATTRIBUTE.maxHp)),
    });
    if (extraSeconds) {
      state.shields = extendCombatShield(state.shields, id, owner, extraSeconds, time(state));
    }
    api?.schedule(
      { kind: 'shield-change', actor: source, data: { id, owner, source, added: 1 } },
      0,
    );
  }

  const hasShield = (state: State, owner: string) =>
    combatShieldTotal(state.shields ?? {}, owner, time(state)) > 0;

  return {
    buffApi,
    hasBuffTag,
    attributes,
    attribute,
    cooldownChanges,
    summonAttributes,
    snapshotAttributes: (
      state: State,
      owner: string,
      snapshot: ResolvedCombatAttributes,
      damageType: number,
      conditions: CombatConditionFacts,
    ) => withBuffs(state, owner, snapshot, damageType, conditions, true),
    addShield,
    hasShield,

    /** One raid ability swaps a boss buff while the main character is shielded. */
    syncBossShield(state: State) {
      if (boss.ability === SHIELD_BOSS_ABILITY) {
        syncRaidAbilityShield(boss, hasShield(state, main), buffApi(state));
      }
    },
  };
}
