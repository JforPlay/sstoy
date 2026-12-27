/**
 * Combat Model: Hits
 * Resolves one hit from its conditions to damage and follow-up effects
 */

import { readCombatAttribute } from '../damage/attributes';
import { damageRaidBoss, raidAbilityHit } from '../engine/boss';
import { reviewedBreakthroughRules } from '../characters/registry';
import { calculateResolvedCombatHit } from '../damage/calculator';
import type { DiscOnce } from '../records/runtime';
import type { ResolvedCombatAttributes } from '../effects/effects';
import { resolveCombatHit } from '../damage/hit';
import { ATTRIBUTE, ELEMENT_TAGS, HIT_FEATURE, MARK_BUFF } from '../common/ids';
import type { RuntimeEvent } from '../engine/runtime';
import type { SupportCombatHit } from '../characters/adapter';
import { recordHitDiagnostics } from './diagnostics';
import type { Api, CombatModel, HitScope, OnceAttribute, State } from './model';
import { createProcListeners } from './procs';
import { hitEntity } from './records';

// =============================================================================
// TYPES
// =============================================================================

type HitResult = ReturnType<typeof calculateResolvedCombatHit>;

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Hit definitions from this effect type on deal no damage.
 */
const EFFECT_NO_DAMAGE = 5;
const EFFECT_FEATURE_ONLY = 6;
const EFFECT_REPLACEABLE = 7;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Order of a hit: receive attack, before-hit attributes, settlement, damage,
 * then the after-hit listeners, marks, records and buff features.
 */
