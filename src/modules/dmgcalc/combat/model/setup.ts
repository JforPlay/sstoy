/**
 * Combat Model: Setup
 * Prepares the build, boss, records and table lookups
 */

import { raidBossProfile } from '../engine/boss';
import { prepareCombatBuild, type CombatBuildExample } from '../build/build';
import { combatCalculationRules } from '../damage/calculator';
import { resolveCombatCombo } from '../engine/combos';
import { combatDiscHandlers } from '../records/handlers';
import { createCombatDiscRuntime } from '../records/runtime';
import {
  addOnceCombatAttributes,
  applyCombatAttributeEffect,
  staticPotentialEffects,
  type ResolvedCombatAttributes,
} from '../effects/effects';
import { ELEMENT } from '../common/ids';
import { createRecordRules } from '../records/light-rules';
import type { CombatRuntimeState } from '../engine/runtime';
import { combatTagHash } from '../common/tags';
import type { CompiledCombo } from '../engine/timeline';
import { getCombatValue, type CombatLevelContext } from '../build/level-values';
import { assertSupportedParty, createPartyAdapters } from './adapters';
import type { CombatOptions, CombatTables } from './types';

// =============================================================================
// TYPES
// =============================================================================

export type CombatModelSetup = ReturnType<typeof createModelSetup>;

// =============================================================================
// CONSTANTS
// =============================================================================

const FPS = 60;
const SUPPORTED_BOSS_ABILITIES = [100023, 100024, 100025, 100026, 100027, 100028];

/**
 * Records with a hand-written rule set in combat-record-rules.
 */
const RULED_RECORDS = { waves: 214038, summer: 214039, star: 214066 } as const;

const RULED_CONCERTOS = {
  flash: 40661,
  sky: 40391,
  dance: 40381,
  tomorrow: 40662,
  footsteps: 40382,
  sunlight: 40392,
} as const;

const JOBS: Record<number, 'dealer' | 'balance' | 'support'> = {
  1: 'dealer',
  2: 'balance',
  3: 'support',
};

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Everything that stays fixed during a battle: party, boss, rules and table lookups.
 */
