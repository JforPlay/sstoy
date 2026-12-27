/**
 * Combat Model: Field
 * Marks, drops and other objects left on the field
 */

import { planCombatAreaGeneration } from '../weapons/area-generation';
import { planCombatDrop } from '../weapons/drops';
import { planCombatProjectileGeneration } from '../weapons/projectile-generation';
import { planStraightCombatProjectile, type CombatPoint } from '../weapons/projectile-path';
import { rollCombatPercent } from '../common/random';
import type { SupportProjectilePath } from '../characters/adapter';
import { combatTagHash } from '../common/tags';
import { combatFixed, planCombatWeapon } from '../weapons/weapons';
import type { Api, CombatModel, State } from './model';
import { addPart, hasPart, patchPart, weaponPart } from './weapon-parts';

/**
 * Areas already on the field, aimed projectiles and item drops, as scripted
 * by the character adapters.
 */
export function createFieldRules(model: CombatModel) {
  const { tables, options, fps, main, party, time, allWeapons, findWeapon } = model;
  const bossPosition = { x: options.distance, z: 0 };

  function areaData(name: string) {
    const data = weaponPart(findWeapon(name), 'AreaEffectEntity');
    if (!data || data.duration === undefined) {
      throw new Error(`Missing support area configuration ${name}`);
    }

    return data;
  }

  function stopAreasByTag(state: State, api: Api, actor: string, tag: string) {
    const hash = combatTagHash(tag);
    for (const [id, weapon] of Object.entries(state.weapons ?? {})) {
      if (weapon.actor !== actor || !weapon.area) continue;
      const data = areaData(weapon.name);
      if (
        data.areaTag === tag ||
        data.areaHashCode === hash ||
        data.areaChildTagList?.includes(tag) ||
        data.areaChildHashCodeList?.includes(hash)
      ) {
        model.cancelWeapon(state, api, Number(id));
      }
    }
  }

  const activeAreas = (state: State, tag: string) =>
    Object.values(state.weapons ?? {}).filter(
      (weapon) =>
        weapon.area && weapon.expires > time(state) && areaData(weapon.name).areaTag === tag,
    );

  const areaContains = (state: State, tag: string, target: string) =>
    activeAreas(state, tag).some(({ name, growth, x = 0, z = 0, started = 0 }) => {
      const weapon = findWeapon(name)!;
      const geometry = model.areaGeometry(
        growth ? addPart(weapon, 'AreaEffect_ScriptScale', growth) : weapon,
        {
          x,
          z,
        },
      );

      return geometry.contains(
        { x: target === 'boss' ? options.distance : 0, z: 0 },
        time(state) - started,
      );
    });

  function extendAreas(state: State, api: Api, tag: string, seconds: number) {
    if (!Number.isFinite(seconds) || seconds < 0) throw new Error('Invalid area extension');

    for (const [key, placed] of Object.entries(state.weapons ?? {})) {
      if (!placed.area || areaData(placed.name).areaTag !== tag) continue;
      const weaponId = Number(key);
      const { actor, name, started = 0, x = 0, z = 0 } = placed;
      const expires = placed.expires + Math.ceil(seconds * fps) / fps;
      const oldDuration = placed.expires - started;
      const duration = expires - started;
      const original = findWeapon(name)!;

      if (hasPart(original, 'AreaEffect_MoveComponent')) {
        throw new Error(`Moving area extension needs a path handler: ${name}`);
      }
      const weapon = patchPart(original, 'AreaEffectEntity', { duration });

      // Everything already scheduled for the old end moves to the new end.
      const oldEnd = Math.round(placed.expires * fps);
      const newEnd = Math.round(expires * fps);

      state.queue = state.queue.map((event) =>
        event.weaponId === weaponId && event.tick === oldEnd && event.kind !== 'impact'
          ? { ...event, tick: newEnd }
          : event,
      );
      const isAdded = (at: number) => at >= oldDuration - 1e-9;
      const delay = (at: number) => started + at - time(state);
      const plan = planCombatWeapon(weapon, 0, fps, undefined, allWeapons, tables.timings.rules);

      for (const { time: at, hitId, snapshot, feature, featureFlags } of plan.impacts) {
        if (isAdded(at)) {
          api.schedule(
            {
              kind: 'impact',
              actor,
              weaponId,
              hitId,
              snapshot: snapshot ? placed.snapshot : undefined,
              feature,
              featureFlags,
              data: { weapon: name },
            },
            delay(at),
          );
        }
      }

      // Tona's ultimate emits child areas; the parent has no attack
      // component. Extending only its expiry would add no actual hits.
      for (const generation of planCombatAreaGeneration(weapon, allWeapons, duration, fps)) {
        if (generation.finish || !isAdded(generation.time)) continue;

        const child = {
          name: generation.name,
          x: x + generation.offset.z,
          z: z + generation.offset.x,
          angle: generation.angle,
        };

        api.schedule(
          { kind: 'generated-area', actor, weaponId, data: child },
          delay(generation.time),
        );
      }

      state.weapons![weaponId] = { ...placed, expires };
    }
  }

  function planPath(name: string, path: SupportProjectilePath, withTargets: boolean) {
    const weapon = findWeapon(name);

    if (!weapon) throw new Error(`Missing directional projectile ${name}`);

    const targets = [
      { id: 'boss', position: bossPosition },
      ...party.map((id) => ({ id, position: { x: 0, z: 0 }, friendly: true })),
    ];
    const plan = planStraightCombatProjectile(
      weapon,
      { x: path.x, z: path.z },
      { x: path.dx, z: path.dz },
      withTargets ? targets : [],
      fps,
      tables.timings.rules,
      bossPosition,
    );

    return { weapon, plan };
  }

  /** Where the projectile is after some time, or null once it has ended. */
  function projectilePosition(name: string, path: SupportProjectilePath, elapsed: number) {
    const { plan } = planPath(name, path, false);
    return elapsed < plan.duration ? plan.positionAt(elapsed) : null;
  }

  /** Projectile flying in a straight line instead of homing in on the boss. */
  function directionalProjectile(
    state: State,
    api: Api,
    actor: string,
    name: string,
    path: SupportProjectilePath,
  ) {
    const { weapon, plan } = planPath(name, path, true);
    const { data, duration } = plan;
    const weaponId = (state.weaponSequence ?? 0) + 1;

    state.weaponSequence = weaponId;
    state.weapons ??= {};
    state.weapons[weaponId] = {
      actor,
      name,
      area: false,
      center: 'boss',
      expires: time(state) + duration,
      exit: [],
    };
    const hitId = path.hitId ?? data.hitDamageId;

    for (const hit of plan.hits) {
      if (hit.target === 'boss' && hitId) {
        api.schedule(
          {
            kind: 'impact',
            actor,
            weaponId,
            hitId,
            snapshot: data.useOwnerActorInfo ? undefined : model.attributes(state, actor),
            feature: data.hitFeatureData,
            featureFlags: data.hitFlags,
            data: { weapon: name, ...(path.tagUid === undefined ? {} : { tagUid: path.tagUid }) },
          },
          hit.time,
        );
      }
    }

    for (const { target, time: at } of plan.buffContacts) {
      for (const id of (target === 'boss' ? path.enemyBuffs : path.friendBuffs) ?? []) {
        api.schedule({ kind: 'area-buff', actor, weaponId, data: { id, remove: 0, target } }, at);
      }
    }

    const angle = (Math.atan2(path.dz, path.dx) * 180) / Math.PI;

    for (const area of planCombatProjectileGeneration(
      weapon,
      allWeapons,
      duration,
      plan.positionAt,
      fps,
    )) {
      api.schedule(
        {
          kind: 'generated-area',
          actor,
          weaponId,
          data: { name: area.name, ...area.position, angle, bind: area.bound ? 1 : 0 },
        },
        area.time,
      );
    }

    const pointer = weaponPart(weapon, 'WeaponFeatureFinishTriggerArea')?.areaEffectPrefab
      ?.m_PathID;

    if (pointer && pointer !== '0') {
      const area = allWeapons.find((weapon) => weapon.pathId === pointer);
      if (!area) throw new Error(`Missing directional projectile finish area ${pointer}`);
      api.schedule(
        {
          kind: 'directional-finish-area',
          actor,
          weaponId,
          data: { name: area.name, ...plan.end },
        },
        duration,
      );
    }

    api.schedule({ kind: 'weapon-lifetime-end', actor, weaponId }, duration);
  }

  function drop(
    state: State,
    api: Api,
    actor: string,
    name: string,
    position: CombatPoint & { y?: number },
    buffId?: number,
  ) {
    const weapon = findWeapon(name);
    const data = weaponPart(weapon, 'DropEntity');

    if (!weapon || !data) throw new Error(`Missing native drop ${name}`);
    const random = () => rollCombatPercent(state.script) / 100;
    // Current raid profile is an unobstructed floor. Keep random landing
    // position separate from the pickup test, rather than auto-collecting.
    const angle = random() * 2 * Math.PI;
    const nearest = Number(data.minDropDis);
    const radius = nearest + (Number(data.maxDropDis) - nearest) * random();
    const landing = {
      x: position.x + Math.cos(angle) * radius,
      z: position.z + Math.sin(angle) * radius,
      y: position.y ?? 0,
    };
    const plan = planCombatDrop(weapon, landing, { x: 0, z: 0 }, fps);

    state.drops ??= {};
    const [oldest, ...others] = Object.entries(state.drops)
      .filter(([, item]) => item.name === name)
      .sort((a, b) => a[1].created - b[1].created || Number(a[0]) - Number(b[0]));

    if (oldest && others.length + 1 >= plan.maximum) {
      const [oldId, old] = oldest;
      delete state.drops[Number(oldId)];
      api.schedule(
        { kind: 'drop-finish', actor: old.actor, data: { name: old.name, picked: 0 } },
        0,
      );
    }

    const id = (state.dropSequence ?? 0) + 1;

    state.dropSequence = id;
    state.drops[id] = { actor, name, created: state.tick };
    const countKey = `drop:${name}:generated`;

    state.counts[countKey] = (state.counts[countKey] ?? 0) + 1;
    api.schedule(
      {
        kind: 'drop-finish',
        actor,
        data: { id, name, picked: plan.picked ? 1 : 0, buff: buffId ?? plan.buff },
      },
      plan.time,
    );
  }

  /** The drop was picked up by the main character or ran out. */
  function finishDrop(
    state: State,
    api: Api,
    actor: string,
    data: Record<string, number | string>,
  ) {
    if (data.id !== undefined) {
      const id = Number(data.id);
      if (!state.drops?.[id]) return;
      delete state.drops[id];
    }

    const name = String(data.name);
    const picked = Boolean(data.picked);
    const countKey = `drop:${name}:${picked ? 'picked' : 'expired'}`;

    state.counts[countKey] = (state.counts[countKey] ?? 0) + 1;
    if (picked && data.buff) {
      model.buffApi(state).add(main, Number(data.buff), actor);
    }
    model.runHook(state, api, actor, 'dropEnd', name, picked);
  }

  return {
    areaData,
    stopAreasByTag,
    activeAreas,
    areaContains,
    extendAreas,
    projectilePosition,
    directionalProjectile,
    drop,
    finishDrop,
    areaDuration: (name: string) => combatFixed(areaData(name).duration),
    areaRadius: (name: string) => combatFixed(areaData(name).hitBoxRadius),
  };
}
