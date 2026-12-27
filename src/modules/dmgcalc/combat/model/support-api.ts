/**
 * Combat Model: Character API
 * Functions that character rules can call during a battle
 */

import { readCombatAttribute } from '../damage/attributes';
import { damageRaidToughness } from '../engine/boss';
import { removeCombatBuff } from '../effects/buffs';
import type { ResolvedCombatAttributes } from '../effects/effects';
import { ACTION_FLAG, ATTRIBUTE, HIT_FEATURE } from '../common/ids';
import { combatActorPresent, combatActorResident } from '../engine/presence';
import { rollCombatPercent } from '../common/random';
import { hasCombatShieldTag } from '../effects/shields';
import type { IndependentCombatComboOptions, SupportCombatApi } from '../characters/adapter';
import { combatTagHash } from '../common/tags';
import { planCombatWeapon } from '../weapons/weapons';
import { createFieldRules } from './field';
import type { AdapterHook, Api, CombatModel, HookArguments, State } from './model';

// =============================================================================
// TYPES
// =============================================================================

type HookCall = (
  state: Record<string, unknown>,
  api: SupportCombatApi,
  ...args: unknown[]
) => Record<string, unknown>;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * The interface through which character adapters read and change the battle.
 */
export function createSupportApi(model: CombatModel) {
  const { tables, options, fps, main, party, lightParty, boss, time, adapters, allWeapons } = model;
  const { characters, attributeLimits } = tables;
  const adapterEntries = Object.entries(adapters);
  const field = createFieldRules(model);
  const actionOf = (actor: string, key: string) =>
    model.actions.find((action) => action.id === `${actor}:${key}`);
  const characterOf = (actor: string) => Number(actor.split('#')[0]);

  function assertParty(target: string, label: string) {
    if (!party.includes(target)) throw new Error(`Unknown ${label} target ${target}`);
  }

  function initialAttributes(
    state: State,
    actor: string,
    message: string,
  ): ResolvedCombatAttributes {
    const snapshot = state.initialAttributes?.[actor];
    if (!snapshot) throw new Error(`${message} ${actor}`);

    return snapshot;
  }

  /** Attack rhythm of a summoned monster, from its AI rows. */
  function summonAi(id: number) {
    const monster = tables.bossTables.monsters[id];
    const row = monster && tables.monsterAi?.[monster.FAId];

    if (!row) throw new Error(`Missing native summoned AI ${id}`);

    const branch = ((row.ActionBranchIds as number[]) ?? [])
      .map((branchId) => tables.monsterBranches?.[branchId])
      .find(
        (candidate) =>
          candidate && tables.skills[candidate.SkillId]?.FCPath?.includes('NormalAttack'),
      );

    if (!branch && row.ActionBranchIds?.length) {
      throw new Error(`Missing native summoned normal branch ${id}`);
    }
    if (!branch && !row.ActionAIPath) throw new Error(`Missing native summoned controller ${id}`);
    const [, character, group] = String(row.ComboGroupPath).split('/');

    return {
      source: `char_${character}_${group?.toLowerCase()}.unity3d`,
      thinkSeconds: (row.ThinkInterval ?? 0) / 10000,
      normalCooldown: (branch?.CD ?? 0) / 10000,
      initialCooldown: (branch?.InitCD ?? 0) / 10000,
      ...(branch ? {} : { customController: String(row.ActionAIPath) }),
    };
  }

  /** Data of a character's special object, found by its name or type. */
  function entityData(actor: string, name: string): Record<string, any> {
    const { entities = [], weapons } = model.timing(Number(actor));
    const weaponEntities = weapons.flatMap((weapon) =>
      weapon.components
        .filter(({ type }) => type === 'FlowerEntity' || type === 'ScatteringDartsEntity')
        .map(({ type, data }) => ({ name: weapon.name, type, data })),
    );
    const matches = new Map(
      [...entities, ...weaponEntities]
        .filter((entity) => entity.name === name || entity.type === name)
        .map((entity) => [
          `${entity.type}:${entity.data.m_GameObject?.m_PathID ?? entity.name}`,
          entity,
        ]),
    );

    if (matches.size !== 1) {
      throw new Error(`Missing or ambiguous native special entity ${actor}/${name}`);
    }

    return [...matches.values()][0]!.data;
  }

  /** Play a combo beside the actor's own motion, for summons and turrets. */
  function independentCombo(
    state: State,
    api: Api,
    actor: string,
    tag: string | number[],
    { maximumSeconds, source, speed = 1, lease, index = 0, entity }: IndependentCombatComboOptions,
  ): number {
    const combo = model.getCombo(Number(actor), tag, index, speed, source);
    const duration =
      maximumSeconds === undefined ? combo.duration : Math.min(combo.duration, maximumSeconds);

    if (!Number.isFinite(duration) || duration <= 0) {
      throw new Error(`Invalid independent combo duration ${tag}`);
    }

    const data = {
      independentTag: typeof tag === 'string' ? tag : '',
      independentKeys: Array.isArray(tag) ? tag.join(',') : '',
      independentIndex: index,
      independentStarted: time(state),
      independentSource: source ?? '',
      independentSpeed: speed,
      independentLease: lease ?? '',
      ...(entity === undefined ? {} : { independentEntity: entity }),
    };

    for (const frame of combo.events) {
      if (frame.time < duration) {
        api.schedule(
          { kind: 'combo', actor, comboEvent: frame.event, data: { ...data } },
          frame.time,
        );
      }
    }

    return duration;
  }

  function independentAllowed(
    actor: string,
    tag: string,
    elapsed: number,
    skill: number,
    source: string,
    speed = 1,
  ) {
    const combo = model.getCombo(Number(actor), tag, 0, speed, source);

    if (elapsed >= combo.duration) return true;
    const phase = combo.phases.filter((candidate) => candidate.time <= elapsed + 1e-9).at(-1);

    if (!phase) return false;
    const allows = (flags: number, skills: number[]) =>
      Boolean(flags & ACTION_FLAG.automatic) && (!skills.length || skills.includes(skill));

    return allows(phase.execute, phase.executeSkills) && allows(phase.break, phase.breakSkills);
  }

  const supportApi = (state: State, api: Api, actor: string): SupportCombatApi => ({
    actor,
    main,
    party,
    lightActors: lightParty,
    time: time(state),
    distance: options.distance,
    parameter: (id) => model.parameter(actor, id),
    randomPercent: () => rollCombatPercent(state.script),

    // Party and boss
    actorsByElement: model.partyOfElement,

    actorInfo(id) {
      const character = characters[characterOf(id)];
      return {
        element: character?.EET ?? 0,
        job: character?.Class ?? 0,
        tags: tables.characterDescs?.[characterOf(id)]?.Tag ?? [],
      };
    },

    actorActive: (id) => combatActorPresent(state, id, main, time(state)),
    actorResident: (id) => combatActorResident(state, id, main, time(state)),
    bossBroken: () => state.boss!.brokenUntil > time(state),
    bossHasToughness: () => state.boss!.brokenUntil <= time(state) && state.boss!.toughness > 0,
    bossHpPercent: () => state.boss!.hp / state.boss!.maxHp,

    toughnessDamage(percent) {
      const maximum = readCombatAttribute(
        state.boss!.attributes,
        ATTRIBUTE.maxToughness,
        attributeLimits,
      );
      const amount = Math.max(0, percent) * (maximum || boss.toughness);
      state.boss = damageRaidToughness(
        state.boss!,
        boss,
        amount,
        time(state),
        model.buffApi(state),
      );
    },

    // Buffs and shields
    buffs: model.buffApi(state),
    hasBuffTag: (owner, tag) => model.hasBuffTag(state, owner, tag),

    buffTagCount(owner, tag) {
      const buffs = model.buffApi(state);
      return [...model.taggedBuffIds(tag)].reduce((count, id) => count + buffs.count(owner, id), 0);
    },

    removeBuffTag(owner, tag) {
      for (const id of model.taggedBuffIds(tag)) {
        model.buffApi(state).remove(owner, id);
      }
    },

    removeStacks(owner, id, count) {
      state.buffs = removeCombatBuff(state.buffs, owner, id, count, time(state));
    },
    buffLimit: (id) => model.buffValue(id, actor).LaminatedNum!,
    buffDuration: (id) => (model.buffValue(id, actor).Time ?? 0) / 10000,

    buffAttribute(id, type) {
      let total: ResolvedCombatAttributes = { attributes: {}, scoped: [] };

      for (const effect of model.buffValue(id, actor).Effects ?? []) {
        total = model.applyEffect(total, effect, actor);
      }
      const { base = 0, percent = 0, absolute = 0 } = total.attributes[type] ?? {};

      return { base, percent, absolute };
    },

    extendBuff(owner, id, seconds) {
      if (!Number.isFinite(seconds)) throw new Error('Invalid buff duration extension');

      state.buffs = Object.fromEntries(
        Object.entries(state.buffs).map(([key, buff]) => [
          key,
          buff.owner === owner && buff.id === id && buff.expires !== null
            ? { ...buff, expires: buff.expires + seconds }
            : buff,
        ]),
      );
    },

    shield: (id, target, extraSeconds) =>
      model.addShield(state, id, target, actor, api, extraSeconds),

    removeShield(id, owner) {
      const key = `${owner}:${id}`;
      const shield = state.shields?.[key];

      if (!shield) return;
      const { source } = shield;

      state.shields = { ...state.shields };
      delete state.shields[key];
      api.schedule(
        { kind: 'shield-change', actor: source, data: { id, owner, source, added: 0 } },
        0,
      );
    },

    hasShieldTag: (owner, tag) =>
      hasCombatShieldTag(
        state.shields ?? {},
        owner,
        combatTagHash(tag),
        time(state),
        tables.shieldDefinitions,
      ),

    // Attributes
    attribute: (type) => model.attribute(state, actor, type),
    initialAttribute: (type) =>
      readCombatAttribute(
        initialAttributes(state, actor, 'Initial attribute snapshot is not ready:').attributes,
        type,
        attributeLimits,
        false,
      ),

    // Hits
    hit: (id, removeBuffsAfterHit, feature) =>
      api.schedule(
        {
          kind: 'impact',
          actor,
          hitId: id,
          priority: 0,
          removeBuffsAfterHit,
          feature,
          featureFlags: feature ? HIT_FEATURE.addToTarget : 0,
        },
        0,
      ),
    hitAs: (source, id) =>
      api.schedule(
        { kind: 'impact', actor: source, scalingActor: actor, hitId: id, priority: 0 },
        0,
      ),
    onceDot: (buff, hitId, period) =>
      api.schedule({ kind: 'native-dot-start', actor, hitId, data: { buff, period } }, 1 / fps),

    // Areas and projectiles
    area(name, target = 'boss', areaOptions = {}) {
      if (target !== 'boss') {
        assertParty(target, 'support area');
      }
      model.spawnWeapon(state, api, actor, name, {
        ...areaOptions,
        travelDistance: 0,
        center: target,
      });

      return areaOptions.duration ?? field.areaDuration(name);
    },

    areaRadius: field.areaRadius,
    activeAreas: (tag) => field.activeAreas(state, tag).length,
    areaContains: (tag, target) => field.areaContains(state, tag, target),
    extendAreas: (tag, seconds) => field.extendAreas(state, api, tag, seconds),
    stopAreasByTag: (tag) => field.stopAreasByTag(state, api, actor, tag),

    stopWeapons(prefix, exact = false) {
      for (const [id, { actor: owner, name }] of Object.entries(state.weapons ?? {})) {
        if (owner === actor && (exact ? name === prefix : name.startsWith(prefix))) {
          model.cancelWeapon(state, api, Number(id));
        }
      }
    },

    stopWeapon(id) {
      if (state.weapons?.[id]?.actor === actor) {
        model.cancelWeapon(state, api, id);
      }
    },

    projectile(name, target = 'boss', travelDistance, projectileOptions = {}) {
      if (target === 'boss') {
        model.spawnWeapon(state, api, actor, name, { ...projectileOptions, travelDistance });
        return;
      }

      assertParty(target, 'projectile');
      const weapon = model.findWeapon(name);

      if (!weapon) throw new Error(`Missing support projectile ${name}`);

      const plan = planCombatWeapon(
        weapon,
        travelDistance ?? 0,
        fps,
        undefined,
        allWeapons,
        tables.timings.rules,
      );

      // A friendly delivery has no enemy impact. Native OnBulletFinish is
      // delivered separately after its actual projectile flight timer.
      api.schedule(
        { kind: 'support-projectile-end', actor, data: { name, target } },
        plan.duration,
      );
    },

    projectileAt(name, target, origin = { x: 0, z: 0 }) {
      const travelDistance = Math.hypot(target.x - origin.x, target.z - origin.z);
      model.spawnWeapon(state, api, actor, name, { ...target, travelDistance });
    },

    projectileAs(source, name, travelDistance) {
      model.spawnWeapon(state, api, source, name, { travelDistance, scalingActor: actor });
    },
    directionalProjectile: (name, path) =>
      field.directionalProjectile(state, api, actor, name, path),
    projectilePosition: field.projectilePosition,
    drop: (name, position, buffId) => field.drop(state, api, actor, name, position, buffId),

    weaponName(pathId) {
      const weapon = allWeapons.find((candidate) => candidate.pathId === pathId);
      if (!weapon) throw new Error(`Missing native special-entity projectile ${pathId}`);

      return weapon.name;
    },

    weaponData(name, type) {
      const component = model
        .findWeapon(name)
        ?.components.find((candidate) => candidate.type === type);
      if (!component) throw new Error(`Missing weapon component ${name}/${type}`);

      return component.data;
    },

    entityData: (name) => entityData(actor, name),

    // Actions, cooldowns and SP
    cast: (key) =>
      api.schedule({ kind: 'script-cast', actor, data: { action: `${actor}:${key}` } }, 0),
    interrupt: () => api.schedule({ kind: 'script-interrupt', actor }, 0),
    activeAction: () => state.motions[actor]?.action.slice(actor.length + 1) ?? null,

    skillReady(key) {
      const action = actionOf(actor, key);

      if (!action) return false;
      const id = action.cooldownKey ?? action.id;

      return (
        state.tick >= Math.max(state.ready[id] ?? 0, state.useReady?.[id] ?? 0) &&
        state.pausedCooldowns?.[id] === undefined &&
        state.sp.ledger.pools[actor]!.value >= action.spCost
      );
    },

    chargeCount: (key) => api.chargeCount(`${actor}:${key}`),
    consumeCharge: (key) => api.consumeCharge(`${actor}:${key}`),
    reduceCooldown: (seconds, key = 'skill') => api.reduceCooldown(`${actor}:${key}`, seconds),
    resetCooldown: (key = 'skill') => api.resetCooldown(`${actor}:${key}`),
    restartCooldown: (key = 'skill') => api.restartCooldown(`${actor}:${key}`),
    pauseCooldown: (key = 'skill') => api.pauseCooldown(`${actor}:${key}`),
    resumeCooldown: (key = 'skill') => api.resumeCooldown(`${actor}:${key}`),
    retainCooldownPercent: (percent, key = 'skill') =>
      api.retainCooldownPercent(`${actor}:${key}`, percent),
    directSp: (target, amount) => api.directSp(target, amount),

    ultimateSp() {
      const { value, capacity } = state.sp.ledger.pools[actor]!;
      return { value, capacity };
    },

    ultimateReady() {
      const action = actionOf(actor, 'ultimate')!;
      return (
        state.sp.ledger.pools[actor]!.value >= action.spCost &&
        state.tick >= (state.ready[action.cooldownKey ?? action.id] ?? 0)
      );
    },

    ultimateCooling(owner) {
      const action = actionOf(owner, 'ultimate');
      return Boolean(action && state.tick < (state.ready[action.cooldownKey ?? action.id] ?? 0));
    },

    // Script events
    schedule: (name, seconds, data = {}) =>
      api.schedule({ kind: 'support-script-event', actor, data: { ...data, name } }, seconds),

    emitProc(name, facts = {}, { attacker = actor, target } = {}) {
      model.proc(state, name, attacker, [], actor, undefined, {
        ...facts,
        ...(target ? { procTarget: target } : {}),
      });
    },

    // Summons and independent combos
    summon(entity, buffs) {
      const attributes = initialAttributes(state, actor, 'Initial summon snapshot missing for');
      const key = `${actor}#${entity}`;

      state.summons ??= {};
      state.summons[key] = { owner: actor, entity, alive: true, attributes };
      for (const id of buffs) {
        model.buffApi(state).add(key, id, actor);
      }
      model.recordEvent(state, api, { kind: 'summon', actor, owner: actor, entity: key });
    },

    despawn(entity) {
      const key = `${actor}#${entity}`;
      const summon = state.summons?.[key];

      if (!summon) return;
      state.summons![key] = { ...summon, alive: false };
      model.recordEvent(state, api, { kind: 'despawn', actor, owner: actor, entity: key });
    },

    summonAttribute: (entity, type) =>
      readCombatAttribute(
        model.summonAttributes(state, `${actor}#${entity}`).attributes,
        type,
        attributeLimits,
        false,
      ),
    summonAi,
    minionHit: (entity, hitId) =>
      api.schedule({ kind: 'impact', actor, hitId, data: { minionEntity: entity } }, 0),
    independentCombo: (tag, comboOptions = {}) =>
      independentCombo(state, api, actor, tag, comboOptions),
    independentAllowed: (tag, elapsed, skill, source, speed) =>
      independentAllowed(actor, tag, elapsed, skill, source, speed),
    independentLease(key, until) {
      state.script[`lease:${actor}:${key}`] = until;
    },
  });

  function runHook<H extends AdapterHook>(
    state: State,
    api: Api,
    actor: string,
    hook: H,
    ...args: HookArguments<H>
  ): void {
    const adapter = adapters[actor];

    if (!adapter?.[hook]) return;

    const next = (adapter[hook] as HookCall)(
      state.supportScripts![actor]!,
      supportApi(state, api, actor),
      ...args,
    );

    state.supportScripts![actor] = next;
  }

  return {
    supportApi,
    runHook,

    notifyAdapters<H extends AdapterHook>(
      state: State,
      api: Api,
      hook: H,
      ...args: HookArguments<H>
    ) {
      for (const [actor] of adapterEntries) {
        runHook(state, api, actor, hook, ...args);
      }
    },

    finishDrop: field.finishDrop,
  };
}
