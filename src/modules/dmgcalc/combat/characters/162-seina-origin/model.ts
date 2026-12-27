/**
 * 세이나(기원) (162): Combat Model
 * Connects the main character rules to the combat model
 */

import { raidAbilityMark } from '../../engine/boss';
import { ACTION_FLAG, CHARACTER, ELEMENT, MARK_BUFF } from '../../common/ids';
import { rollCombatPercent } from '../../common/random';
import { createSeinaRules, type SeinaScriptApi } from './rules';
import type { CombatAction } from '../../engine/runtime';
import { chainCombatCombos } from '../../engine/timeline';
import { createAction } from '../../model/actions';
import type { Api, BuiltInCharacter, CombatModel, HitScope, State } from '../../model/model';

// =============================================================================
// CONSTANTS
// =============================================================================

const ID = CHARACTER.seina;
const JOB_BALANCE = 2;
const NORMAL_STAGES = 4;
const NORMAL_RESET_SECONDS = 2;
const SKILL = { normal: 16210000, main: 16231000, extra: 16231002, ultimate: 16240000 } as const;
const BUFF = { extraSkillStack: 16202011, superNormalStack: 16204011 } as const;

const PARAMETER = {
  extendedMainSp: 16201011,
  burstRegenSp: 16243002,
  burstRegenInterval: 16243011,
} as const;

/**
 * Falling sword with a random landing point around the boss.
 */
const FALLING_SWORD = {
  name: 'AreaEffect_162_LeiDianZhongJian_Fall_Skil_Main',
  radius: 3,
} as const;

/**
 * Sword left on the field; picking it up charges the super normal attack.
 */
const FIELD_SWORD = 'AreaEffect_162_LeiDianZhongJian_Hold';
const FIELD_SWORD_PICKUP_SECONDS = 0.3;

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Seina (Origin) as the main character.
 */
