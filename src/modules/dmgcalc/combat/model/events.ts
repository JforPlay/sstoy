/**
 * Combat Model: Events
 * Handles every scheduled event of the battle
 */

import { damageRaidBoss, raidAbilityMark, tickRaidBoss } from '../engine/boss';
import { expireCombatBuffs } from '../effects/buffs';
import { readCombatAttribute } from '../damage/attributes';
import { calculateResolvedCombatHit } from '../damage/calculator';
import { resolveCombatHit } from '../damage/hit';
import { ATTRIBUTE, CHARACTER, COMBO_EVENT, ELEMENT, ELEMENT_TAGS } from '../common/ids';
import type { RuntimeEvent } from '../engine/runtime';
import { expireCombatShields } from '../effects/shields';
import { combatTagHash } from '../common/tags';
import type { CombatTimelineEvent } from '../engine/timeline';
import type { Api, CombatModel, EventHandler, State } from './model';

// =============================================================================
// TYPES
// =============================================================================

/**
 * Fields of the raw animation events that depend on the event type.
 */
type ComboEvent = CombatTimelineEvent & {
  hitFlags?: number;
  hitFeatureData?: Record<string, any>;
  buffIds?: number[];
  bulletPrefab?: { m_PathID: string };
  bulletCount?: number;
  shieldId?: number;
  toTeam?: boolean;
};

// =============================================================================
// CONSTANTS
// =============================================================================

const GAMEPLAY_TRIGGERS: number[] = [
  COMBO_EVENT.custom,
  COMBO_EVENT.hit,
  COMBO_EVENT.projectile,
  COMBO_EVENT.area,
];

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Route every scheduled event to its handler.
 */
