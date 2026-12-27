/**
 * 카시미라 (108): Combat Model
 * Connects the support rules to the combat model
 */

import { ACTION_FLAG, CHARACTER, HIT_FEATURE, MARK_BUFF } from '../../common/ids';
import {
  createKasimiraSharedRules,
  createKasimiraSupportRules,
  planKasimiraSupportVolley,
  type KasimiraSupportApi,
} from './rules';
import { rollCombatPercent } from '../../common/random';
import { combatTagHash } from '../../common/tags';
import { chainCombatCombos } from '../../engine/timeline';
import { createAction } from '../../model/actions';
import type { Api, BuiltInCharacter, CombatModel, HitScope, State } from '../../model/model';

// =============================================================================
// CONSTANTS
// =============================================================================

const ID = CHARACTER.kasimira;
const ACTOR = String(ID);
const SKILL = { skill: 10832000, ultimate: 10840000 } as const;
const ULTIMATE_LOOPS = 5;
const BOMB = 'Bullet_108_B2_Skill';

/**
 * Chance that a volley fires its extra bombs.
 */
const EXTRA_BOMBS = { potential: 510829, chance: 10852901 } as const;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Kasimira as a support: a volley of bombs and a looping ultimate.
 */
export function createKasimira(model: CombatModel) {
  const { party, contexts, tables, options, time, getCombo } = model;
  const potentials = contexts[ACTOR]?.potentials ?? {};
  const rules = createKasimiraSupportRules(potentials, combatTagHash('108_Ultra'));
  const shared = createKasimiraSharedRules(potentials, 0, party);

  const scriptApi = (state: State, api: Api): KasimiraSupportApi => ({
    actor: ACTOR,
    time: time(state),
    buffs: model.buffApi(state),
    parameter: (id) => model.parameter(ACTOR, id),
    randomPercent: () => rollCombatPercent(state.script),
    resetSupportCooldown: () => api.resetCooldown('108:skill'),
    area(name) {
      model.spawnWeapon(state, api, ACTOR, name, { travelDistance: 0 });
    },

    deathExplosion(hitId, _radius, targetBuff) {
      api.schedule(
        {
          kind: 'impact',
          actor: ACTOR,
          hitId,
          feature: { buffIdsForTarget: [targetBuff] },
          featureFlags: HIT_FEATURE.addToTarget,
        },
        0,
      );
    },
  });

  const character = {
    actor: ACTOR,

    actions() {
      const tag = options.cinematics ? 'Ultra_TL_Loop' : 'Ultra_NoTL_Loop';
      // The first clip is the entrance. The coroutine advances five loop
      // completions, then starts the selected final shot as a new combo.
      const ultimate = chainCombatCombos([
        { combo: getCombo(ID, tag, 0) },
        ...Array.from({ length: ULTIMATE_LOOPS }, () => ({ combo: getCombo(ID, tag, 1) })),
        { combo: getCombo(ID, potentials[510842] ? 'Ultra_P42_End' : 'Ultra_End') },
      ]);

      return [
        createAction(tables, '108:skill', SKILL.skill, getCombo(ID, 'B2_Skill'), ACTION_FLAG.skill),
        createAction(tables, '108:ultimate', SKILL.ultimate, ultimate, ACTION_FLAG.ultimate),
      ];
    },

    initialize(state) {
      state.kasimira = rules.initial();
      state.kasimiraShared = shared.initial();
    },

    // ReceiveAttack precedes BeforeHit/ReceiveDamage in the client. Debuffs
    // applied here can affect this very hit, not just the following projectile.
    attacked({ state, api, hit }) {
      const context = scriptApi(state, api);
      shared.attacked(context, hit.tags, 'boss');
      state.kasimira = rules.attacked(state.kasimira!, context, hit.tags, 'boss');
    },

    beforeHit({ state, api, event, hit, info }) {
      const context = scriptApi(state, api);
      const broken = state.boss!.brokenUntil > time(state);
      const element = tables.characters[Number(event.actor)]!.EET ?? 0;
      const ids = rules.beforePartyHit(state.kasimira!, context, element, info.slot, broken);

      if (event.actor === ACTOR) {
        ids.push(
          ...shared.beforeSelfHit(context, hit.tags),
          ...rules.beforeSelfHit(hit.tags, hit.element, broken),
        );
      }

      return ids.map((id) => ({ id, count: 1, source: ACTOR }));
    },

    afterHit({ state, api, hit }: HitScope) {
      const context = scriptApi(state, api);

      state.kasimiraShared = shared.afterSelfHit(state.kasimiraShared!, context, hit.tags);
      rules.afterSelfHit(context, hit.tags, 'boss');

      if (
        shared.canTriggerFireMark(hit.tags) &&
        model.buffApi(state).count('boss', MARK_BUFF.fire) &&
        model.markReady(state, 'lastFireMark')
      ) {
        model.buffApi(state).remove('boss', MARK_BUFF.fire);
        state.script.lastFireMark = time(state);
        api.schedule({ kind: 'impact', actor: ACTOR, hitId: shared.fireMarkHit.hitId }, 0);
      }
    },

    custom(state, api, name) {
      if (name !== 'ShootStart') return;
      const hasExtra = Boolean(potentials[EXTRA_BOMBS.potential]);
      const chance = hasExtra ? model.parameter(ACTOR, EXTRA_BOMBS.chance) : 0;
      const roll = hasExtra ? rollCombatPercent(state.script) : 100;

      for (const launch of planKasimiraSupportVolley(potentials, chance, roll)) {
        api.schedule(
          { kind: 'weapon-spawn', actor: ACTOR, data: { name: launch.projectile } },
          launch.time,
        );
      }
    },

    otherUltimateCast(state: State, api: Api) {
      shared.otherActorUltimate(scriptApi(state, api));
    },

    cast(state, api, { id }) {
      if (id === '108:skill') {
        state.kasimira = rules.cast(state.kasimira!, scriptApi(state, api));
      }
    },

    actionEnded(state, api, { id }) {
      if (id === '108:ultimate') {
        shared.ownUltimateEnd(scriptApi(state, api));
      }
    },

    isBomb: (name: string) => name === BOMB,
    events: {
      '108:bomb-finish'(state, _event, api) {
        rules.bulletFinished(scriptApi(state, api), true, 'Bullet108B2Skill');
      },
    },
  } satisfies BuiltInCharacter & Record<string, unknown>;

  return { rules, shared, character };
}
