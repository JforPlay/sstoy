/**
 * 카에데 (121): Main
 * Combat rules when used as the main character
 */

import { combatTagHash as hash } from '../../common/tags';
import { combatFixed } from '../../weapons/weapons';
import type { SupportCombatAdapter, SupportCombatApi, SupportProjectilePath } from '../adapter';
import type { MainFactoryContext } from '../registry';

// =============================================================================
// TYPES
// =============================================================================

export interface Kaede121Shared {
  ultGeneration: number;
  mainShields: string[];
}

interface KaedeMainState extends Kaede121Shared, Record<string, unknown> {
  stage: number;
  normalTag: string;
  normalEnd: number;
  enhanced: boolean;
  chiRe: boolean;
  cd: Record<string, number>;
}

// =============================================================================
// CONSTANTS
// =============================================================================

/**
 * Kaede (121) main. Source: AIScript.Character._12101 (ParallelScript,
 * ParallelScript_MainControl, SkillScript_NormalAttack,
 * SkillScript_Skill_(Enhance_)MainControl, SkillScript_Ultra,
 * CommonHelper_12101).
 */
export const T121 = {
  NORMAL: hash('121NrmAtk'),
  SWORD: hash('121_Sword_Damage'),
  SHIELD: hash('121_Shield_Damage'),
  BASE_SHIELD: hash('121_Base_Shield_Damage'),
  FLOWER: hash('121_Flower_Damage'),
  EXTRA: hash('121_ExtraDamage_Trigger'),
  PIERCE: hash('121_Pierce_Damage'),
  P25: hash('121_P25_Debuff_Trigger'),
  P42: hash('121_P42_Debuff_Trigger'),
};

const FIRE = 2;
const VANGUARD = 1;
const BALANCE = 2;
const SUPPORT = 3;
export const P11_JOBS = [BALANCE];
export const P31_JOBS = [BALANCE, SUPPORT];
const FPS = 60;
const NORMAL_TAGS = ['Normal_Attack_1', 'Normal_Attack_2', 'Normal_Attack_3'];

// =============================================================================
// COMBAT RULES
// =============================================================================

/**
 * Whether a character has the fire element
 */
export function isFire121(api: SupportCombatApi, actor: string) {
  return api.actorInfo(actor).element === FIRE;
}

/**
 * CommonHelper_12101.CheckTeamAllFireOrHuaLingLvTuan.
 */
export function teamFireOr316(api: SupportCombatApi) {
  return api.party.every((actor) => isFire121(api, actor) || is316(api, actor));
}

/**
 * P11/P31: every member, then the job-class extra buff.
 */
export function teamBuff121(api: SupportCombatApi, id: number, extra: number, jobs: number[]) {
  for (const actor of api.party) {
    api.buffs.add(actor, id, api.actor);
    if (jobs.includes(api.actorInfo(actor).job)) {
      api.buffs.add(actor, extra, api.actor);
    }
  }
}

/**
 * CommonHelper_12101.AddFireVanguardHuaLingBuff_P29 (another member only).
 */
export function fireVanguard121(api: SupportCombatApi) {
  return api.party.some(
    (actor) =>
      actor !== api.actor &&
      ((isFire121(api, actor) && api.actorInfo(actor).job === VANGUARD) || is316(api, actor)),
  );
}

/**
 * Tracks shields on the controlled member (LB2).
 */
export function trackShield121<S extends Kaede121Shared>(
  state: S,
  api: SupportCombatApi,
  shield: { id: number; owner: string },
  added: boolean,
): S {
  if (shield.owner.split('#')[0] !== api.main) return state;
  const key = String(shield.id);
  const rest = state.mainShields.filter((id) => id !== key);

  return { ...state, mainShields: added ? [...rest, key] : rest };
}

/**
 * Big_P01 (straight, penetrating) splits into two Bezier_P01 at the end
 * of its life; the split is scheduled here.
 */
export function shootP01(api: SupportCombatApi, fan: boolean) {
  // ShootP01Bullets: one bullet forward. ShootP02FanBullets: two bullets
  // at -15/+15 degrees toward the target.
  const angles = fan ? [-15, 15] : [0];
  for (const angle of angles) {
    const radians = (angle * Math.PI) / 180;
    const path = { x: 0, z: 0, dx: Math.cos(radians), dz: Math.sin(radians) };

    api.directionalProjectile('Bullet_12101_Skill_Main_Big_P01', path);
    api.schedule('p01-split', bulletLife(api, 'Bullet_12101_Skill_Main_Big_P01'));
  }
}