export function createEventHandler(model: CombatModel): EventHandler {
  const { characters } = model;
  const handlers: Record<string, EventHandler | undefined> = {
    ...createClockEvents(model),
    ...createWeaponEvents(model),
    ...createDotEvents(model),
    ...createScriptEvents(model),
    combo: createComboHandler(model),
  };

  for (const character of characters.members) {
    Object.assign(handlers, character.events);
  }

  return (state, event, api) => {
    const handler = handlers[event.kind];
    if (!handler) throw new Error(`Unrouted example event ${event.kind}`);
    handler(state, event, api);
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Read a comma-separated number list
 */
function numbers(list: string | number | undefined) {
  return String(list ?? '')
    .split(',')
    .filter(Boolean)
    .map(Number);
}

/**
 * Once per frame: expire buffs and shields, then let everyone update.
 */
function createClockEvents(model: CombatModel): Record<string, EventHandler> {
  const { main, boss, fps, time, characters } = model;

  function expireBuffs(state: State, api: Api) {
    characters.gray?.buffsExpiring(state, api);

    for (const buff of Object.values(state.buffs)) {
      if (buff.expires !== null && buff.expires <= time(state)) {
        model.queueRecordEvent(state, {
          kind: 'remove',
          actor: buff.source.split('#')[0]!,
          owner: buff.owner,
          buff: buff.id,
          count: buff.stacks,
        });
      }
    }

    state.buffs = expireCombatBuffs(state.buffs, time(state));
  }

  function expireShields(state: State, api: Api) {
    const previous = state.shields ?? {};
    state.shields = expireCombatShields(previous, time(state));

    for (const [key, { id, owner, source }] of Object.entries(previous)) {
      if (!state.shields[key]) {
        api.schedule(
          { kind: 'shield-change', actor: source, data: { id, owner, source, added: 0 } },
          0,
        );
      }
    }
  }

  return {
    'profile-tick'(state, _event, api) {
      expireBuffs(state, api);
      model.recordEvent(state, api, { kind: 'tick', actor: main });
      expireShields(state, api);
      state.boss = tickRaidBoss(state.boss!, boss, time(state), model.buffApi(state));
      characters.hotaru?.tick(state, api);
      model.notifyAdapters(state, api, 'tick');
      characters.seina?.tick(state, api);
      api.schedule({ kind: 'profile-tick', actor: main }, 1 / fps);
    },
  };
}

/**
 * Events of projectiles and areas
 */
function createWeaponEvents(model: CombatModel): Record<string, EventHandler> {
  const { options, main, characters, adapters } = model;

  const spawnAt: EventHandler = (state, { actor, data, weaponId }, api) => {
    const { name, x, z, angle, bind } = data!;
    const child = model.spawnWeapon(state, api, actor, String(name), {
      travelDistance: 0,
      x: Number(x),
      z: Number(z),
      ...(angle === undefined ? {} : { angle: Number(angle) }),
    });
    const parent = weaponId === undefined ? undefined : state.weapons?.[weaponId];

    if (bind && parent && child !== undefined) {
      state.weapons![weaponId!] = { ...parent, children: [...(parent.children ?? []), child] };
    }
  };

  return {
    impact: model.resolveHit,
    'generated-area': spawnAt,
    'directional-finish-area': spawnAt,

    'weapon-spawn'(state, { actor, data }, api) {
      const travelDistance = Number(data!.distance ?? options.distance);
      model.spawnWeapon(state, api, actor, String(data!.name), { travelDistance });
    },

    'weapon-lifetime-end'(state, { actor, weaponId }, api) {
      const { name, children = [] } = state.weapons![weaponId!]!;

      if (adapters[actor]?.weaponEnd) {
        api.schedule(
          { kind: 'support-weapon-end', actor, priority: 0, data: { name, id: weaponId! } },
          0,
        );
      }

      for (const child of children) {
        model.cancelWeapon(state, api, child);
      }
      delete state.weapons![weaponId!];
    },

    'support-weapon-begin'(state, { actor, data }, api) {
      model.runHook(state, api, actor, 'weaponBegin', String(data!.name), Number(data!.id));
    },
    'support-weapon-end'(state, { actor, data }, api) {
      model.runHook(state, api, actor, 'weaponEnd', String(data!.name), Number(data!.id));
    },

    'support-area-end'(state, { actor, data }, api) {
      const { x = options.distance, z = 0, center = 'boss' } = data!;
      const name = String(data!.name);

      if (actor === main) {
        characters.seina?.fieldSwordEnded(state, api, name, Number(x), Number(z));
      }
      model.runHook(state, api, actor, 'areaEnd', name, {
        x: Number(x),
        z: Number(z),
        center: String(center),
      });
    },

    'support-projectile-end'(state, { actor, data }, api) {
      const position =
        data!.x === undefined ? undefined : { x: Number(data!.x), z: Number(data!.z) };
      model.runHook(
        state,
        api,
        actor,
        'projectileEnd',
        String(data!.name),
        String(data!.target),
        position,
      );
    },

    'area-buff'(state, { actor, data }) {
      const { id, remove, target = 'boss' } = data!;
      if (remove) {
        model.buffApi(state).remove(String(target), Number(id));
      } else {
        model.buffApi(state).add(String(target), Number(id), actor);
      }
    },

    /** Keeps the exit buffs of a moving area in step with who stands in it. */
    'area-exit-tracking'(state, { weaponId, data }) {
      const { key, target, enter, add, remove } = data!;
      const weapon = state.weapons![weaponId!]!;
      const exit = weapon.exit.filter((change) => change.key !== String(key));

      if (enter) {
        exit.push({
          key: String(key),
          target: String(target),
          add: numbers(add),
          remove: numbers(remove),
        });
      }

      state.weapons![weaponId!] = { ...weapon, exit };
    },

    'drop-finish'(state, { actor, data }, api) {
      model.finishDrop(state, api, actor, data!);
    },
  };
}

/**
 * Damage over time: fixed when applied, then dealt while the buff lasts.
 */
function createDotEvents(model: CombatModel): Record<string, EventHandler> {
  const { tables, contexts, calculation, boss, fps, time } = model;
  return {
    'native-dot-start'(state, { actor, hitId, data }, api) {
      const buff = Number(data!.buff);
      const period = Number(data!.period);
      const duration = (model.buffValue(buff, actor).Time ?? 0) / 10000;

      if (!model.buffApi(state).count('boss', buff)) return;
      const definition = tables.hits[hitId!]!;
      const { damageType } = resolveCombatHit(definition, contexts[actor]!);
      const source = model.attributes(state, actor, damageType);
      const target = model.attributes(state, 'boss', damageType);
      const { base } = calculateResolvedCombatHit(
        definition,
        contexts[actor]!,
        source,
        target,
        calculation,
      );
      const damage = Math.max(1, Math.floor(base / Math.max(1, Math.ceil(duration / period))));
      const toughness = readCombatAttribute(
        source.attributes,
        ATTRIBUTE.toughnessDamage,
        tables.attributeLimits,
      );

      for (let delay = 0; delay < duration - 1 / fps; delay += period) {
        api.schedule({ kind: 'native-dot-tick', actor, data: { buff, damage, toughness } }, delay);
      }
    },

    'native-dot-tick'(state, { data }, api) {
      const buffs = model.buffApi(state);

      if (!buffs.count('boss', Number(data!.buff))) return;
      const damage = Number(data!.damage);

      api.damage(damage);
      state.boss = damageRaidBoss(
        state.boss!,
        boss,
        damage,
        Number(data!.toughness),
        time(state),
        buffs,
      );
    },
  };
}

/**
 * Events scheduled by character rules
 */
function createScriptEvents(model: CombatModel): Record<string, EventHandler> {
  const { main, boss, characters, records } = model;

  const phaseEnded = (
    state: State,
    { actor, action }: RuntimeEvent,
    api: Api,
    phase: 'anticipation' | 'activation',
  ) => model.runHook(state, api, actor, 'phase', action!.slice(actor.length + 1), phase);

  /** The attacker's own mark trigger: shared records, boss rule and procs. */
  function announceOwnMark(
    state: State,
    api: Api,
    actor: string,
    element: number,
    variant: number,
    tags: number[],
  ) {
    if (element === ELEMENT.light) {
      const bySeina = actor === String(CHARACTER.seina);
      state.records = records.triggerLightMark(
        state.records!,
        model.buffApi(state),
        actor,
        bySeina,
      );
      characters.lightMarkTriggered(state, api);
    }

    if (actor === main) {
      raidAbilityMark(boss, main, model.buffApi(state));
    }
    const name = ELEMENT_TAGS[element]!.toLowerCase();

    model.proc(state, `${name}-mark-triggered`, actor, tags);
    model.proc(state, `player-${name}-mark-triggered`, actor, tags);
    model.proc(state, `own-${name}-mark`, actor, tags, actor);
    model.proc(state, `own-${name}-mark-${variant}`, actor, tags, actor);
  }

  return {
    'script-cast'(_state, { data }, api) {
      api.cast(String(data!.action), true);
    },
    'script-interrupt'(_state, { actor }, api) {
      api.interrupt(actor);
    },
    'support-script-event'(state, { actor, data }, api) {
      model.runHook(state, api, actor, 'event', String(data!.name), data!);
    },

    'anticipation-end'(state, event, api) {
      phaseEnded(state, event, api, 'anticipation');
      characters.byActor[event.actor]?.anticipationEnded?.(state, event.action!);
    },

    'activation-end'(state, event, api) {
      phaseEnded(state, event, api, 'activation');
    },

    'support-mark-triggered'(state, { actor, data }, api) {
      const element = Number(data!.element);
      const variant = Number(data!.variant ?? 1);
      const tags = numbers(data!.tags);

      model.recordEvent(state, api, { kind: 'mark', actor, element, variant });
      if (data!.own) {
        announceOwnMark(state, api, actor, element, variant, tags);
      }
      model.notifyAdapters(state, api, 'markTriggered', element, tags, actor, variant);
    },

    'shield-change'(state, { data }, api) {
      const id = Number(data!.id);
      const owner = String(data!.owner);
      const source = String(data!.source);
      const added = Boolean(data!.added);

      if (added) {
        model.recordEvent(state, api, {
          kind: 'shield',
          actor: owner.split('#')[0]!,
          owner,
          buff: id,
        });
      }

      const tags = model.shieldTags(id);

      model.notifyAdapters(state, api, 'shieldChanged', { id, owner, source, tags }, added);

      if (owner === main && tags.includes(combatTagHash('127_SupportSkill'))) {
        model.proc(
          state,
          `main-own-support-shield-${added ? 'added' : 'removed'}`,
          source,
          [],
          '127',
        );
      }
    },
  };
}

/**
 * Animation events of a combo, played by an actor or independently of it.
 */
function createComboHandler(model: CombatModel): EventHandler {
  const { options, fps, party, time, allWeapons, characters, adapters } = model;

  /** A summon's combo stops with its owner's lease or the summon itself. */
  function hasEnded(state: State, { actor, data }: RuntimeEvent): boolean {
    const lease = data?.independentLease;

    if (lease && Number(state.script[`lease:${actor}:${lease}`] ?? 0) <= time(state)) return true;
    const entity = data?.independentEntity;

    return entity !== undefined && !state.summons?.[`${actor}#${entity}`]?.alive;
  }

  /** The combo being played and the tick it started on. */
  function playedCombo(state: State, { actor, data }: RuntimeEvent) {
    if (data?.independentStarted === undefined) return state.motions[actor]!;

    const combo = model.getCombo(
      Number(actor),
      data.independentKeys ? numbers(data.independentKeys) : String(data.independentTag),
      Number(data.independentIndex ?? 0),
      Number(data.independentSpeed ?? 1),
      String(data.independentSource) || undefined,
    );

    return { combo, started: Number(data.independentStarted) * fps };
  }

  const spawnEntity = ({ data }: RuntimeEvent) =>
    data?.independentEntity === undefined ? {} : { entity: Number(data.independentEntity) };

  function spawnArea(state: State, event: RuntimeEvent, combo: ComboEvent, api: Api) {
    // The event tag is an editor label (for example 重攻击), not
    // necessarily a resource alias. The serialized prefab is primary.
    const pathId = combo.areaEffectPrefab?.m_PathID;
    const weapon =
      allWeapons.find((candidate) => candidate.pathId === pathId) ?? model.findWeapon(combo.tag);

    if (!weapon) throw new Error(`Missing combo area ${pathId ?? combo.tag}`);
    const played = playedCombo(state, event);
    const elapsed = (state.tick - played.started) / fps;
    const areaOptions = adapters[event.actor]?.comboArea?.(
      weapon.name,
      played.combo,
      elapsed,
      options.distance,
    );

    model.spawnWeapon(state, api, event.actor, weapon.name, {
      ...areaOptions,
      ...spawnEntity(event),
      travelDistance: 0,
    });
  }

  function shoot(state: State, event: RuntimeEvent, combo: ComboEvent, api: Api) {
    const { actor } = event;
    const ammo = combo.reduceAmmoCount ?? 0;

    model.recordEvent(state, api, { kind: 'ammo', actor, count: ammo });
    model.runHook(state, api, actor, 'shot', ammo);
    const pathId = combo.bulletPrefab?.m_PathID;
    const weapon = allWeapons.find((candidate) => candidate.pathId === pathId);

    if (!weapon) throw new Error(`Missing combo projectile ${pathId}`);
    for (let index = 0; index < Math.max(1, combo.bulletCount ?? 1); index++) {
      model.spawnWeapon(state, api, actor, weapon.name, spawnEntity(event));
    }
  }

  function play(state: State, event: RuntimeEvent, combo: ComboEvent, api: Api) {
    const { actor, data } = event;
    switch (combo.type) {
      case COMBO_EVENT.hit: {
        const { hitDamageId: hitId, hitFeatureData: feature, hitFlags: featureFlags = 0 } = combo;
        model.resolveHit(state, { ...event, hitId, feature, featureFlags }, api);
        break;
      }
      case COMBO_EVENT.custom:
        characters.byActor[actor]?.custom(state, api, combo.name, event.action);
        model.runHook(state, api, actor, 'custom', combo.name, data);
        break;
      case COMBO_EVENT.area:
        spawnArea(state, event, combo, api);
        break;
      case COMBO_EVENT.projectile:
        if (combo.bulletPrefab?.m_PathID !== '0') {
          shoot(state, event, combo, api);
        }
        break;
      case COMBO_EVENT.buff: {
        const owner =
          data?.independentEntity === undefined ? actor : `${actor}#${data.independentEntity}`;
        for (const id of combo.buffIds ?? []) {
          model.buffApi(state).add(owner, id, actor);
        }
        break;
      }
      case COMBO_EVENT.shield:
        if (combo.shieldId) {
          for (const owner of combo.toTeam ? party : [actor]) {
            model.addShield(state, combo.shieldId, owner, actor, api);
          }
        }
        break;
    }
  }

  /** Tell adapters which kind of attack a potential-relevant event belongs to. */
  function notifyGameplayTrigger(state: State, combo: ComboEvent, api: Api) {
    const isTrigger =
      combo.type === COMBO_EVENT.gameplayTrigger ||
      (combo.triggerFateCardTheme && GAMEPLAY_TRIGGERS.includes(combo.type));

    if (!isTrigger) return;

    const flags = {
      normal: Boolean(combo.normalAttackTriggerForFateCard),
      dodge: Boolean(combo.dodgeTriggerForFateCard),
      skill: Boolean(combo.skillTriggerForFateCard),
      ultimate: Boolean(combo.ultimateTriggerForFateCard),
    };

    if (Object.values(flags).some(Boolean)) {
      model.notifyAdapters(state, api, 'gameplayTrigger', flags);
    }
  }

  return (state, event, api) => {
    if (hasEnded(state, event)) return;
    const combo = event.comboEvent! as ComboEvent;

    play(state, event, combo, api);
    if (event.data?.independentStarted === undefined) {
      notifyGameplayTrigger(state, combo, api);
    }
  };
}
