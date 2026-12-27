/**
 * Combat Model: Weapons
 * Spawns projectiles and areas and schedules their hits
 */

import { planCombatAreaGeneration } from '../weapons/area-generation';
import {
  createCombatAreaGeometry,
  createCombatLandingGeometry,
  type CombatAreaPosition,
} from '../weapons/area-geometry';
import type { RuntimeEvent } from '../engine/runtime';
import type { SupportAreaOptions } from '../characters/adapter';
import type { CombatFilterActor } from '../weapons/target-filter';
import {
  combatFixed,
  planCombatAreaBuffs,
  planCombatWeapon,
  type ExtractedCombatWeapon,
  type WeaponPlan,
} from '../weapons/weapons';
import type {
  Api,
  CombatAreaGeometry,
  CombatModel,
  OnceAttribute,
  State,
  WeaponSpawnOptions,
} from './model';
import { addPart, hasPart, patchPart, scaleWeapon, weaponPart, withoutPart } from './weapon-parts';

// =============================================================================
// TYPES
// =============================================================================

/**
 * One weapon being placed on the field.
 */
interface Placement {
  state: State;
  api: Api;
  actor: string;
  name: string;
  weapon: ExtractedCombatWeapon;
  options: WeaponSpawnOptions;
  plan: WeaponPlan;
  id: number;
  center: string;
  x: number;
  z: number;
  area?: Record<string, any>;
  /** Only areas away from the default spot need a shape test. */
  geometry?: CombatAreaGeometry;
  schedule(event: Omit<RuntimeEvent, 'sequence' | 'tick'>, delay: number): void;
}

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Matches the opposing boss, whatever its element or rank.
 */
const ANY_ENEMY = {
  filterCriteriaList: [{ targetType: 16, elementType: 254, monsterEpicType: 30, operationType: 0 }],
  operationType: 0,
};

const PROJECTILE_TYPE = /^Adventure.*(Bullet|Projectile)$/;

/**
 * Projectiles whose end the owner's adapter is told about.
 */
const TRACKED_PROJECTILES = [
  'AdventureProjectile',
  'AdventureFbxFollowBullet',
  'AdventureBezierBullet',
];

/**
 * The party stands at the origin and the boss on the x axis.
 */
const ORIGIN = { x: 0, z: 0 };

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Create the functions that spawn and cancel weapons
 */