/**
 * SkillScript_Ultra "121_Ultra_Bullet" + ParallelScript phase 2.
 */
export function ultraBullet121<S extends Kaede121Shared>(state: S, api: SupportCombatApi): S {
  const generation = state.ultGeneration + 1;
  const name = 'Bullet_12101_Ultra_Main_First';
  const path = { x: 0, z: 0, dx: 1, dz: 0 };

  api.directionalProjectile(name, path);
  // CheckUltraBulletPhase2: once the first bullet has travelled 6m it is
  // removed and the second bullet is shot from that position.
  const life = bulletLife(api, name);

  for (let frame = 1; frame / FPS < life; frame++) {
    const at = api.projectilePosition!(name, path, frame / FPS);
    if (at && Math.hypot(at.x, at.z) >= 6 - 1e-9) {
      api.schedule('ult-phase2', frame / FPS, { generation, x: at.x, z: at.z });
      break;
    }
  }

  return { ...state, ultGeneration: generation };
}

/**
 * Handle the bullet split and second phase of the ultimate
 */
export function ultraEvent121<S extends Kaede121Shared>(
  state: S,
  api: SupportCombatApi,
  name: string,
  data: Record<string, number | string>,
  p43: boolean,
): S {
  if (name === 'p01-split') {
    for (let n = 0; n < 2; n++) {
      api.projectile('Bullet_12101_Skill_Main_Bezier_P01');
    }
  }

  if (name === 'ult-split') {
    for (let n = 0; n < 4; n++) {
      api.projectile('Bullet_12101_Ultra_Bezier');
    }
  }

  if (name === 'ult-phase2' && data.generation === state.ultGeneration) {
    api.stopWeapons('Bullet_12101_Ultra_Main_First', true);
    const x = Number(data.x);
    const z = Number(data.z);
    const dx = api.distance - x;
    const dz = -z;
    const length = Math.hypot(dx, dz);
    // Aimed at the target position; a bullet exactly on it uses forward.
    const path = length > 1e-9 ? { x, z, dx, dz } : { x, z, dx: 1, dz: 0 };
    const second = 'Bullet_12101_Ultra_Main_Second';

    api.directionalProjectile(second, path);
    const { life } = bulletEnd(api, second, path);

    // Split (4 Ultra_Bezier) on finish; the finish area is engine-native.
    api.schedule('ult-split', life);

    // P43: every 2s while the second bullet lives, 4 tracing bullets at
    // the boss when it is within 2.5m of the bullet.
    if (p43) {
      for (let at = 2; at < life - 1e-9; at += 2) {
        api.schedule('ult-p43', at, { generation: state.ultGeneration, elapsed: at, ...path });
      }
    }
  }

  if (name === 'ult-p43' && data.generation === state.ultGeneration) {
    const path = { x: Number(data.x), z: Number(data.z), dx: Number(data.dx), dz: Number(data.dz) };
    const at = api.projectilePosition!(
      'Bullet_12101_Ultra_Main_Second',
      path,
      Number(data.elapsed),
    );

    if (at && Math.hypot(api.distance - at.x, at.z) <= 2.5) {
      for (let n = 0; n < 4; n++) {
        api.projectile('Bullet_12101_Ultra_Bezier_P43');
      }
    }
  }

  return state;
}

/**
 * Create the combat rules for the selected potentials
 */