export function createHitRules(model: CombatModel) {
  const { tables, options, main, boss, time, adapters, contexts, calculation } = model;
  const procListeners = createProcListeners(model.build);
  const adapterEntries = Object.entries(adapters);
  const partyListensToCrits = adapterEntries.some(([, adapter]) => adapter.partyCrit);

  function resolveHit(state: State, event: RuntimeEvent, api: Api): void {
    if (isSharedImmune(state, event)) return;
    const definition = tables.hits[event.hitId!];

    if (!definition) throw new Error(`Missing actual hit ${event.hitId}`);
    const hit = resolveCombatHit(definition, contexts[event.scalingActor ?? event.actor]!);
    const slot = definition.SkillSlotType ?? 0;
    const info: SupportCombatHit = {
      actor: event.actor,
      damageType: hit.damageType,
      element: hit.element,
      slot,
      tags: hit.tags,
    };

    if (event.weaponId !== undefined) {
      info.weaponId = event.weaponId;
    }
    if (typeof event.data?.weapon === 'string') {
      info.weapon = event.data.weapon;
    }
    if (typeof event.data?.tagUid === 'number') {
      info.tagUid = event.data.tagUid;
    }

    model.syncBossShield(state);
    const entity = hitEntity(event);
    const scope: HitScope = {
      state,
      api,
      event,
      attacker: entity === undefined ? event.actor : `${event.actor}#${Number(entity)}`,
      definition,
      hit,
      info,
      facts: { damageType: hit.damageType, element: hit.element, slot },
      conditions: () => model.hitConditions(state, event, hit, definition),
    };

    if (entity !== undefined) {
      resolveSummonHit(scope, Number(entity));
    } else {
      resolveActorHit(scope);
    }
  }

  /** Areas of one group share an immunity window after each hit. */
  function isSharedImmune(state: State, { data }: RuntimeEvent): boolean {
    if (data?.immunityGroup === undefined) return false;
    const duration =
      Number(data.immunityDuration) || tables.timings.rules.Combat_HitboxDamageImmuneDuration!;

    if (!Number.isFinite(duration)) throw new Error('Missing shared area hit immunity');
    const key = `area-immunity:${data.immunityGroup}:boss`;
    const last = state.script[key];

    if (typeof last === 'number' && time(state) <= last + duration + 1e-9) return true;
    state.script[key] = time(state);

    return false;
  }

  /** Hit listeners of breakthrough procs: the attacker's own, or everyone's. */
  const hitProc = (
    { state, event, hit, facts }: HitScope,
    name: string,
    listeners: 'own' | 'party' | 'others',
  ) =>
    model.proc(
      state,
      name,
      event.actor,
      hit.tags,
      listeners === 'own' ? event.actor : undefined,
      listeners === 'others' ? event.actor : undefined,
      facts,
    );

  function sourceAttributes({
    state,
    event,
    attacker,
    hit,
    conditions,
  }: HitScope): ResolvedCombatAttributes {
    if (event.snapshot) {
      return model.snapshotAttributes(state, attacker, event.snapshot, hit.damageType, conditions);
    }
    return attacker === event.actor
      ? model.attributes(state, attacker, hit.damageType, conditions)
      : model.summonAttributes(state, attacker, hit.damageType, conditions);
  }

  const withOnce = (
    attributes: ResolvedCombatAttributes,
    additions: (OnceAttribute | DiscOnce)[],
  ) => additions.reduce((result, once) => model.addOnce(result, once), attributes);

  /** Let records react before the hit and add what they grant to either side. */
  function applyRecords(scope: HitScope, source: ResolvedCombatAttributes) {
    const { state, api, event, attacker, info, hit, conditions } = scope;
    const summon = attacker === event.actor ? {} : { owner: event.actor, entity: attacker };
    const granted = model.recordEvent(state, api, {
      kind: 'before',
      actor: event.actor,
      ...summon,
      hit: info,
    });
    const grant = (attributes: ResolvedCombatAttributes, owner: string, once: DiscOnce[]) =>
      granted.attributes
        .filter((effect) => effect.target === owner)
        .reduce(
          (result, effect) => model.applyEffect(result, effect.id, event.actor),
          withOnce(attributes, once),
        );

    return {
      source: grant(
        source,
        attacker,
        granted.once.filter((once) => !once.target),
      ),
      target: grant(
        model.attributes(state, 'boss', hit.damageType, conditions),
        'boss',
        granted.once.filter((once) => once.target),
      ),
    };
  }

  function dealDamage(
    scope: HitScope,
    { average }: HitResult,
    source: ResolvedCombatAttributes,
  ): void {
    const { state, api, event, attacker, definition, hit } = scope;

    api.damage(average);

    if (average > 0) {
      const key = `${attacker}:${definition.Id}`;
      state.hitCounts ??= {};
      state.hitCounts[key] = (state.hitCounts[key] ?? 0) + 1;
    }

    const buffs = model.buffApi(state);
    const toughness = readCombatAttribute(
      source.attributes,
      ATTRIBUTE.toughnessDamage,
      tables.attributeLimits,
    );

    state.boss = damageRaidBoss(state.boss!, boss, average, toughness, time(state), buffs);
    // Only party members gain SP from their hits; summons do not.
    if (hit.energy && attacker === event.actor) {
      api.hitSp({ ...event, skillKey: hit.skillKey }, hit.energy);
    }
    const role = event.actor === main ? 'main' : 'support';

    state.boss = raidAbilityHit(
      state.boss,
      boss,
      hit.damageType,
      time(state),
      buffs,
      average > 0 ? role : undefined,
    );
  }

  /** A native summon is not its owner: no player-only P5/P7/P42, record hit
   * counters, player SP, or support main-hit events are dispatched. */
  function resolveSummonHit(scope: HitScope, entity: number): void {
    const { state, api, event, attacker, definition, info } = scope;
    const { actor } = event;
    const adapter = adapters[actor];

    model.runHook(state, api, actor, 'prepareMinionHit', entity, info);
    let source = sourceAttributes(scope);
    const once =
      adapter?.beforeMinionHit?.(
        state.supportScripts![actor]!,
        model.supportApi(state, api, actor),
        entity,
        info,
      ) ?? [];

    source = withOnce(
      source,
      once.map((extra) => ({ ...extra, source: extra.source ?? actor })),
    );
    source = withOnce(source, hitProc(scope, 'before-player-or-minion-hit', 'party'));
    source = withOnce(source, hitProc(scope, 'before-own-or-minion-hit', 'own'));

    const resolved = applyRecords(scope, source);
    const result = calculateResolvedCombatHit(
      definition,
      contexts[event.scalingActor ?? actor]!,
      resolved.source,
      resolved.target,
      calculation,
      false,
    );

    dealDamage(scope, result, resolved.source);
    model.recordEvent(state, api, {
      kind: 'hit',
      actor,
      owner: actor,
      entity: attacker,
      hit: info,
    });

    if (adapter?.afterMinionHit) {
      const crit = model.supportApi(state, api, actor).randomPercent() <= result.critChance * 100;
      model.runHook(state, api, actor, 'afterMinionHit', entity, info, crit);
    }

    resolveAdapterMark(scope);
    const { feature, featureFlags = 0 } = event;

    if (feature && featureFlags & HIT_FEATURE.addToSelf) {
      for (const buff of feature.buffIdsForSelf ?? []) {
        model.buffApi(state).add(attacker, buff, actor);
      }
      for (const buff of feature.buffIdsForTarget ?? []) {
        model.buffApi(state).add('boss', buff, actor);
      }
    }
  }

  function resolveActorHit(scope: HitScope): void {
    const { state, api, event, definition, hit, info } = scope;

    model.characters.byActor[event.actor]?.attacked?.(scope);
    model.runHook(state, api, event.actor, 'attacked', hit.tags, info);

    if ((definition.EffectType ?? 1) >= EFFECT_NO_DAMAGE) {
      resolveNoDamageHit(scope);
      return;
    }

    const onceAttributes = collectOnceAttributes(scope);
    const { source, target } = applyRecords(
      scope,
      withOnce(sourceAttributes(scope), onceAttributes),
    );
    const result = calculateResolvedCombatHit(
      definition,
      contexts[event.scalingActor ?? event.actor]!,
      source,
      target,
      calculation,
    );

    if (options.diagnostics) {
      recordHitDiagnostics(model, scope, source, target, onceAttributes, result);
    }
    rollCritical(scope, result.critChance);
    dealDamage(scope, result, source);
    notifyHit(scope);
  }

  /** ReceiveAttack also fires for native non-damaging hitboxes, but BeforeHit,
   * SP gain, critical and damage-post listeners do not. Effect 7 first applies
   * its features, then dispatches NO_DAMAGE; character scripts may
   * synchronously issue a fresh owner hit. */
  function resolveNoDamageHit({ state, api, event, definition }: HitScope): void {
    const type = definition.EffectType;

    if (type === EFFECT_FEATURE_ONLY || type === EFFECT_REPLACEABLE) {
      applyHitFeatures(state, event);
    }
    if (type !== EFFECT_REPLACEABLE) return;
    const hitId = adapters[event.actor]?.replaceNoDamageHit?.(event.hitId!);

    if (!hitId) return;

    const {
      immunityGroup: _group,
      immunityDuration: _duration,
      weapon: _weapon,
      ...data
    } = event.data ?? {};
    const replacement: RuntimeEvent = {
      ...event,
      hitId,
      snapshot: undefined,
      feature: undefined,
      featureFlags: 0,
      additionalAttributes: undefined,
      addBuffsAfterHit: undefined,
      removeBuffsAfterHit: undefined,
      data,
    };

    resolveHit(state, replacement, api);
  }

  /** Attributes that characters add to this hit only, in native event order. */
  function collectOnceAttributes(scope: HitScope): OnceAttribute[] {
    const { state, api, event, hit, info } = scope;
    const { actor } = event;
    const adapter = adapters[actor];
    const collected: OnceAttribute[] = (event.additionalAttributes ?? []).map((once) => ({
      ...once,
      source: once.source ?? actor,
    }));

    for (const character of model.characters.members) {
      collected.push(...character.beforeHit(scope));
    }
    collected.push(
      ...hitProc(scope, 'before-own-hit', 'own'),
      ...hitProc(scope, 'before-party-hit', 'party'),
      ...hitProc(scope, 'before-other-party-hit', 'others'),
      ...hitProc(scope, 'before-player-or-minion-hit', 'party'),
      ...hitProc(scope, 'before-own-or-minion-hit', 'own'),
    );
    model.runHook(state, api, actor, 'prepareHit', hit.tags);

    if (adapter?.beforeHit) {
      for (const once of adapter.beforeHit(
        state.supportScripts![actor]!,
        model.supportApi(state, api, actor),
        hit.tags,
      )) {
        collected.push({ ...once, source: actor });
      }
    }

    model.notifyAdapters(state, api, 'preparePartyHit', info);

    for (const [id, listener] of adapterEntries) {
      if (listener.beforePartyHit) {
        for (const once of listener.beforePartyHit(
          state.supportScripts![id]!,
          model.supportApi(state, api, id),
          info,
        )) {
          collected.push({ ...once, source: once.source ?? id });
        }
      }
    }

    // Native BeforeSettlement is after BeforeHit but before GetBothAllInfo /
    // CalculateDamage. Buff changes here affect this hit; once attributes
    // already selected in BeforeHit survive without re-running their gates.
    collected.push(
      ...hitProc(scope, 'before-own-settlement', 'own'),
      ...hitProc(scope, 'before-party-settlement', 'party'),
    );
    model.notifyAdapters(state, api, 'beforePartySettlement', info);

    return collected;
  }

  const listensToCrit = (actor: string) =>
    Boolean(adapters[actor]?.crit) ||
    partyListensToCrits ||
    procListeners.some((listener) =>
      (reviewedBreakthroughRules[listener.character] ?? []).some(
        (rule) =>
          listener.breakthrough >= (rule.breakthrough ?? 0) &&
          (rule.event === 'party-crit' || (rule.event === 'own-crit' && listener.actor === actor)),
      ),
    );

  /** The native crit event occurs after GetBothAllInfo, before RealDamage /
   * ReceiveDamage. The hit keeps its captured attributes, but resources and
   * buffs change before damage-post listeners see the hit. Damage itself uses
   * the average, so nothing is rolled unless somebody listens. */
  function rollCritical(scope: HitScope, critChance: number): void {
    const { state, api, event, info } = scope;

    if (!listensToCrit(event.actor)) return;
    if (model.supportApi(state, api, event.actor).randomPercent() > critChance * 100) return;
    hitProc(scope, 'own-crit', 'own');
    hitProc(scope, 'party-crit', 'party');
    model.runHook(state, api, event.actor, 'crit', info);
    model.notifyAdapters(state, api, 'partyCrit', info);
  }

  function notifyHit(scope: HitScope): void {
    const { state, api, event, hit, info } = scope;
    const { actor } = event;
    const { characters } = model;
    const lightMarked = () =>
      model.buffApi(state).count('boss', MARK_BUFF.light) ||
      model.buffApi(state).count('boss', MARK_BUFF.lightSecond);

    if (lightMarked()) {
      characters.tilia?.markedTargetHit(state, api, actor);
    }
    if (lightMarked()) {
      model.proc(state, 'marked-target-hit', actor);
    }
    hitProc(scope, 'own-hit', 'own');
    hitProc(scope, 'party-hit', 'party');
    model.notifyAdapters(state, api, 'partyHit', info);
    if (actor === main) {
      model.notifyAdapters(state, api, 'mainHit');
    }
    model.runHook(state, api, actor, 'afterHit', hit.tags, info);
    resolveAdapterMark(scope);
    characters.byActor[actor]?.afterHit(scope);
    if (actor === main) {
      characters.hotaru?.mainHit(scope);
    }

    const buffs = model.buffApi(state);

    state.records = model.records.hit(
      state.records!,
      buffs,
      actor,
      'boss',
      hit.damageType,
      info.slot,
    );
    model.recordEvent(state, api, { kind: 'hit', actor, hit: info });
    applyHitFeatures(state, event);
    for (const buff of event.addBuffsAfterHit ?? []) {
      buffs.add(buff.owner, buff.id, actor);
    }
    for (const buff of event.removeBuffsAfterHit ?? []) {
      buffs.remove(buff.owner, buff.id);
    }
  }

  const markReady = (state: State, key: string): boolean =>
    state.script[key] === undefined ||
    time(state) - Number(state.script[key]) > tables.timings.rules.TriggerElementMarkCD!;

  /** Trigger the boss's element mark if this hit of an adapter character can. */
  function resolveAdapterMark({ state, api, event, hit }: HitScope): void {
    const { actor } = event;
    const adapter = adapters[actor];

    if (!adapter?.mark) return;
    const context = model.supportApi(state, api, actor);
    const mark = adapter.mark(hit.tags, state.supportScripts![actor]!, context);

    if (!mark) return;
    const buffs = model.buffApi(state);
    const element = ELEMENT_TAGS[mark.element]!;
    const markIds = [...model.taggedBuffIds(mark.buffTag ?? element)];
    const cooldownKey = `mark:${actor}`;

    if (!markIds.some((id) => buffs.count('boss', id) > 0) || !markReady(state, cooldownKey)) {
      return;
    }

    const variant = mark.variant ?? 1;

    model.runHook(state, api, actor, 'beforeMark', hit.tags);
    const name = `before-own-${element.toLowerCase()}-mark`;

    model.proc(state, name, actor, hit.tags, actor);
    model.proc(state, `${name}-${variant}`, actor, hit.tags, actor);

    if (!mark.removeAfterHit) {
      for (const id of markIds) {
        buffs.remove('boss', id);
      }
    }

    state.script[cooldownKey] = time(state);
    for (const id of [mark.applyBuff ?? []].flat()) {
      buffs.add('boss', id, actor);
    }

    if (mark.area) {
      let position = {};
      if (mark.radius) {
        const angle = (context.randomPercent() / 100) * Math.PI * 2;
        position = {
          x: options.distance + Math.cos(angle) * mark.radius,
          z: Math.sin(angle) * mark.radius,
        };
      }

      model.spawnWeapon(state, api, actor, mark.area, { travelDistance: 0, ...position });
    } else if (mark.hit) {
      const onBoss = (ids?: number[]) => ids?.map((id) => ({ owner: 'boss', id }));
      api.schedule(
        {
          kind: 'impact',
          actor,
          hitId: mark.hit,
          priority: 0,
          addBuffsAfterHit: onBoss(mark.afterHitBuffs),
          removeBuffsAfterHit: mark.removeAfterHit ? onBoss(markIds) : undefined,
        },
        0,
      );
    } else {
      throw new Error(`Missing mark damage handler ${actor}`);
    }

    api.schedule(
      {
        kind: 'support-mark-triggered',
        actor,
        data: { element: mark.element, variant, own: 1, tags: hit.tags.join(',') },
      },
      0,
    );
  }

  /** Buff changes that the hit itself carries. */
  function applyHitFeatures(
    state: State,
    { actor, feature, featureFlags = 0 }: RuntimeEvent,
  ): void {
    if (!feature) return;
    const buffs = model.buffApi(state);
    const listed = (flag: number, ids?: number[]) => (featureFlags & flag ? (ids ?? []) : []);

    for (const id of listed(HIT_FEATURE.addToSelf, feature.buffIdsForSelf)) {
      buffs.add(actor, id, actor);
    }
    for (const id of listed(HIT_FEATURE.addToTarget, feature.buffIdsForTarget)) {
      buffs.add('boss', id, actor);
    }
    for (const id of listed(HIT_FEATURE.removeFromSelf, feature.removeBuffIdsForSelf)) {
      buffs.remove(actor, id);
    }
    for (const id of listed(HIT_FEATURE.removeFromTarget, feature.removeBuffIdsForTarget)) {
      buffs.remove('boss', id);
    }
  }

  return { resolveHit, resolveAdapterMark, applyHitFeatures, markReady };
}
