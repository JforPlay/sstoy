/**
 * 호타루 (115): Combat Model
 * Connects the support rules to the combat model
 */

import { createHotaruRules, type HotaruScriptApi } from './rules';
import { ACTION_FLAG, CHARACTER, MARK_BUFF } from '../../common/ids';
import { chainCombatCombos } from '../../engine/timeline';
import { createAction } from '../../model/actions';
import type { Api, BuiltInCharacter, CombatModel, HitScope, State } from '../../model/model';

// =============================================================================
// CONSTANTS
// =============================================================================

const ID = CHARACTER.hotaru;
const ACTOR = String(ID);
const NORMAL_STAGES = 4;

const SKILL = {
  normal: 11512000,
  enter: 11532001,
  exit: 11532002,
  area: 11532003,
  ultimate: 11540000,
} as const;

/**
 * The ultimate loops its middle clip until this long after its start.
 */
const ULTIMATE_LOOP_SECONDS = 1.8;
const FLYING_BATCH = { interval: 3, distance: 30 } as const;
const LIGHT_MARK_VARIANT = 2;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Hotaru as a support: enters the field with her skill and fights in a stance.
 */
export function createHotaru(model: CombatModel) {
  const { main, party, lightParty, contexts, tables, options, time, getCombo } = model;
  const potentials = contexts[ACTOR]?.potentials ?? {};
  // Shared breakthrough hooks are dispatched once by the proc module. The
  // rules keep only skill, resource and potential mechanics.
  const rules = createHotaruRules(potentials, tables.timings.rules.BuffId_Glimmer!, 0);
  const allLight = lightParty.length === party.length;

  const scriptApi = (state: State, api: Api): HotaruScriptApi => ({
    time: time(state),
    actor: ACTOR,
    party,
    allLight,
    buffs: model.buffApi(state),
    lightActors: lightParty,
    mainLight: lightParty.includes(main),
    bossHpFraction: state.boss!.hp / state.boss!.maxHp,
    distance: options.distance,
    parameter: (id) => model.parameter(ACTOR, id),
    resetSupportCooldown: () => api.resetCooldown('115:skill'),
    projectile(name) {
      model.spawnWeapon(state, api, ACTOR, name);
    },
    area(name) {
      model.spawnWeapon(state, api, ACTOR, name, { travelDistance: 0 });
    },

    flyingBatch(first) {
      const pattern = rules.flyingPattern(first, allLight);
      for (let index = 0; index < pattern.count; index++) {
        api.schedule(
          {
            kind: 'weapon-spawn',
            actor: ACTOR,
            data: { name: pattern.projectile, distance: FLYING_BATCH.distance },
          },
          pattern.delay + index * pattern.interval,
        );
      }
    },

    areaAttack: () =>
      api.schedule({ kind: 'script-cast', actor: ACTOR, data: { action: '115:area' } }, 0),
    shield: (id) => model.addShield(state, id, main, ACTOR, api),
  });

  function ultimateCombo() {
    const tag = `${options.cinematics ? 'Ultra_TL' : 'Ultra_NoTL_H6'}${potentials[511542] ? '_P42' : ''}`;
    const start = getCombo(ID, tag, 0);
    const loop = getCombo(ID, tag, 1);
    const loops = Math.ceil(Math.max(0, ULTIMATE_LOOP_SECONDS - start.duration) / loop.duration);

    return chainCombatCombos([
      { combo: start },
      ...Array.from({ length: loops }, () => ({ combo: loop })),
      { combo: options.cinematics ? getCombo(ID, 'Ultra_TL_H6') : getCombo(ID, tag, 2) },
    ]);
  }

  const character = {
    actor: ACTOR,

    actions() {
      const automatic = { automatic: true };
      return [
        createAction(
          tables,
          '115:skill',
          SKILL.enter,
          getCombo(ID, 'Support_Blade_Enter'),
          ACTION_FLAG.skill,
          {
            cooldownTiming: 'end',
          },
        ),
        createAction(tables, '115:ultimate', SKILL.ultimate, ultimateCombo(), ACTION_FLAG.ultimate),
        ...Array.from({ length: NORMAL_STAGES }, (_, stage) =>
          createAction(
            tables,
            `115:normal:${stage}`,
            SKILL.normal,
            getCombo(ID, rules.normalTag(stage, allLight)),
            ACTION_FLAG.normal,
            automatic,
          ),
        ),
        ...(potentials[511524]
          ? [
              createAction(
                tables,
                '115:area',
                SKILL.area,
                getCombo(ID, rules.areaTag(allLight)),
                ACTION_FLAG.automatic,
                automatic,
              ),
            ]
          : []),
        createAction(
          tables,
          '115:exit',
          SKILL.exit,
          getCombo(ID, rules.exitTag),
          ACTION_FLAG.automatic,
          automatic,
        ),
      ];
    },

    initialize(state, api) {
      state.hotaru = rules.initialize(scriptApi(state, api));
    },
    tick(state: State, api: Api) {
      state.hotaru = rules.tick(state.hotaru!, scriptApi(state, api));
    },

    beforeHit: ({ state, api, event, hit }) =>
      event.actor === ACTOR
        ? rules
            .beforeHit(scriptApi(state, api), hit.tags)
            .map((once) => ({ ...once, source: ACTOR }))
        : [],

    afterHit({ state, api, hit }) {
      if (rules.canApplyMark(hit.tags)) {
        model.buffApi(state).add('boss', MARK_BUFF.light, ACTOR);
      }
      state.hotaru = rules.afterHit(state.hotaru!, scriptApi(state, api), hit.tags);
    },

    mainHit({ state, api, hit }: HitScope) {
      state.hotaru = rules.onMainHit(state.hotaru!, scriptApi(state, api), hit.damageType);
    },
    lightMarkTriggered(state: State, api: Api) {
      rules.onLightMarkTriggered(scriptApi(state, api));
    },
    mainLightMark(state: State, api: Api) {
      rules.onMainMark(scriptApi(state, api), LIGHT_MARK_VARIANT, Boolean(state.motions[ACTOR]));
    },
    custom(state, api, name) {
      state.hotaru = rules.custom(state.hotaru!, scriptApi(state, api), name);
    },
    comboFor: (_state, action, attackSpeed) =>
      getCombo(ID, rules.normalTag(Number(action.id.split(':')[2]), allLight), 0, attackSpeed),

    automatic(state) {
      const { onField, stanceUntil, stage } = state.hotaru!;
      if (!onField || stanceUntil <= 0) return null;

      return time(state) >= stanceUntil ? '115:exit' : `115:normal:${stage}`;
    },

    canCast(state, { id }) {
      const { onField, stanceUntil } = state.hotaru!;

      if (id === '115:exit') return onField && stanceUntil > 0 && time(state) >= stanceUntil;
      if (id === '115:area' || id.startsWith('115:normal:')) {
        return onField && time(state) < stanceUntil;
      }

      return true;
    },

    cast(state, api, { id }) {
      if (id === '115:skill') {
        const entered = rules.enterField(state.hotaru!, scriptApi(state, api));
        state.hotaru = rules.castSkill(entered, scriptApi(state, api));
      } else if (id === '115:ultimate') {
        state.hotaru = rules.ultimate(state.hotaru!, scriptApi(state, api));
      } else if (id === '115:exit') {
        state.hotaru = { ...state.hotaru!, stanceUntil: 0 };
      }
    },

    actionEnding(state, api, { id }) {
      if (id !== '115:skill') return;
      rules.onEntryEnd(scriptApi(state, api));
      model.proc(state, 'entry-end', ACTOR, [], ACTOR);
    },

    actionEnded(state, api, { id }, interrupted) {
      if (id === '115:skill' && !interrupted) {
        state.hotaru = rules.enterStance(state.hotaru!, scriptApi(state, api));
        api.schedule(
          { kind: '115:round', actor: ACTOR, data: { generation: state.hotaru.stanceGeneration } },
          FLYING_BATCH.interval,
        );
      } else if (id === '115:ultimate') {
        state.hotaru = rules.ultimateEnd(state.hotaru!, scriptApi(state, api));
      } else if (id === '115:exit') {
        state.hotaru = rules.leave(state.hotaru!, scriptApi(state, api));
      }
    },

    anticipationEnded(state, action) {
      if (action.startsWith('115:normal:')) {
        state.hotaru = {
          ...state.hotaru!,
          stage: (Number(action.split(':')[2]) + 1) % NORMAL_STAGES,
        };
      }
    },

    events: {
      /** Flying daggers repeat for as long as the same stance lasts. */
      '115:round'(state, event, api) {
        const { stanceGeneration, stanceUntil } = state.hotaru!;
        if (event.data!.generation === stanceGeneration && time(state) < stanceUntil) {
          scriptApi(state, api).flyingBatch(false);
          api.schedule(
            { kind: '115:round', actor: ACTOR, data: event.data },
            FLYING_BATCH.interval,
          );
        }

        model.syncBossShield(state);
      },
    },
  } satisfies BuiltInCharacter & Record<string, unknown>;

  return { rules, character };
}