export function createSeina(model: CombatModel) {
  const { main, party, lightParty, contexts, tables, options, time, parameter, getCombo } = model;
  const { potentials, limitBreak } = contexts[main]!;
  const rules = createSeinaRules(potentials, limitBreak, tables.timings.rules.BuffId_Glimmer!);
  const extendedMain = Boolean(potentials[516201]);
  const superNormal = Boolean(potentials[516204]);

  const normalTag = (stage: number) => `162Atk${stage + 1}${stage < 3 && superNormal ? '_P3' : ''}`;
  const mainSkillStart = () => getCombo(ID, extendedMain ? 'Skill_Main1_P1' : 'Skill_Main1');
  const buffLimit = (id: number) => model.buffValue(id, main).LaminatedNum!;

  const scriptApi = (state: State, api: Api): SeinaScriptApi => ({
    time: time(state),
    actor: main,
    balanceActors: party.filter((id) => tables.characters[Number(id)]?.Class === JOB_BALANCE),
    lightActorCount: lightParty.length,
    buffs: model.buffApi(state),
    parameter: (id) => parameter(main, id),

    startBurstRegen(generation) {
      api.schedule(
        { kind: '162:regen', actor: main, data: { generation } },
        parameter(main, PARAMETER.burstRegenInterval),
      );
    },

    sword(hitId) {
      model.spawnWeapon(state, api, main, 'Bullet_162_JianQi_Heng', {
        hitId,
        travelDistance: options.distance,
        returningSword: true,
      });
    },

    area(name, forwardOffset) {
      let position = {};
      if (name === FALLING_SWORD.name) {
        const angle = (rollCombatPercent(state.script) / 100) * 2 * Math.PI;
        position = {
          x: options.distance + FALLING_SWORD.radius * Math.cos(angle),
          z: FALLING_SWORD.radius * Math.sin(angle),
        };
      } else if (forwardOffset !== undefined) {
        position = { x: forwardOffset, z: 0 };
      }

      model.spawnWeapon(state, api, main, name, { travelDistance: 0, ...position });
    },
  });

  function triggerLightMark({ state, api, hit }: HitScope) {
    const buffs = model.buffApi(state);

    buffs.remove('boss', MARK_BUFF.light);
    // Spawn/copy mark attributes BEFORE the mark-trigger event grants wishes.
    model.spawnWeapon(state, api, main, 'AreaEffect_162_LightTrigger_Boom', { travelDistance: 0 });
    state.script.lastMark = time(state);
    state.records = model.records.triggerLightMark(state.records!, buffs, main, true);
    model.recordEvent(state, api, {
      kind: 'mark',
      actor: main,
      element: ELEMENT.light,
      variant: 1,
    });
    rules.onMarkTrigger(scriptApi(state, api));
    state.seina = rules.onMarkSword(state.seina!, scriptApi(state, api));
    model.characters.lightMarkTriggered(state, api);
    model.characters.hotaru?.mainLightMark(state, api);
    model.proc(state, 'light-mark-triggered', main, hit.tags);
    raidAbilityMark(model.boss, main, buffs);
  }

  const character = {
    actor: String(ID),

    actions() {
      const normal = (id: string, tag: string) =>
        createAction(tables, id, SKILL.normal, getCombo(ID, tag), ACTION_FLAG.normal, {
          automatic: true,
        });
      const ultimate = (form: string, tag: string) =>
        createAction(
          tables,
          `162:ultimate:${form}`,
          SKILL.ultimate,
          getCombo(ID, tag),
          ACTION_FLAG.ultimate,
          {
            cooldownKey: '162:ultimate',
          },
        );

      const start = mainSkillStart();
      const mainCombo = chainCombatCombos([
        { combo: start, until: start.activationEnd },
        { combo: getCombo(ID, 'Skill_Main2') },
      ]);

      return [
        ...Array.from({ length: NORMAL_STAGES }, (_, stage) =>
          normal(`162:normal:${stage}`, normalTag(stage)),
        ),
        ...(superNormal ? [normal('162:super-normal', 'Skill_Main_SuperZhong')] : []),
        createAction(tables, '162:skill', SKILL.main, mainCombo, ACTION_FLAG.skill, {
          spBudget: extendedMain
            ? parameter(main, PARAMETER.extendedMainSp) * 10000
            : tables.skills[SKILL.main].GetEnergyLimit,
        }),
        createAction(
          tables,
          '162:extra',
          SKILL.extra,
          getCombo(ID, 'Skill_Main_SuperQing'),
          ACTION_FLAG.skill,
        ),
        ultimate('claymore', 'Ultra_Zhong'),
        ultimate('rapier', 'Ultra_Qing'),
      ];
    },

    initialize(state, api) {
      state.seina = rules.initialize(scriptApi(state, api));
    },

    tick(state: State, api: Api) {
      state.seina = rules.tick(
        state.seina!,
        scriptApi(state, api),
        buffLimit(BUFF.extraSkillStack),
        tables.skills[SKILL.extra].UseTimeHint / 10000,
      );
    },

    beforeHit: ({ state, api, event, hit }) =>
      event.actor === main
        ? rules
            .beforeHit(scriptApi(state, api), hit.tags)
            .map((once) => ({ ...once, source: main }))
        : [],

    afterHit(scope) {
      const { state, api, hit } = scope;
      state.seina = rules.afterHit(state.seina!, scriptApi(state, api), hit.tags);

      if (
        rules.canTriggerMark(hit.tags) &&
        model.buffApi(state).count('boss', MARK_BUFF.light) &&
        model.markReady(state, 'lastMark')
      ) {
        triggerLightMark(scope);
      }
    },

    custom(state, api, name, action) {
      rules.custom(scriptApi(state, api), name, action);
    },

    comboFor(_state, action, attackSpeed) {
      if (action.id === '162:super-normal') {
        return getCombo(ID, 'Skill_Main_SuperZhong', 0, attackSpeed);
      }
      return getCombo(ID, normalTag(Number(action.id.split(':')[2])), 0, attackSpeed);
    },

    automatic(state) {
      if (
        superNormal &&
        model.buffApi(state).count(main, BUFF.superNormalStack) >= buffLimit(BUFF.superNormalStack)
      ) {
        return '162:super-normal';
      }

      const chainExpired =
        time(state) - Number(state.script.lastNormalEnd ?? 0) > NORMAL_RESET_SECONDS &&
        !state.motions[main]?.action.startsWith('162:normal');

      return `162:normal:${chainExpired ? 0 : Number(state.script.normalStage ?? 0)}`;
    },

    canCast(state, { id }) {
      if (id === '162:skill') return state.seina!.extraBoundAt === null;
      if (id === '162:extra') return state.seina!.extraBoundAt !== null;
      if (id.startsWith('162:ultimate:')) return id.endsWith(state.seina!.form);

      return true;
    },

    cast(state, api, { id }) {
      if (id === '162:super-normal') {
        model.buffApi(state).remove(main, BUFF.superNormalStack);
        if (potentials[516210]) {
          state.seina = { ...state.seina!, form: 'claymore' };
        }

        return;
      }

      const slot = seinaSkillSlot(id);
      if (slot) {
        state.seina = rules.cast(
          state.seina!,
          scriptApi(state, api),
          slot,
          mainSkillStart().activationEnd,
        );
      }
    },

    actionEnding(state, api, action) {
      if (action.flag === ACTION_FLAG.normal) {
        state.script.lastNormalEnd = time(state);
      }
      if (action.id === '162:skill') {
        state.seina = rules.endMain(state.seina!, scriptApi(state, api));
      }
    },

    anticipationEnded(state, action) {
      if (action.startsWith('162:normal:')) {
        state.script.normalStage = (Number(action.split(':')[2]) + 1) % NORMAL_STAGES;
      }
    },

    /** Whether the main character picks the weapon up when it lands within reach. */
    collectsSword: (name: string) => superNormal && name === FIELD_SWORD,
    isFieldSword: (name: string) => name === FIELD_SWORD,

    fieldSwordEnded(state: State, api: Api, name: string, x: number, z: number) {
      if (name !== FIELD_SWORD || !potentials[516209]) return;
      model
        .supportApi(state, api, main)
        .directionalProjectile('Bullet_162_P9_LeiDian', { x, z, dx: options.distance - x, dz: -z });
    },

    throwsReturningSword: () => Boolean(rules.returningSword()),
    events: {
      '162:regen'(state, event, api) {
        if (event.data!.generation !== state.seina!.burstGeneration) return;
        if (!model.buffApi(state).count(main, rules.burstBuff)) return;
        api.directSp(main, parameter(main, PARAMETER.burstRegenSp) * 10000);
        api.schedule({ ...event, data: event.data }, parameter(main, PARAMETER.burstRegenInterval));
      },

      '162:collect-sword'(state, event, api) {
        model.cancelWeapon(state, api, event.weaponId!);
        api.schedule(
          {
            kind: 'area-buff',
            actor: main,
            data: { id: BUFF.superNormalStack, target: main, remove: 0 },
          },
          FIELD_SWORD_PICKUP_SECONDS,
        );
      },
    },
  } satisfies BuiltInCharacter & Record<string, unknown>;

  return { rules, character, mainSkillStart };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Get the skill slot of an action
 */
function seinaSkillSlot(id: CombatAction['id']): 'main' | 'extra' | 'ultimate' | undefined {
  if (id === '162:skill') return 'main';
  if (id === '162:extra') return 'extra';

  return id.startsWith('162:ultimate:') ? 'ultimate' : undefined;
}