export function createMain121(
  potentials: Record<number, number>,
  _context?: MainFactoryContext,
): SupportCombatAdapter<KaedeMainState> {
  const has = (index: number) => Boolean(potentials[512100 + index]);
  /** ParallelBase.CheckPerkCd: the first check passes. */
  const ready = (state: KaedeMainState, api: SupportCombatApi, key: string, seconds: number) => {
    const last = state.cd[key];

    if (last !== undefined && api.time - last < seconds - 1e-9) return false;
    state.cd = { ...state.cd, [key]: api.time };

    return true;
  };

  function sword(api: SupportCombatApi) {
    api.hit(has(3) ? 121310301 : 121310003);
  }

  return {
    potentials: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 41, 42, 43].map((n) => 512100 + n),
    actions: (cinematics) => [
      { kind: 'normal', skill: 12110000, tag: 'Normal_Attack_1', normal: true, automatic: true },
      // 12131000/12131001 share one button and a synced section (4s).
      { kind: 'skill', skill: 12131000, tag: 'Skill_Main_Base' },
      { kind: 'ultimate', skill: 12140000, tag: cinematics ? 'Ultra_TL' : 'Ultra_NoTL' },
      ...(has(12)
        ? [
            {
              kind: 'dodge',
              skill: 12120000,
              tag: [3],
              flag: 16,
              automatic: true,
              charges: 2,
              spBudget: null,
            },
          ]
        : []),
    ],

    initialize(api) {
      if (has(11) && teamFireOr316(api)) {
        teamBuff121(api, 12111001, 12111101, P11_JOBS);
      }

      return {
        stage: 0,
        normalTag: NORMAL_TAGS[0]!,
        normalEnd: -10,
        enhanced: false,
        chiRe: false,
        cd: {},
        ultGeneration: 0,
        mainShields: [],
      };
    },

    procFacts: (state) => ({ mainHasShield: state.mainShields.length > 0 }),
    shieldChanged: (state, api, shield, added) => trackShield121(state, api, shield, added),
    automatic: (_state, api) =>
      has(12) && !api.buffs.count(api.actor, 12112001) && api.skillReady?.('dodge')
        ? 'dodge'
        : 'normal',
    comboTag: (state, _api, key) =>
      key === 'normal'
        ? state.normalTag
        : key === 'skill'
          ? state.enhanced
            ? 'Skill_Main_Enhance'
            : 'Skill_Main_Base'
          : null,

    cast(state, api, key) {
      if (key === 'normal') {
        // SaveComboIndexTime = 1s after the last normal skill disabled.
        const count = Math.min(2, api.time > state.normalEnd + 1 ? 0 : state.stage);
        const tag =
          has(8) && api.buffs.count(api.actor, 12100011)
            ? count % 2 === 0
              ? NORMAL_TAGS[0]!
              : 'Normal_Attack_Sp_P08'
            : NORMAL_TAGS[count]!;

        return { ...state, stage: count, normalTag: tag };
      }

      if (key === 'skill') {
        // RefreshMainSkillBind: 2 ChiRe stacks bind the enhanced skill,
        // whose OnSkillEnable removes them. Base enable resets SkillHasAddChiRe.
        const enhanced = api.buffs.count(api.actor, 12100001) >= 2;
        if (enhanced) {
          api.buffs.remove(api.actor, 12100001);
        }

        return { ...state, enhanced, chiRe: false };
      }

      return state;
    },

    phase(state, api, key, phase) {
      if (key !== 'normal' || phase !== 'anticipation') return state;

      const stage =
        has(8) && api.buffs.count(api.actor, 12100011)
          ? (state.stage + 1) % 2
          : state.stage + 1 >= 3
            ? 0
            : state.stage + 1;

      return { ...state, stage };
    },

    end(state, api, key) {
      if (key === 'normal') return { ...state, normalEnd: api.time };
      if (key === 'dodge' && has(12)) {
        api.buffs.add(api.actor, 12112001, api.actor);
      }

      return state;
    },

    custom(state, api, name) {
      const normal = /^121_Normal_Attack_([1-4])$/.exec(name);

      if (normal) {
        api.hit(121100000 + Number(normal[1]));
      }

      if (
        name === '121_Skill_Main_Base_ShieldAtk' ||
        (name === '121_Skill_Main_Base_ExShieldAtk' && has(2))
      ) {
        api.hit(121310001);
      }

      if (
        name === '121_Skill_Main_Enhance_ShieldAtk' ||
        (name === '121_Skill_Main_Enhance_ExShieldAtk' && has(2))
      ) {
        api.hit(121310002);
      }

      if (
        name === '121_Skill_Main_Enhance_SwordAtk' ||
        (name === '121_Skill_Main_Enhance_ExSwordAtk' && has(4))
      ) {
        sword(api);
      }

      if (name === '121_Skill_Main_Enhance_Buff') {
        api.buffs.add(api.actor, 12100011, api.actor);
        if (has(4)) {
          api.buffs.add(api.actor, 12104001, api.actor);
        }
      }

      if (name === '121_Skill_Main_Enhance_GetShield') {
        api.shield(12100001, api.actor);
      }
      if (name === '121_Ultra_Buff_P41' && potentials[512141]) {
        api.buffs.add(api.actor, 12141001, api.actor);
      }

      if (name === '121_Ultra_Buff_P42' && potentials[512142]) {
        for (const actor of api.party) {
          api.buffs.add(actor, 12142011, api.actor);
        }
      }

      if (name === '121_Ultra_Bullet') return ultraBullet121(state, api);

      return state;
    },

    event: (state, api, name, data) =>
      ultraEvent121(state, api, name, data, Boolean(potentials[512143])),

    beforeHit(_state, api, tags) {
      const once: { id: number; count: number }[] = [];

      if (has(3) && tags.includes(T121.SWORD)) {
        const count = api.buffs.count('boss', 12103001);
        if (count > 0) {
          once.push({ id: 12103011, count });
        }
      }

      if (has(10) && tags.includes(T121.NORMAL)) {
        once.push({ id: 12110001, count: 1 });
      }
      if (has(10) && tags.includes(T121.SWORD)) {
        once.push({ id: 12110002, count: 1 });
      }

      return once;
    },

    afterHit(state, api, tags) {
      state = { ...state };

      if (tags.includes(T121.BASE_SHIELD) && !state.chiRe) {
        state.chiRe = true;
        api.buffs.add(api.actor, 12100001, api.actor);
      }

      if (tags.includes(T121.SHIELD) && has(1) && ready(state, api, 'p01', 0.5)) {
        shootP01(api, has(2));
      }
      if (has(5) && tags.includes(T121.EXTRA)) {
        api.hit(121310501);
      }

      if (tags.includes(T121.EXTRA) && has(6) && ready(state, api, 'p06', 1)) {
        for (const actor of api.party) {
          if (isFire121(api, actor)) {
            api.buffs.add(actor, 12106001, api.actor);
          }
        }
      }

      if (has(3) && tags.includes(T121.SWORD)) {
        api.buffs.add('boss', 12103001, api.actor);
      }
      if (has(9) && tags.includes(T121.SWORD) && api.hasBuffTag('boss', 'Fire')) {
        api.buffs.add(api.actor, 12109001, api.actor);
      }
      if (potentials[512142] && tags.includes(T121.P42)) {
        api.buffs.add('boss', 12142001, api.actor);
      }

      return state;
    },

    partyHit(state, api, hit) {
      // P07: an assist's SKILL damage while ChiYan is active.
      if (
        has(7) &&
        hit.actor !== api.actor &&
        !hit.actor.includes('#') &&
        hit.damageType === 2 &&
        api.buffs.count(api.actor, 12100011) > 0
      ) {
        const next = { ...state };
        if (ready(next, api, 'p07', 1)) {
          api.hit(121310701);
          return next;
        }
      }

      return state;
    },

    // TriggerFireMark: Shield_Damage always, Sword_Damage with P08.
    // FireElementTriggerType3, Hanabi area at the monster position.
    mark: (tags) =>
      tags.includes(T121.SHIELD) || (has(8) && tags.includes(T121.SWORD))
        ? { element: FIRE, variant: 3, area: 'AreaEffect_121_FireTag6_Hanabi' }
        : null,

    markTriggered(state, api, element, _tags, source) {
      if (element === FIRE && source === api.actor && has(13)) {
        const next = { ...state };
        if (ready(next, api, 'p13', 12)) {
          api.shield(12113001, api.actor);
          return next;
        }
      }

      return state;
    },
  };
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Members with CharacterDes Tag 316 (HasCharacterDescTag).
 */
function is316(api: SupportCombatApi, actor: string) {
  return Boolean(api.actorInfo(actor).tags?.includes(316));
}

/**
 * Get the lifetime of a bullet
 */
function bulletLife(api: SupportCombatApi, name: string) {
  return (
    Math.ceil((combatFixed(api.weaponData!(name, 'AdventureBullet').lifeTime) - 1e-9) * FPS) / FPS
  );
}

/**
 * The finish position used by WeaponFeatureSplitWhenFinish: the last
 * update before lifeTime, as planned by planStraightCombatProjectile.
 */
function bulletEnd(api: SupportCombatApi, name: string, path: SupportProjectilePath) {
  const life = bulletLife(api, name);
  return {
    life,
    end: api.projectilePosition!(name, path, life - 1 / FPS) ?? { x: path.x, z: path.z },
  };
}