export function createModelSetup(
  example: CombatBuildExample,
  tables: CombatTables,
  options: CombatOptions,
) {
  const build = prepareCombatBuild(example, tables, options.actorLevels, options.skillLevels);
  const party = build.actors.map((actor) => String(actor.id));
  const main = party[0]!;
  const contexts = createLevelContexts(build);
  const { nativeRecords, records } = createRecords(example, tables, build, contexts, main);
  const lookups = createTableLookups(tables, contexts);

  const adapters = createPartyAdapters(build, tables, lookups.parameter);

  assertSupportedParty(build, adapters, options.distance, Boolean(example.live));

  const boss = raidBossProfile(options.boss, tables.bossTables, tables.timings.rules);

  if (!SUPPORTED_BOSS_ABILITIES.includes(boss.ability)) {
    throw new Error(`미지원 보스 효과: ${boss.ability}`);
  }

  const element = (actor: string) => tables.characters[Number(actor)]?.EET;
  const partyOfElement = (id: number) => party.filter((actor) => element(actor) === id);

  const base: Record<string, ResolvedCombatAttributes> = {};

  for (const { id, base: attributes } of build.actors) {
    const actor = String(id);
    base[actor] = [
      ...records.staticEffects(actor),
      ...staticPotentialEffects(contexts[actor]!.potentials, tables.potentials, tables.effects),
    ].reduce((result, effect) => lookups.applyEffect(result, effect, actor), attributes);
  }

  return {
    tables,
    options,
    build,
    fps: FPS,
    party,
    main,
    lightParty: partyOfElement(ELEMENT.light),
    partyOfElement,
    contexts,
    adapters,
    boss,
    /** Attributes before temporary buffs, by actor. */
    base,
    nativeRecords,
    records,
    calculation: combatCalculationRules(
      tables.config,
      tables.attributeLimits,
      tables.attributeSetLimits,
    ),
    /** Buffs seen so far that change cooldowns or SP gain; other buffs skip those queries. */
    cooldownBuffIds: new Set<number>(),
    energyBuffIds: new Set<number>(),
    time: (state: CombatRuntimeState) => state.tick / FPS,
    ...lookups,
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Collect the levels that skill and potential values depend on
 */
function createLevelContexts(
  build: ReturnType<typeof prepareCombatBuild>,
): Record<string, CombatLevelContext> {
  const partyPotentials = Object.assign(
    {},
    ...build.actors.map((actor) => actor.context.potentials),
  );
  const contexts: Record<string, CombatLevelContext> = Object.fromEntries(
    build.actors.map((actor) => [String(actor.id), { ...actor.context, partyPotentials }]),
  );

  contexts.boss = contexts[String(build.actors[0]!.id)]!;

  return contexts;
}

/**
 * Create the records and their runtime
 */
function createRecords(
  example: CombatBuildExample,
  tables: CombatTables,
  build: ReturnType<typeof prepareCombatBuild>,
  contexts: Record<string, CombatLevelContext>,
  main: string,
) {
  const selections = example.live?.records ?? example.records;
  const mainRecords = selections.slice(0, 3);
  const concertos = contexts[main]!.concertos;

  // Native GetDiscSkillLevel also resolves a skill ID. Several newer record
  // attributes use levelTypeData=6 with that ID rather than a secondary-skill
  // group: the selected main stage is level one, an active secondary stage
  // keeps its own Level.
  for (const selection of mainRecords) {
    const record = tables.recordRules?.[selection.id];
    const skill = record?.main.find((row) => row.Level === selection.limitBreak + 1);
    const stages = record?.secondary.filter((row) => concertos[row.GroupId] === row.Level) ?? [];
    const levels: Record<number, number> = {
      ...(skill ? { [skill.Id]: 1 } : {}),
      ...Object.fromEntries(stages.map((row) => [row.Id, row.Level])),
    };

    for (const context of Object.values(contexts)) {
      context.concertos = { ...context.concertos, ...levels };
    }
  }

  const nativeRecords = createCombatDiscRuntime(
    tables.recordRules ?? {},
    selections,
    concertos,
    combatDiscHandlers,
    Object.values(RULED_RECORDS),
  );
  const melody = (id: number) => {
    const record = mainRecords.find((record) => record.id === id);
    return record ? record.limitBreak + 1 : 0;
  };
  const concerto = (group: number) => concertos[group] ?? 0;
  const records = createRecordRules(
    {
      summer: melody(RULED_RECORDS.summer),
      waves: melody(RULED_RECORDS.waves),
      star: melody(RULED_RECORDS.star),
      flash: concerto(RULED_CONCERTOS.flash),
      sky: concerto(RULED_CONCERTOS.sky),
      dance: concerto(RULED_CONCERTOS.dance),
      tomorrow: concerto(RULED_CONCERTOS.tomorrow),
      footsteps: concerto(RULED_CONCERTOS.footsteps),
      sunlight: concerto(RULED_CONCERTOS.sunlight),
    },
    build.actors.map((actor) => {
      const character = tables.characters[actor.id];
      return {
        id: String(actor.id),
        light: character?.EET === ELEMENT.light,
        job: JOBS[character?.Class ?? 0] ?? 'dealer',
      };
    }),
    main,
  );

  return { nativeRecords, records };
}

/**
 * Create cached lookups for the data tables
 */
function createTableLookups(tables: CombatTables, contexts: Record<string, CombatLevelContext>) {
  const tagsOf = (row: object | undefined, prefix: string) =>
    Object.entries(row ?? {})
      .filter(([key]) => key.startsWith(prefix))
      .map(([, value]) => Number(value));

  // Definition tags never change during a search. Do not parse every table row
  // again for each actor, hit and cooldown query. Live stacks/expiry stay live.
  const buffFactsCache = new Map<number, { group: number; tags: number[] }>();
  const buffFacts = (id: number) => {
    let facts = buffFactsCache.get(id);
    if (!facts) {
      const row = tables.buffDefinitions[id] as { GroupId?: number } | undefined;
      facts = { group: Number(row?.GroupId ?? 0), tags: tagsOf(row, 'BuffTag') };
      buffFactsCache.set(id, facts);
    }

    return facts;
  };

  const taggedBuffCache = new Map<string, Set<number>>();
  const taggedBuffIds = (tag: string) => {
    let ids = taggedBuffCache.get(tag);
    if (!ids) {
      const hash = combatTagHash(tag);
      ids = new Set(
        Object.keys(tables.buffDefinitions)
          .map(Number)
          .filter((id) => buffFacts(id).tags.includes(hash)),
      );
      taggedBuffCache.set(tag, ids);
    }

    return ids;
  };

  const buffValue = (id: number, actor: string) =>
    getCombatValue(id, tables.buffDefinitions, tables.buffValues, contexts[actor]!);
  const effectValue = (id: number, actor: string) =>
    getCombatValue(id, tables.effects, tables.effectValues, contexts[actor]!);
  const parameter = (actor: string, id: number) =>
    getCombatValue(id, tables.parameters, tables.parameterValues, contexts[actor]!).CommonData /
    10000;

  const allWeapons = tables.timings.characters.flatMap((character) => character.weapons);
  const findWeapon = (name: string) => allWeapons.find((weapon) => weapon.name === name);

  const timing = (actor: number) =>
    tables.timings.characters.find((character) => character.id === actor)!;
  const comboCache = new Map<string, CompiledCombo>();
  const getCombo = (
    actor: number,
    tag: string | number[],
    index = 0,
    attackSpeed = 1,
    source?: string,
    group?: string,
  ): CompiledCombo => {
    const key = JSON.stringify([actor, tag, index, attackSpeed, source, group]);
    let combo = comboCache.get(key);

    if (!combo) {
      const detectInterval = tables.timings.rules.Combat_HitboxContinuousDamageDetectInterval!;
      combo = resolveCombatCombo(timing(actor), tag, index, attackSpeed, FPS, detectInterval, {
        source,
        group,
      });
      comboCache.set(key, combo);
    }

    return combo;
  };

  return {
    buffFacts,
    taggedBuffIds,
    buffValue,
    effectValue,
    parameter,
    allWeapons,
    findWeapon,
    timing,
    getCombo,
    shieldTags: (id: number) => tagsOf(tables.shieldDefinitions[id], 'ShieldTag'),
    applyEffect: (attributes: ResolvedCombatAttributes, id: number, actor: string) =>
      applyCombatAttributeEffect(attributes, effectValue(id, actor)),
    addOnce: (
      attributes: ResolvedCombatAttributes,
      once: { id: number; count: number; source: string },
    ) =>
      addOnceCombatAttributes(
        attributes,
        getCombatValue(once.id, tables.onceDefinitions, tables.onceValues, contexts[once.source]!),
        once.count,
      ),
  };
}