export function createWeaponRules(model: CombatModel) {
  const { tables, options: battle, fps, main, party, boss, time, allWeapons, adapters } = model;
  const bossPosition = { x: battle.distance, z: 0 };

  const collisionParty: CombatFilterActor[] = party.map((id) => ({
    id,
    player: true,
    main: id === main,
    element: tables.characters[Number(id)]!.EET!,
    summoner: null,
    minion: false,
  }));

  const collisionActors: CombatFilterActor[] = [
    ...collisionParty,
    {
      id: 'boss',
      player: false,
      main: false,
      element: tables.bossTables.adjustments[boss.monsterId]?.EET ?? 0,
      monsterEpic: tables.bossTables.monsters[boss.monsterId]?.EpicLv,
      summoner: null,
      minion: false,
    },
  ];

  /** Area shape around a point, able to follow its owner, the main or the boss. */
  const areaGeometry = (weapon: ExtractedCombatWeapon, position: CombatAreaPosition) =>
    createCombatAreaGeometry(weapon, position, fps, {
      owner: ORIGIN,
      main: ORIGIN,
      target: bossPosition,
    });

  /** The extracted weapon with the changes requested by the character's rules. */
  function configureWeapon(
    state: State,
    api: Api,
    actor: string,
    name: string,
    options: SupportAreaOptions,
  ) {
    let weapon = model.findWeapon(name);

    if (!weapon) throw new Error(`Missing example weapon ${name}`);

    const rotation = adapters[actor]?.weaponDuration?.(name, model.supportApi(state, api, actor));

    if (rotation !== undefined) {
      weapon = patchPart(weapon, 'AdventureRotateWeapon', { _duration: rotation });
    }
    if (options.duration !== undefined) {
      weapon = patchPart(weapon, 'AreaEffectEntity', { duration: options.duration });
    }
    if (options.disableBuffs) {
      weapon = withoutPart(weapon, 'AreaEffect_BuffComponent');
    }
    if (options.disableGeneratedAreas) {
      weapon = withoutPart(weapon, 'AreaEffect_GenerateAreaEffectComponent');
    }

    if (options.hitInterval !== undefined) {
      weapon = patchPart(weapon, 'AreaEffect_AttackComponent', {
        hitInterval: options.hitInterval,
      });
    }

    if (options.moveSpeed !== undefined) {
      weapon = patchPart(weapon, 'AreaEffect_MoveComponent', { speed: options.moveSpeed });
    }

    if (options.scale !== undefined) {
      if (!Number.isFinite(options.scale) || options.scale <= 0) {
        throw new Error(`Invalid area scale ${name}`);
      }
      weapon = scaleWeapon(weapon, options.scale);
    }

    if (options.growth) {
      weapon = addPart(weapon, 'AreaEffect_ScriptScale', options.growth);
    }

    if (
      weapon.components.some(
        ({ type, data }) => type === 'AreaEffectEntity' && data.areaWithActorScale,
      )
    ) {
      const scale = tables.actorScales?.[Number(actor)];
      if (!scale) throw new Error(`Missing native model scale ${actor}`);
      weapon = scaleWeapon(patchPart(weapon, 'AreaEffectEntity', { areaWithActorScale: 0 }), scale);
    }

    if (options.enemyEnterBuffs?.length) {
      weapon = addPart(weapon, 'AreaEffect_BuffComponent', {
        executeImmediately: true,
        addBuffIdList: options.enemyEnterBuffs,
        removeBuffIdList: [],
        addInterval: 0,
        removeInterval: 0,
        addCriteriaInfo: ANY_ENEMY,
        removeCriteriaInfo: ANY_ENEMY,
        triggerEnter: true,
        triggerExit: false,
        triggerEnterCriteriaInfo: ANY_ENEMY,
      });
    }

    return weapon;
  }

  /** Attributes and speed that party adapters add to a projectile at launch. */
  function projectileModifiers(
    state: State,
    api: Api,
    actor: string,
    name: string,
    distance: number,
  ) {
    const attributes: OnceAttribute[] = [];
    let speed = 1;

    for (const [id, adapter] of Object.entries(adapters)) {
      const change = adapter.projectileModifiers?.(
        state.supportScripts![id]!,
        model.supportApi(state, api, id),
        actor,
        name,
        distance,
      );

      if (!change) continue;
      attributes.push(...change.attributes);
      speed *= change.speedMultiplier;
    }

    return { attributes, speed };
  }

  function spawnWeapon(
    state: State,
    api: Api,
    actor: string,
    name: string,
    options: WeaponSpawnOptions = {},
  ) {
    const { seina, tilia, kasimira } = model.characters;
    const travelDistance = options.travelDistance ?? battle.distance;
    let weapon = configureWeapon(state, api, actor, name, options);

    if (tilia?.isThrownShield(name)) {
      tilia.throwShield(state, api, weapon);
      return;
    }

    let launchAttributes: OnceAttribute[] = [];

    if (weapon.components.some(({ type }) => PROJECTILE_TYPE.test(type))) {
      const { attributes, speed } = projectileModifiers(state, api, actor, name, travelDistance);

      launchAttributes = attributes;
      const bullet = weaponPart(weapon, 'AdventureBullet');

      if (bullet && speed !== 1) {
        weapon = patchPart(weapon, 'AdventureBullet', {
          moveSpeed: combatFixed(bullet.moveSpeed) * speed,
        });
      }
    }

    const plan = planCombatWeapon(weapon, travelDistance, fps, options.hitId, allWeapons, {
      ...tables.timings.rules,
      SingleEnemyMainRebound: 1,
      AssumeContinuousRotateContact: 1,
      AssumeBezier3DFirstContact: 1,
    });
    const id = (state.weaponSequence ?? 0) + 1;

    state.weaponSequence = id;
    state.weapons ??= {};
    const area = weaponPart(weapon, 'AreaEffectEntity');
    const center = options.center ?? 'boss';
    const x = options.x ?? (center === 'boss' ? battle.distance : 0);
    const z = options.z ?? 0;
    const placed: NonNullable<State['weapons']>[number] = {
      actor,
      name,
      area: Boolean(area),
      center,
      started: time(state),
      expires: time(state) + plan.duration,
      exit: [],
      ...(options.growth ? { growth: options.growth } : {}),
    };

    state.weapons[id] = placed;

    // AdventureWeapon.Setup copies owner attributes before WEAPON_BORN.
    if (plan.snapshot) {
      placed.snapshot =
        options.entity === undefined
          ? model.attributes(state, actor)
          : model.summonAttributes(state, `${actor}#${options.entity}`);
    }

    placed.x = x;
    placed.z = z;
    if (adapters[actor]?.weaponBegin) {
      api.schedule({ kind: 'support-weapon-begin', actor, priority: 0, data: { name, id } }, 0);
    }

    const collectsSword = actor === main && seina?.collectsSword(name);
    const positioned =
      area &&
      (collectsSword || center !== 'boss' || options.x !== undefined || options.z !== undefined);
    const placement: Placement = {
      ...{ state, api, actor, name, weapon, options, plan, id, center, x, z, area },
      geometry: positioned ? areaGeometry(weapon, { x, z, angle: options.angle }) : undefined,
      schedule: (event, delay) => api.schedule({ ...event, weaponId: id }, delay),
    };
    const { schedule, geometry } = placement;

    if (collectsSword && geometry?.contains(ORIGIN, 0)) {
      schedule({ kind: '162:collect-sword', actor }, 0);
    }
    if (area) {
      scheduleGeneratedAreas(placement);
    }
    scheduleImpacts(placement, launchAttributes);
    if (actor === kasimira?.actor && kasimira.isBomb(name)) {
      schedule({ kind: '108:bomb-finish', actor }, plan.duration);
    }
    scheduleAreaBuffs(placement);
    scheduleFinish(placement);

    if (options.returningSword && seina?.throwsReturningSword()) {
      const bullet = weaponPart(weapon, 'AdventureBullet')!;
      const flown = combatFixed(bullet.moveSpeed) * combatFixed(bullet.lifeTime);
      const distance = Math.max(0, flown - battle.distance);

      schedule(
        { kind: 'weapon-spawn', actor, data: { name: 'Bullet_162_JianQi_Back_Heng', distance } },
        plan.duration,
      );
    }

    schedule({ kind: 'weapon-lifetime-end', actor }, plan.duration);
    tilia?.weaponSpawned(state, api, name);

    return id;
  }

  function scheduleGeneratedAreas({
    state,
    actor,
    name,
    weapon,
    options,
    plan,
    id,
    x,
    z,
    geometry,
    schedule,
  }: Placement) {
    for (const generation of planCombatAreaGeneration(weapon, allWeapons, plan.duration, fps)) {
      if (generation.finish && geometry?.moving) {
        throw new Error(`Moving area ${name} needs cancellation-position generation handling`);
      }
      const position = geometry?.entityPositionAt(generation.time) ?? { x, z };
      const angle = geometry?.angleAt(generation.time) ?? options.angle ?? 0;
      const radians = (angle * Math.PI) / 180;
      const { offset } = generation;
      const child = {
        name: generation.name,
        x: position.x + Math.cos(radians) * offset.z - Math.sin(radians) * offset.x,
        z: position.z + Math.sin(radians) * offset.z + Math.cos(radians) * offset.x,
        angle: angle + generation.angle,
      };

      schedule({ kind: 'generated-area', actor, data: child }, generation.time);
      if (generation.finish) {
        (state.weapons![id]!.finishAreas ??= []).push(child);
      }
    }
  }

  function scheduleImpacts(placement: Placement, launchAttributes: OnceAttribute[]) {
    const { state, actor, name, weapon, options, plan, id, area, x, z, geometry, schedule } =
      placement;
    const landing =
      !area && options.x !== undefined
        ? createCombatLandingGeometry(weapon, { x, z, angle: options.angle }, fps)
        : undefined;
    const snapshot = state.weapons![id]!.snapshot;

    for (const impact of plan.impacts) {
      const contact =
        (!geometry || geometry.contains(bossPosition, impact.time)) &&
        (!landing || landing.contains(bossPosition, impact.time));

      if (battle.diagnostics) {
        const key = `diagnostic:${contact ? 'contact' : 'miss'}:${actor}:${name}`;
        state.script[key] = Number(state.script[key] ?? 0) + 1;
      }

      if (!contact) continue;
      const data: Record<string, number | string> = { weapon: name };

      if (options.entity !== undefined) {
        data.minionEntity = options.entity;
      }

      if (impact.sharedImmunity) {
        data.immunityGroup = impact.sharedImmunity.group;
        data.immunityDuration = impact.sharedImmunity.duration;
      }

      schedule(
        {
          kind: 'impact',
          actor,
          snapshot: impact.snapshot ? snapshot : undefined,
          hitId: impact.hitId,
          scalingActor: options.scalingActor,
          feature: impact.feature,
          featureFlags: impact.featureFlags,
          additionalAttributes: [...(options.additionalAttributes ?? []), ...launchAttributes],
          data,
        },
        impact.time,
      );
    }
  }

  /** Actors standing in the area. A moving area is tested at every contact instead. */
  function areaTargets({ area, geometry, x, z }: Placement): CombatFilterActor[] {
    if (!area) return [];
    if (geometry?.moving) return collisionActors;
    const bossInside = !geometry || geometry.contains(bossPosition, 0);
    const partyInside = geometry
      ? geometry.contains(ORIGIN, 0)
      : Math.hypot(x, z) < combatFixed(area.hitBoxRadius);

    return collisionActors.filter((target) => (target.id === 'boss' ? bossInside : partyInside));
  }

  function scheduleAreaBuffs(placement: Placement) {
    const { state, actor, weapon, plan, id, geometry, schedule } = placement;
    const changes = planCombatAreaBuffs(weapon, fps, {
      owner: collisionParty.find((target) => target.id === actor)!,
      candidates: areaTargets(placement),
      moving: geometry?.moving,
      contains: geometry
        ? (target, at) => geometry.contains(target === 'boss' ? bossPosition : ORIGIN, at)
        : undefined,
      context: {
        actors: collisionActors,
        relation: (from, to) => ((from === 'boss') === (to === 'boss') ? 'friend' : 'enemy'),
      },
    });

    for (const change of changes) {
      if (change.tracking) {
        const data = {
          key: change.exitKey!,
          target: change.target!,
          enter: change.tracking === 'enter' ? 1 : 0,
          add: change.add.join(','),
          remove: change.remove.join(','),
        };

        schedule({ kind: 'area-exit-tracking', actor, data }, change.time);
        continue;
      }

      const target = change.target ?? 'boss';

      for (const buff of change.add) {
        schedule({ kind: 'area-buff', actor, data: { id: buff, remove: 0, target } }, change.time);
      }
      for (const buff of change.remove) {
        schedule({ kind: 'area-buff', actor, data: { id: buff, remove: 1, target } }, change.time);
      }
      if (!geometry?.moving && change.time === plan.duration) {
        state.weapons![id]!.exit.push({ target, add: change.add, remove: change.remove });
      }
    }
  }

  function scheduleFinish({
    actor,
    name,
    weapon,
    options,
    plan,
    area,
    center,
    x,
    z,
    schedule,
  }: Placement) {
    if (plan.finishArea) {
      const landed = !area && options.x !== undefined;
      schedule(
        landed
          ? {
              kind: 'generated-area',
              actor,
              data: { name: plan.finishArea, x, z, angle: options.angle ?? 0 },
            }
          : { kind: 'weapon-spawn', actor, data: { name: plan.finishArea, distance: 0 } },
        plan.duration,
      );
    }

    const fieldSword = actor === main && model.characters.seina?.isFieldSword(name);

    if (area && (adapters[actor] || fieldSword)) {
      schedule({ kind: 'support-area-end', actor, data: { name, x, z, center } }, plan.duration);
    }

    if (adapters[actor] && hasPart(weapon, ...TRACKED_PROJECTILES)) {
      schedule(
        { kind: 'support-projectile-end', actor, data: { name, target: 'boss', x, z } },
        plan.duration,
      );
    }
  }

  /** Remove a weapon early: its exit buffs and finishing areas still apply. */
  function cancelWeapon(state: State, api: Api, id: number) {
    const weapon = state.weapons?.[id];

    if (!weapon) return;
    const { actor, name } = weapon;

    delete state.weapons![id];
    if (adapters[actor]?.weaponEnd) {
      api.schedule({ kind: 'support-weapon-end', actor, priority: 0, data: { name, id } }, 0);
    }
    for (const child of weapon.children ?? []) {
      cancelWeapon(state, api, child);
    }

    for (const change of weapon.exit) {
      for (const buff of change.remove) {
        model.buffApi(state).remove(change.target, buff);
      }
      for (const buff of change.add) {
        model.buffApi(state).add(change.target, buff, actor);
      }
    }

    for (const area of weapon.finishAreas ?? []) {
      api.schedule({ kind: 'generated-area', actor, data: area }, 0);
    }

    if (weapon.area) {
      const { center, x = battle.distance, z = 0 } = weapon;
      api.schedule(
        { kind: 'support-area-end', actor, data: { name, cancelled: 1, x, z, center } },
        0,
      );
    }
  }

  return { areaGeometry, spawnWeapon, cancelWeapon };
}
