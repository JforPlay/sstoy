/**
 * 틸리아 (107): Combat Model
 * Connects the support rules to the combat model
 */

import { ACTION_FLAG, CHARACTER } from '../../common/ids';
import { createTiliaRules, type TiliaScriptApi } from './rules';
import { combatFixed, type ExtractedCombatWeapon } from '../../weapons/weapons';
import { createAction } from '../../model/actions';
import type { Api, BuiltInCharacter, CombatModel, State } from '../../model/model';
import { weaponPart } from '../../model/weapon-parts';

// =============================================================================
// CONSTANTS
// =============================================================================

const ID = CHARACTER.tilia;
const ACTOR = String(ID);
const SKILL = { skill: 10732000, ultimate: 10740000 } as const;

/**
 * Animation keys of the support skill and of both ultimate versions.
 */
const COMBO_KEYS = { skill: [5, 23, 23], ultimate: [21], ultimateCinematic: [20] };
const THROWN_SHIELD = 'Bullet_107_Support_Skill_ThrowShield';

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Tilia as a support: her thrown shield bounces between the main and the boss.
 */
export function createTilia(model: CombatModel) {
  const { main, party, lightParty, contexts, tables, options, fps, time } = model;
  const potentials = contexts[ACTOR]?.potentials ?? {};
  const rules = createTiliaRules(potentials, 0, party, lightParty.length);

  const scriptApi = (state: State, api: Api): TiliaScriptApi => ({
    time: time(state),
    actor: ACTOR,
    main,
    buffs: model.buffApi(state),
    parameter: (id) => model.parameter(ACTOR, id),
    directSp: (raw) => api.directSp(ACTOR, raw),
    areaDuration: (name) =>
      combatFixed(weaponPart(model.findWeapon(name), 'AreaEffectEntity')!.duration),
    reduceSupportCooldown: (seconds) => api.reduceCooldown('107:skill', seconds),
    projectile(name) {
      model.spawnWeapon(state, api, ACTOR, name);
    },

    area(name, delayFrames = 0) {
      if (delayFrames) {
        api.schedule(
          { kind: 'weapon-spawn', actor: ACTOR, data: { name, distance: 0 } },
          delayFrames / fps,
        );
      } else {
        model.spawnWeapon(state, api, ACTOR, name, { travelDistance: 0 });
      }
    },
  });

  const character = {
    actor: ACTOR,

    actions() {
      const ultimateKeys = options.cinematics ? COMBO_KEYS.ultimateCinematic : COMBO_KEYS.ultimate;
      return [
        createAction(
          tables,
          '107:skill',
          SKILL.skill,
          model.getCombo(ID, COMBO_KEYS.skill),
          ACTION_FLAG.skill,
        ),
        createAction(
          tables,
          '107:ultimate',
          SKILL.ultimate,
          model.getCombo(ID, ultimateKeys),
          ACTION_FLAG.ultimate,
        ),
      ];
    },

    initialize(state, api) {
      state.tilia = rules.initialize(scriptApi(state, api));
    },

    lightMarkApplied(state: State, source: string) {
      if (source !== ACTOR) return;
      rules.onOwnMarkApplied(model.buffApi(state), ACTOR);
      model.proc(state, 'own-light-mark-applied', source, [], ACTOR);
    },

    lightMarkTriggered(state: State, api: Api) {
      state.tilia = rules.lightMarkTriggered(state.tilia!, scriptApi(state, api));
    },

    beforeHit: ({ state, api, event, hit }) =>
      event.actor === ACTOR
        ? rules
            .beforeHit(scriptApi(state, api), hit.tags)
            .map((once) => ({ ...once, source: ACTOR }))
        : [],

    markedTargetHit(state: State, api: Api, attacker: string) {
      rules.onMarkedTargetHit(scriptApi(state, api), attacker);
    },
    afterHit({ state, api, hit }) {
      rules.afterHit(scriptApi(state, api), hit.tags);
    },
    custom(state, api, name) {
      rules.custom(scriptApi(state, api), name);
    },
    mainUltimateCast(state: State, api: Api) {
      rules.onMainUltimate(scriptApi(state, api));
    },

    enterField(state: State, api: Api, ultimate: boolean) {
      rules.enterField(scriptApi(state, api));
      if (ultimate) {
        rules.castUltimate(scriptApi(state, api));
      }
    },

    cast(state, _api, { id }) {
      if (id === '107:skill') {
        state.tilia = rules.castSkill(state.tilia!);
      }
    },

    isThrownShield: (name: string) => name.startsWith(THROWN_SHIELD),

    throwShield(state: State, api: Api, weapon: ExtractedCombatWeapon) {
      const shield = weaponPart(weapon, 'AdventureFlyShield')!;
      // Stationary close-range model: first contact is at the main, then the
      // actual six-rebound main/boss sequence. Distance is an exposed setting.
      const mainFirst = !weapon.name.endsWith('_P24') && Boolean(potentials[510723]);
      const flight = Math.max(1 / fps, options.distance / combatFixed(shield.moveSpeed));

      rules.shieldTargets(shield.reboundTime, mainFirst).forEach((target, index) =>
        api.schedule(
          {
            kind: '107:shield-contact',
            actor: ACTOR,
            data: {
              target,
              rebounds: index > shield.reboundTime ? -1 : index - (mainFirst ? 1 : 0),
            },
            snapshot: model.attributes(state, ACTOR),
            hitId: shield.hitDamageId,
            feature: shield.hitFeatureData,
            featureFlags: shield.hitFlags ?? 0,
          },
          flight * (index + 1),
        ),
      );
    },

    weaponSpawned(state: State, api: Api, name: string) {
      if (name === 'AreaEffect_107_Support_Skill_P25_Boom') {
        rules.activateP25(scriptApi(state, api));
      }
    },

    events: {
      '107:shield-contact'(state, event, api) {
        const target = event.data!.target as 'main' | 'boss';
        const bossHp = state.boss!.hp / state.boss!.maxHp;
        const rebounds = Number(event.data!.rebounds ?? 0);

        state.tilia = rules.shieldHit(
          state.tilia!,
          scriptApi(state, api),
          target,
          bossHp,
          true,
          rebounds,
        );
        if (target === 'boss') {
          model.resolveHit(state, event, api);
        }
      },
    },
  } satisfies BuiltInCharacter & Record<string, unknown>;

  return { rules, character };
}
