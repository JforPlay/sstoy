/**
 * Combat Model: Records
 * Sends combat events to the records and builds effect conditions
 */

import { combatActorPresent } from '../engine/presence';
import type { CombatConditionContext, ConditionActor, ConditionBuff } from '../effects/conditions';
import type { DiscEvent } from '../records/runtime';
import { cacheByBuffs } from './buff-cache';
import type { CombatHitDefinition } from '../damage/hit';
import { ATTRIBUTE } from '../common/ids';
import type { RuntimeEvent } from '../engine/runtime';
import { combatShieldTotal } from '../effects/shields';
import { readCombatAttribute } from '../damage/attributes';
import type { Api, CombatModel, ResolvedHit, State } from './model';

// =============================================================================
// CONSTANTS
// =============================================================================

const EVENT_QUEUE = 'records:events';
const EMPTY_QUEUE = '[]';
const MAX_CHAINED_EVENTS = 1000;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Entity that dealt a hit: the actor itself or one of its summons.
 */
export function hitEntity(event: RuntimeEvent) {
  return event.data?.minionEntity ?? event.data?.independentEntity;
}

/**
 * Condition facts of buff effects and records, and the record event queue.
 */
export function createRecordEvents(model: CombatModel) {
  const { tables, party, main, boss, options, time, buffFacts, nativeRecords } = model;
  const bossMonster = tables.bossTables.monsters[boss.monsterId];
  const bossElement = tables.bossTables.adjustments[boss.monsterId]?.EET ?? 0;

  const buffsByOwner = cacheByBuffs((state) => {
    const byOwner = new Map<string, ConditionBuff[]>();
    const now = time(state);

    for (const buff of Object.values(state.buffs)) {
      if (buff.expires !== null && buff.expires <= now) continue;
      const list = byOwner.get(buff.owner) ?? [];
      const facts = buffFacts(buff.id);

      list.push({ id: buff.id, group: facts.group, stacks: buff.stacks, tags: facts.tags });
      byOwner.set(buff.owner, list);
    }

    return byOwner;
  });

  function activeBuffs(state: State) {
    const byOwner = buffsByOwner(state);
    return (owner: string) => byOwner.get(owner) ?? [];
  }

  function partyMembers(
    state: State,
    buffs: (owner: string) => ConditionBuff[],
    hp: (id: string) => number,
  ): ConditionActor[] {
    return party.map((id) => {
      const character = tables.characters[Number(id)]!;
      const pool = state.sp.ledger.pools[id]!;

      return {
        id,
        player: true,
        main: id === main,
        hp: hp(id),
        hpFraction: 1,
        element: character.EET ?? 0,
        job: character.Class ?? 0,
        faction: character.Faction ?? 0,
        active: combatActorPresent(state, id, main, time(state)),
        broken: false,
        spPercent: pool.capacity ? (pool.value / pool.capacity) * 100 : 0,
        buffs: buffs(id),
        shield: combatShieldTotal(state.shields ?? {}, id, time(state)),
      };
    });
  }

  const bossActor = (state: State, buffs: (owner: string) => ConditionBuff[]): ConditionActor => ({
    id: 'boss',
    player: false,
    main: false,
    hp: state.boss?.hp ?? 1,
    hpFraction: state.boss ? state.boss.hp / state.boss.maxHp : 1,
    element: bossElement,
    job: 0,
    faction: bossMonster?.Faction ?? 0,
    active: true,
    broken: Boolean(state.boss && state.boss.brokenUntil > time(state)),
    spPercent: 0,
    buffs: buffs('boss'),
    weakElements: boss.weakElements,
  });

  const aliveSummons = (state: State) =>
    Object.entries(state.summons ?? {})
      .filter(([, summon]) => summon.alive)
      .map(([id, summon]) => ({ actor: id, owner: summon.owner, friendly: true }));

  function recordConditions(
    state: State,
    actor: string,
    event?: DiscEvent,
  ): CombatConditionContext {
    const buffs = activeBuffs(state);
    const summons = aliveSummons(state);
    // HP stays a full-HP placeholder because reading attributes here would
    // re-enter record evaluation.
    const actors = partyMembers(state, buffs, () => 1);

    actors.push({ ...bossActor(state, buffs), monsterEpic: bossMonster?.EpicLv });

    for (const summon of summons) {
      const owner = actors.find((entry) => entry.id === summon.owner)!;
      actors.push({
        ...owner,
        id: summon.actor,
        player: false,
        main: false,
        buffs: buffs(summon.actor),
      });
    }

    const context: CombatConditionContext = {
      owner: actor,
      source: actor,
      enemy: 'boss',
      actors,
      summons,
      distance: (from, to) => (from === to ? 0 : options.distance),
    };

    if (event?.hit) {
      context.hit = {
        id: 0,
        damageType: event.hit.damageType,
        slot: event.hit.slot,
        elements: [event.hit.element],
        distanceType: 0,
        tags: event.hit.tags,
      };
    }

    if (event?.slot) {
      context.skill = { id: 0, slot: event.slot };
    }

    if (event?.buff) {
      const id = event.buff;
      context.buff = buffs(event.owner ?? actor).find((buff) => buff.id === id) ?? {
        id,
        group: 0,
        stacks: 0,
        tags: buffFacts(id).tags,
      };
    }

    if (event?.kind === 'mark') {
      context.mark = { element: event.element ?? 0, tag: 0 };
    }

    return context;
  }

  function hitConditions(
    state: State,
    event: RuntimeEvent,
    hit: ResolvedHit,
    definition: CombatHitDefinition,
  ): CombatConditionContext {
    const buffs = activeBuffs(state);
    const actors = partyMembers(state, buffs, (id) => model.attribute(state, id, ATTRIBUTE.maxHp));

    actors.push(bossActor(state, buffs));

    for (const [id, summon] of Object.entries(state.summons ?? {})) {
      const character = tables.characters[Number(summon.owner)]!;
      actors.push({
        id,
        player: false,
        main: false,
        hp: readCombatAttribute(
          summon.attributes.attributes,
          ATTRIBUTE.maxHp,
          tables.attributeLimits,
        ),
        hpFraction: 1,
        element: character.EET ?? 0,
        job: character.Class ?? 0,
        faction: character.Faction ?? 0,
        active: true,
        broken: false,
        spPercent: 0,
        buffs: buffs(id),
      });
    }

    const entity = hitEntity(event);
    const owner = entity === undefined ? event.actor : `${event.actor}#${entity}`;

    return {
      owner,
      source: owner,
      enemy: 'boss',
      actors,
      summons: aliveSummons(state),
      hit: {
        id: definition.Id,
        damageType: hit.damageType,
        slot: definition.SkillSlotType ?? 0,
        elements: [hit.element],
        distanceType: definition.DistanceType ?? 0,
        tags: hit.tags,
      },
      distance: (from, to) =>
        from !== to && (from === 'boss' || to === 'boss') ? options.distance : 0,
    };
  }

  /** Buff changes raised while a record is evaluated wait for recordEvent. */
  function queueRecordEvent(state: State, event: DiscEvent) {
    if (!nativeRecords.enabled) return;
    const pending = readQueue(state);

    pending.push(
      event.buff && !event.buffTags ? { ...event, buffTags: buffFacts(event.buff).tags } : event,
    );
    state.script[EVENT_QUEUE] = JSON.stringify(pending);
  }

  function readQueue(state: State): DiscEvent[] {
    const queue = state.script[EVENT_QUEUE] ?? EMPTY_QUEUE;
    return queue === EMPTY_QUEUE ? [] : JSON.parse(String(queue));
  }

  const processRecords = (state: State, api: Api, event: DiscEvent, conditionActor: string) =>
    nativeRecords.process(
      state,
      event,
      model.supportApi(state, api, event.actor.split('#')[0]!),
      nativeRecords.usesConditions(event.kind, tables.effects, tables.effectValues)
        ? recordConditions(state, conditionActor, event)
        : undefined,
      tables.effects,
      tables.effectValues,
    );

  function recordEvent(state: State, api: Api, event: DiscEvent) {
    if (!nativeRecords.enabled) return { once: [], attributes: [] };
    const result = processRecords(state, api, event, event.entity ?? event.actor);
    for (let round = 1; ; round++) {
      const pending = readQueue(state);

      if (!pending.length) return result;
      if (round > MAX_CHAINED_EVENTS) throw new Error('레코드 버프 이벤트가 순환합니다.');
      state.script[EVENT_QUEUE] = EMPTY_QUEUE;
      for (const next of pending) {
        processRecords(state, api, next, next.actor);
      }
    }
  }

  return { recordConditions, hitConditions, queueRecordEvent, recordEvent };
}
