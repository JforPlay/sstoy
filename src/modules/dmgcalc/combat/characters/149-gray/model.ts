/**
 * 그레이 (149): Combat Model
 * Connects the support rules to the combat model
 */

import { createGraySupportRules, type GrayApi } from './rules';
import { ACTION_FLAG, CHARACTER, ELEMENT } from '../../common/ids';
import { chainCombatCombos } from '../../engine/timeline';
import { createAction } from '../../model/actions';
import type { Api, BuiltInCharacter, CombatModel, HitScope, State } from '../../model/model';

// =============================================================================
// CONSTANTS
// =============================================================================

const ID = CHARACTER.gray;
const ACTOR = String(ID);
const SKILL = { skill: 14932000, ultimate: 14940000 } as const;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Gray as a support. As the main character she has a registered adapter.
 */
export function createGray(model: CombatModel) {
  const { contexts, tables, options, time, getCombo } = model;
  const rules = createGraySupportRules(contexts[ACTOR]?.potentials ?? {}, 0);
  const earthBuffIds = model.taggedBuffIds('Earth');
  const earthActors = model.partyOfElement(ELEMENT.earth).length;

  const scriptApi = (state: State, api: Api): GrayApi => ({
    actor: ACTOR,
    time: time(state),
    distance: options.distance,
    earthActors,
    buffs: model.buffApi(state),
    parameter: (id) => model.parameter(ACTOR, id),
    area(name) {
      model.spawnWeapon(state, api, ACTOR, name, { travelDistance: 0 });
    },
  });

  function triggerEarthMark({ state, api, hit }: HitScope) {
    // Gray adds P31/P42 buffs before removing the mark and spawning it.
    rules.ownEarthMarkTriggered(scriptApi(state, api));
    model.proc(state, 'own-earth-mark', ACTOR, hit.tags, ACTOR);
    model.proc(state, 'earth-mark-triggered', ACTOR, hit.tags);
    api.schedule(
      { kind: 'support-mark-triggered', actor: ACTOR, data: { element: ELEMENT.earth } },
      0,
    );
    for (const id of earthBuffIds) {
      model.buffApi(state).remove('boss', id);
    }
    state.script.lastEarthMark = time(state);
    model.spawnWeapon(state, api, ACTOR, rules.markArea, { travelDistance: 0 });
  }

  const character = {
    actor: ACTOR,

    actions() {
      const skill = chainCombatCombos([
        { combo: getCombo(ID, rules.skillTag, 0) },
        ...Array.from({ length: rules.loopCount }, () => ({
          combo: getCombo(ID, rules.skillTag, 1),
        })),
        { combo: getCombo(ID, rules.skillTag, 2) },
      ]);
      const ultimate = getCombo(ID, rules.ultimateTag(options.cinematics));

      return [
        createAction(tables, '149:skill', SKILL.skill, skill, ACTION_FLAG.skill),
        createAction(tables, '149:ultimate', SKILL.ultimate, ultimate, ACTION_FLAG.ultimate),
      ];
    },

    initialize(state, api) {
      state.gray = rules.initialize(scriptApi(state, api));
    },

    beforeHit({ state, api, event, hit }) {
      if (event.actor !== ACTOR) return [];
      const bossHp = state.boss!.hp / state.boss!.maxHp;

      return rules
        .beforeHit(state.gray!, scriptApi(state, api), hit.tags, bossHp)
        .map((once) => ({ ...once, source: ACTOR }));
    },

    afterHit(scope) {
      const { state, api, hit } = scope;
      state.gray = rules.afterHit(state.gray!, scriptApi(state, api), hit.tags);

      if (
        rules.canTriggerEarthMark(hit.tags) &&
        model.hasBuffTag(state, 'boss', 'Earth') &&
        model.markReady(state, 'lastEarthMark')
      ) {
        triggerEarthMark(scope);
      }
    },

    custom(state, api, name) {
      rules.custom(scriptApi(state, api), name);
    },
    partyCast(state: State, api: Api, actor: string, slot: 'skill' | 'ultimate') {
      state.gray = rules.cast(state.gray!, scriptApi(state, api), actor, slot);
    },

    /** Some of her debuffs deal a hit when they run out on their own. */
    buffsExpiring(state: State, api: Api) {
      for (const buff of Object.values(state.buffs)) {
        if (buff.expires === null || buff.expires > time(state)) continue;
        const hitId = rules.naturalExpiryHit(buff.id);
        if (hitId) {
          api.schedule({ kind: 'impact', actor: ACTOR, hitId }, 0);
        }
      }
    },
  } satisfies BuiltInCharacter & Record<string, unknown>;

  return { rules, character };
}
