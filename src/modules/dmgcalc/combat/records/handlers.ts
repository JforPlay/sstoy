/**
 * Record Handlers
 * Combat effects of each record
 */

import type { DiscContext, DiscHandler } from './runtime';
import { combatTagHash } from '../common/tags';

// =============================================================================
// CONSTANTS
// =============================================================================

const fateRecord: DiscHandler = (context) => {
  const id = context.record.id;
  const extra = id === 214023 ? 'buff_1_extra' : 'buff_1_extraDmg';

  if (context.event.kind === 'init') {
    context.group('buff_1_dmg', context.record.element);
    context.group(
      extra,
      context.record.element,
      1,
      Math.min(
        context.event.fateCards ?? 0,
        id === 214023 ? Infinity : context.value('maxCount_1'),
      ),
    );
    if (id === 214019 && context.level(2)) {
      context.group('buff_2_atk', 2, 2);
    }
    if (id === 214023 && context.level(3)) {
      context.group('buff_3_dmg', 3, 3);
    }
  }

  if (
    id === 214019 &&
    context.level(2) &&
    (context.event.kind === 'init' ||
      (context.event.kind === 'tick' && context.api.time >= context.get('period')))
  ) {
    context.group('buff_2_extraDmg', 2, 2);
    context.set('period', context.api.time + context.value('interval_2'));
  }

  if (
    context.event.kind === 'kill' &&
    context.level(3) &&
    [214021, 214023].includes(id) &&
    context.counter('kills') >= context.value(id === 214021 ? 'count_s3' : 'count_3', 3)
  ) {
    context.group(id === 214021 ? 'buff_s3_extra' : 'buff_3_extra', context.record.element, 3);
    context.set('kills', 0);
  }
};

/**
 * Explicit native script differences. Shared metadata effects are evaluated by
 * combat-disc-runtime; field names intentionally match the extracted client.
 */
export const combatDiscHandlers: Record<number, DiscHandler> = {
  // 메리 서프라이즈
  214048(context) {
    if (context.event.kind === 'remove') {
      if (buffTag(context, 'Carol')) {
        context.api.removeStacks('boss', context.value('buff_s1'), 1);
        if (context.level(3)) {
          context.api.removeStacks('boss', context.value('buffId_s3', 3), 1);
        }
      }

      if (context.event.buff === context.value('buffId_s1_2') && context.level(2)) {
        context.remove('buffId_s2_1', 'boss', 2);
      }

      return;
    }

    const owner = context.event.owner ?? context.event.actor;
    const index = context.api.party.indexOf(owner);

    if (index < 0 || !is(context, 2, owner)) return;
    const field = `dicBuff_s1_${index}`;

    if (
      before(context) &&
      !context.event.entity &&
      context.level(3) &&
      context.api.hasBuffTag('boss', 'Carol')
    ) {
      context.once('once_s3', 3);
    }

    if (hit(context, 2) && !context.event.entity) {
      if (!context.count(field, 'boss')) {
        context.add('buff_s1', 'boss');
        if (context.level(3)) {
          context.add('buffId_s3', 'boss', 3);
        }
      }

      context.add(field, 'boss');
    }

    if (hit(context, 7, true) && context.event.entity && context.count(field, 'boss')) {
      context.remove(field, 'boss');
      context.add('buffId_s1_2', 'boss');

      if (context.level(2)) {
        context.add('buffId_s2_1', 'boss', 2);
        context.group('buffId_s2_2', 2, 2);
      }
    }
  },

  // 요정들의 꿈
  214004(context) {
    if (
      context.event.kind === 'summon' &&
      context.event.entity &&
      is(context, 6, context.event.owner ?? context.event.actor)
    ) {
      if (mainIs(context, 6)) {
        context.add('buffId_s1');
        if (context.level(3)) {
          context.add('buffId_s3', context.main, 3);
        }
      }

      if ((context.event.owner ?? context.event.actor) === context.main) {
        context.add('buffId_s1_Dmg', context.event.entity, 1, context.count('buffId_s1'));
      }
    }

    if (
      hit(context, undefined, true) &&
      context.event.entity &&
      mainIs(context, 6) &&
      is(context, 6, context.event.owner ?? context.event.actor) &&
      context.count('buffId_s1')
    ) {
      context.add('buffId_s1_Hurt', 'boss');
    }

    if (context.event.kind === 'tick' && context.level(2)) {
      const active = Number(context.count('buffId_s1') > 0);
      if (active !== context.get('group')) {
        for (const actor of context.api.actorsByElement(6)) {
          if (active) {
            context.add('buffId_s2', actor, 2);
          } else {
            context.remove('buffId_s2', actor, 2);
          }
        }

        context.set('group', active);
      }
    }
  },

  // 여정의 선물
  214041(context) {
    if (
      !['summon', 'despawn'].includes(context.event.kind) ||
      !is(context, 2, context.event.owner ?? context.event.actor)
    ) {
      return;
    }

    const delta = context.event.kind === 'summon' ? 1 : -1;

    if ((context.event.owner ?? context.event.actor) !== context.main) {
      context.counter('support-minions', delta);
    }
    const count = context.counter('fire-minions', delta);

    for (const [id, minion] of Object.entries(context.state.summons ?? {})) {
      if (minion.alive && is(context, 2, minion.owner)) {
        if (context.get('support-minions') > 0) {
          context.add('buffId_s1', id);
        } else {
          context.remove('buffId_s1', id);
        }
      }
    }

    if (context.level(3)) {
      for (const actor of context.api.actorsByElement(2)) {
        if (count >= context.value('count_s3')) {
          context.add('buffId_s3', actor, 3);
        } else {
          context.remove('buffId_s3', actor, 3);
        }
      }
    }
  },

  // 혁신의 씨앗
  214043(context) {
    if (
      context.event.kind === 'summon' &&
      context.event.entity &&
      (context.event.owner ?? context.event.actor) === context.main &&
      mainIs(context, 6)
    ) {
      context.add('buffId_s1', context.event.entity);
    }

    if (
      context.level(2) &&
      context.event.kind === 'mark' &&
      context.event.element === 6 &&
      context.event.variant === 1 &&
      is(context, 6)
    ) {
      for (const [id, minion] of Object.entries(context.state.summons ?? {})) {
        if (minion.alive && minion.owner === context.event.actor) {
          context.add('buffId_s2', id, 2);
        }
      }
    }

    if (
      context.level(3) &&
      before(context, undefined, true) &&
      mainIs(context, 6) &&
      context.api.hasBuffTag('boss', 'DarkAnZhuo')
    ) {
      if (
        !context.event.entity &&
        context.event.actor === context.main &&
        context.event.hit?.damageType === 2
      ) {
        context.once('once_s3', 3);
      }

      if (context.event.entity && (context.event.owner ?? context.event.actor) === context.main) {
        context.once('once_s3_1', 3);
      }
    }
  },

  // 수면 위의 빛과 그림자
  214055(context) {
    const grant = () => {
      for (const actor of context.api.party) {
        context.add('buffId_1', actor);

        if (context.level(3)) {
          context.add('buffId_3_1', actor, 3);
          if (is(context, 1, actor) && context.api.actorInfo(actor).job === 3) {
            context.add('buffId_3_2', actor, 3);
          }
        }
      }
    };

    if (context.level(1)) {
      residentTick(context, 1, 3, context.value('interval_OnStage'), grant);
    }

    if (
      context.level(1) &&
      cast(context) &&
      is(context, 1) &&
      context.api.actorInfo(context.event.actor).job === 3
    ) {
      grant();
    }

    if (
      context.event.kind === 'buff' &&
      context.event.owner === 'boss' &&
      buffTag(context, 'Water') &&
      context.count('buffId_1', context.event.actor)
    ) {
      context.add('debuffId_1', 'boss');
    }

    if (
      context.event.kind === 'mark' &&
      context.event.element === 1 &&
      context.level(2) &&
      context.count('buffId_1', context.event.actor)
    ) {
      context.add('debuffId_2', 'boss', 2);
    }

    if (
      context.event.kind === 'end' &&
      context.event.slot === 4 &&
      context.level(3) &&
      is(context, 1) &&
      context.api.actorInfo(context.event.actor).job === 3
    ) {
      const n = context.count('buffId_1', context.event.actor);
      context.api.directSp(
        context.event.actor,
        Math.min(
          (context.event.spCapacity ?? 0) *
            context.api.parameter(context.value('energyPercent_3', 3)) *
            n,
          context.api.parameter(context.value('energyCap_3', 3)),
        ),
      );
    }
  },

  // 여름 행진곡
  214058(context) {
    if (cast(context) && context.event.actor === context.main && mainIs(context, 6)) {
      context.add('buffId_1');
      if (context.level(3)) {
        context.add('buffId_3', context.main, 3);
      }
    }

    if (hit(context, 3) && context.count('buffId_1', context.event.actor)) {
      context.group('buffId_1_darkDmg', 6);

      for (const [id, minion] of Object.entries(context.state.summons ?? {})) {
        if (minion.alive && is(context, 6, minion.owner)) {
          context.add('buffId_1_darkDmg', id);
        }
      }
    }

    if (
      context.event.kind === 'mark' &&
      context.level(2) &&
      context.event.actor === context.main &&
      mainIs(context, 6) &&
      context.event.variant === 1
    ) {
      context.add('buffId_2_1', context.main, 2);
    }

    if (
      before(context, undefined, true) &&
      is(context, 6, context.event.owner ?? context.event.actor)
    ) {
      if (context.count('buffId_1_darkDmg', context.event.entity ?? context.event.actor)) {
        context.once('onceId_1_darkDmg');
      }
      if (context.level(2) && max(context, 'buffId_1')) {
        context.once('onceId_2_2', 2);
      }
    }
  },

  // 레모네이드와 홍차
  214018: fateRecord,
  // 원샷원킬
  214019: fateRecord,
  // 반짝이는 순간
  214020: fateRecord,
  // 인연의 만남
  214021: fateRecord,
  // 한밤의 고양이 방울
  214022: fateRecord,
  // 그래피티 무지개
  214023: fateRecord,

  // 야심에 찬 시선
  214012(context) {
    if (
      !context.level(3) ||
      context.event.kind !== 'buff' ||
      !mainIs(context, 6) ||
      !['Dark', 'DarkMark1', 'DarkMark2'].some((tag) => buffTag(context, tag))
    ) {
      return;
    }

    if (
      !(player(context) && context.event.actor !== context.main && is(context, 6)) &&
      !context.event.entity
    ) {
      return;
    }

    if (!context.get('shield-used') || context.api.time > context.get('shield-ready')) {
      context.api.shield(context.value('shield_s3', 3), context.main);
      context.set('shield-used', 1);
      context.set('shield-ready', context.api.time + context.value('cd_s3'));
    }
  },

  // 하나, 둘, 셋, 점프!
  214024(context) {
    if (!context.level(3) || !is(context, 4) || context.event.actor === context.main) return;
    if (context.event.kind === 'buff' && buffTag(context, 'Wind')) {
      context.add('buff_s3', context.event.actor, 3);
    }
    if (before(context) && context.count('buff_s3', context.event.actor, 3)) {
      context.once('once_s3', 3);
    }
  },

  // 용기의 주먹
  214040(context) {
    if (context.event.actor === context.main && mainIs(context, 2)) {
      if (hit(context, 3)) {
        context.add('buffId_s1');
      }
      if (before(context, 3)) {
        context.once('once_s1', 1, context.count('buffId_s1'));
      }
    }

    if (context.event.kind === 'tick') {
      const n = context.count('buffId_s1');
      const old = context.get('last-stacks');

      if (!n && old && context.level(3)) {
        context.add('buffId_s3', context.main, 3, old);
      }
      context.set('last-stacks', n);
    }
  },

  // Memory of Stella
  214049(context) {
    if (
      context.event.kind === 'tick' &&
      (context.event.hpFraction ?? 1) < context.value('hpPercet') &&
      context.api.time >= context.get('shield-ready')
    ) {
      context.api.shield(context.value('shiledId'), context.main);
      context.set('shield-ready', context.api.time + context.value('cd'));
    }
  },

  // 연회장의 그림자
  214050(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.actorsByElement(6)) {
        if (context.api.actorInfo(actor).job === 2) {
          context.add('buffId_2', actor, 2);
        }
      }
    }

    if (
      hit(context, undefined, true) &&
      is(context, 6, context.event.owner ?? context.event.actor) &&
      context.api.actorInfo(context.event.owner ?? context.event.actor).job === 2 &&
      mainIs(context, 6)
    ) {
      context.add('buffId_1');
      if (context.level(2)) {
        context.add('buffId_2_1', context.main, 2);
      }
    }

    if (before(context, 2) && is(context, 6) && mainIs(context, 6) && max(context, 'buffId_1')) {
      context.once('onceId_1');
    }

    if (
      context.event.kind === 'mark' &&
      context.event.actor === context.main &&
      mainIs(context, 6) &&
      context.level(3) &&
      max(context, 'buffId_1')
    ) {
      context.add(context.event.variant === 2 ? 'buffId_3_2' : 'buffId_3_1', context.main, 3);
    }
  },

  // 환희의 순간
  214053(context) {
    if (cast(context) && context.event.actor === context.main && mainIs(context, 2)) {
      context.add('buffId_1_skillDmg');
      context.add('buffId_1_mark');
      if (context.level(2)) {
        context.add('buffId_2_skillDmg', context.main, 2);
      }
    }

    if (
      before(context) &&
      context.event.actor === context.main &&
      mainIs(context, 2) &&
      context.level(3) &&
      max(context, 'buffId_1_mark')
    ) {
      context.once('once_3_ultDmg', 3);
    }

    if (
      hit(context, 2) &&
      context.event.actor === context.main &&
      mainIs(context, 2) &&
      (!context.get('shield-used') || context.api.time > context.get('shield-ready'))
    ) {
      const id = context.value('shieldId_1');

      context.api.removeShield?.(id, context.main);
      for (let i = 0; i < context.count('buffId_1_mark'); i++) {
        context.api.shield(id, context.main);
      }
      context.set('shield-used', 1);
      context.set('shield-ready', context.api.time + context.value('shieldCD'));
    }
  },

  // 날 닮은 너
  214003(context) {
    if (context.level(1)) {
      residentTick(context, 5, 2, 1, (actor) => {
        context.add('buffId_1', actor);
        if (context.level(2)) {
          context.add('buffId_2', actor, 2);
        }
        if (max(context, 'buffId_1', actor) && mainIs(context, 5)) {
          context.add('buffId_1_extra');
        }
      });
    }

    if (
      context.event.kind === 'mark' &&
      context.event.actor === context.main &&
      mainIs(context, 5) &&
      context.level(3) &&
      context.count('buffId_1_extra')
    ) {
      context.add(context.event.variant === 2 ? 'buffId_3_2' : 'buffId_3_1', context.main, 3);
    }
  },

  // 꽃밭의 환영
  214045(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.actorsByElement(6)) {
        if (context.api.actorInfo(actor).job === 2) {
          context.add('buffId_2', actor, 2);
        }
      }
    }

    if (hit(context) && is(context, 6) && context.api.actorInfo(context.event.actor).job === 2) {
      if (context.event.hit?.damageType === 2) {
        context.add('buffId_1', 'boss');
        if (context.level(2)) {
          context.add('buffId_2_1', 'boss', 2);
        }
      }

      if (
        context.level(3) &&
        context.event.hit?.damageType === 3 &&
        mainIs(context, 6) &&
        max(context, 'buffId_1', 'boss')
      ) {
        context.add('buffId_3', context.main, 3);
      }
    }

    if (before(context, undefined, true) && max(context, 'buffId_1', 'boss')) {
      context.once('onceId_1', 1, 1, true);
    }

    if (
      context.event.kind === 'mark' &&
      context.event.actor === context.main &&
      mainIs(context, 6) &&
      context.level(3) &&
      context.count('buffId_3', context.main, 3)
    ) {
      context.add(context.event.variant === 2 ? 'buffId_3_2' : 'buffId_3_1', context.main, 3);
    }
  },

  // 겨울밤 끝의 여명
  214046(context) {
    if (hit(context, 3) && context.event.actor === context.main && mainIs(context, 4)) {
      context.add('buffId_1');
      if (context.level(2)) {
        context.add('buffId_2', context.main, 2);
      }
      if (context.level(3)) {
        context.add('buffId_3', context.main, 3);
      }
    }
  },

  // 편지는 바람을 타고
  214047(context) {
    if (
      hit(context, 2) &&
      is(context, 1) &&
      context.api.actorInfo(context.event.actor).job === 2 &&
      mainIs(context, 1)
    ) {
      context.add('buffId_1');
    }

    if (!before(context, undefined, true)) return;
    const n = context.count('buffId_1');

    if (n >= context.value('count_1') && context.event.hit?.element === 1) {
      context.once('onceId_1');
    }
    if (n >= context.value('count_1_2') && is(context, 1) && context.event.hit?.damageType === 2) {
      context.once('onceId_1_2');
    }

    if (context.event.actor === context.main) {
      if (context.level(2)) {
        context.once('onceId_2', 2, n);
      }
      if (context.level(3)) {
        context.once('onceId_3', 3, n);
      }
    }
  },

  // 별이 향하는 곳
  214051(context) {
    if (context.level(1)) {
      residentTick(context, 5, 2, 1, (actor) => {
        context.add('buffId_1', actor);
        if (context.level(2)) {
          context.add('buffId_2', actor, 2);
        }
      });
    }

    if (
      hit(context) &&
      is(context, 5) &&
      context.api.actorInfo(context.event.actor).job === 2 &&
      max(context, 'buffId_1', context.event.actor)
    ) {
      context.add('debuffId_1', 'boss');
    }

    if (
      context.event.kind === 'mark' &&
      context.event.actor === context.main &&
      mainIs(context, 5) &&
      context.level(3) &&
      context.count('debuffId_1', 'boss')
    ) {
      context.add(context.event.variant === 2 ? 'buffId_3_2' : 'buffId_3_1', context.main, 3);
    }
  },

  // 일렁이는 여름의 잔영
  214056(context) {
    const grant = () => {
      for (const actor of context.api.party) {
        context.add('buffId_1_1', actor);
        if (context.level(2)) {
          context.add('buffId_2', actor, 2);
        }
      }
    };

    if (context.level(1)) {
      residentTick(context, 1, 3, context.value('interval_OnStage'), grant);
    }

    if (
      context.level(1) &&
      cast(context) &&
      is(context, 1) &&
      context.api.actorInfo(context.event.actor).job === 3
    ) {
      grant();
    }

    if (
      context.event.kind === 'mark' &&
      context.event.element === 1 &&
      context.count('buffId_1_1', context.event.actor)
    ) {
      context.add('buffId_1_2', context.event.actor);
    }

    if (
      before(context) &&
      context.level(3) &&
      context.event.hit?.slot === 2 &&
      max(context, 'buffId_1_1', context.event.actor)
    ) {
      context.once('attrId_3', 3);
    }
  },

  // 날아라, 새장 속 새여
  214059(context) {
    if (context.level(1)) {
      residentTick(context, 4, 2, 1, () => context.add('buffId_1'));
    }

    if (hit(context)) {
      const n = context.count('buffId_1', context.event.actor);
      if (n >= 5) {
        context.add('debuffId_1_normal', 'boss');
      }
      if (n >= 10) {
        context.add('debuffId_1_all', 'boss');
      }
    }

    if (before(context) && context.level(2)) {
      if (
        is(context, 4) &&
        context.api.actorInfo(context.event.actor).job === 2 &&
        [1, 2].includes(context.event.hit!.damageType)
      ) {
        context.once('onceId_2_1', 2);
      }

      if (context.event.hit?.damageType === 2) {
        context.once('onceId_2_2', 2, context.count('buffId_1', context.event.actor));
      }
    }

    if (
      context.event.kind === 'mark' &&
      context.event.element === 4 &&
      context.level(3) &&
      context.count('buffId_1', context.event.actor)
    ) {
      for (const actor of context.api.party) {
        context.add(context.event.variant === 2 ? 'buffId_3_2' : 'buffId_3_1', actor, 3);
      }
    }
  },

  // 영원히 반짝이는 빛
  214067(context) {
    const field = context.level(3) ? 'buffId_1_eternal20' : 'buffId_1_eternal10';
    const grant = () => {
      context.add(field);
      if (context.level(2)) {
        context.add('buffId_2_eternalExtra', context.main, 2);
      }
      if (context.level(3) && max(context, field)) {
        context.add('buffId_3_full', context.main, 3);
      }
    };

    if (context.level(2)) {
      residentTick(context, 5, 2, context.value('inSceneInterval'), grant);
    }

    if (
      hit(context) &&
      context.event.actor === context.main &&
      mainIs(context, 5) &&
      [1, 2].includes(context.event.hit!.damageType) &&
      context.counter('hits') >= context.value('hitCountThreshold')
    ) {
      context.set('hits', 0);
      grant();
    }

    if (
      cast(context) &&
      context.level(3) &&
      is(context, 5) &&
      context.api.actorInfo(context.event.actor).job === 3
    ) {
      grant();
    }

    if (before(context) && is(context, 5) && context.count(field)) {
      context.once('onceId_1_teamLightDmg');
    }

    if (
      context.event.kind === 'tick' &&
      context.level(2) &&
      context.count('buffId_2_eternalExtra', context.main, 2) !== context.count(field)
    ) {
      context.remove('buffId_2_eternalExtra', context.main, 2);
      context.add('buffId_2_eternalExtra', context.main, 2, context.count(field));
    }
  },

  // 고양이의 보물
  214029(context) {
    if (cast(context) && context.event.actor === context.main && mainIs(context, 2)) {
      context.add('buffId_1_skillDmg');
      context.add('buffId_1_mark');
      if (context.level(2)) {
        context.add('buffId_2_crit', context.main, 2);
      }
    }

    if (
      before(context) &&
      context.event.actor === context.main &&
      mainIs(context, 2) &&
      context.level(3) &&
      max(context, 'buffId_1_mark')
    ) {
      context.once('once_3_fireDmg', 3);
    }

    if (hit(context, 2) && context.event.actor === context.main && mainIs(context, 2)) {
      copy(context, 'buffId_1_mark', 'buffId_1_debuff');
    }
  },

  // 해골과의 춤사위
  214033(context) {
    if (context.event.kind === 'init') {
      context.group('buff_1_dmg', 3);
    }
    if (before(context, 2) && is(context, 3) && mainIs(context, 3)) {
      context.once('once_1_skill');
    }

    if (context.event.kind === 'init' && mainIs(context, 3)) {
      context.group('buff_1_dehurt', 3);
      if (context.level(2)) {
        context.group('buff_2_atk', 3, 2);
      }
    }
  },

  // 전설을 잡아라
  214037(context) {
    if (
      context.event.kind === 'mark' &&
      context.event.element === 3 &&
      player(context) &&
      is(context, 3)
    ) {
      context.add('buff_1_dmg', 'boss');
    }

    if (context.event.kind === 'heal' && context.level(2) && is(context, 3)) {
      context.group('buff_2_dmg', 3, 2);
    }
  },

  // 술 익는 밤의 등불
  214042(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.actorsByElement(3)) {
        if (context.api.actorInfo(actor).job === 2) {
          context.add('buffId_s2', actor, 2);
        }
      }
    }

    if (hit(context, 2) && is(context, 3) && context.api.actorInfo(context.event.actor).job === 2) {
      context.group('buffId_s1', 3);
    }

    if (
      hit(context) &&
      context.level(3) &&
      context.event.actor === context.main &&
      mainIs(context, 3) &&
      context.counter('hits') >= context.value('count_s3', 3)
    ) {
      context.add('buffId_s3', context.main, 3);
      context.set('hits', 0);
    }
  },

  // 봄빛 드리운 새 아침
  214044(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.actorsByElement(3)) {
        if (context.api.actorInfo(actor).job === 2) {
          context.add('buffId_s2', actor, 2);
        }
      }
    }

    if (hit(context, 2) && is(context, 3) && context.api.actorInfo(context.event.actor).job === 2) {
      context.add('buffId_s1', 'boss');
    }

    if (before(context, 2) && is(context, 3)) {
      if (
        context.level(2) &&
        context.event.actor === context.main &&
        context.count('buffId_s1', 'boss')
      ) {
        context.once('once_s2', 2);
      }

      if (context.level(3) && context.count('buffId_s3', context.event.actor, 3)) {
        context.once('once_s3', 3);
      }
    }

    if (
      hit(context, 2) &&
      context.level(3) &&
      context.event.actor === context.main &&
      mainIs(context, 3) &&
      context.count('buffId_s1', 'boss') &&
      context.counter('hits') >= context.value('count_s3', 3)
    ) {
      context.group('buffId_s3', 3, 3);
      context.set('hits', 0);
    }
  },

  // 기적의 손길
  214052(context) {
    if (!is(context, 3) || context.api.actorInfo(context.event.actor).job !== 1) return;
    const field = context.level(3) ? 'buffId_3_kla' : 'buffId_1';

    if (cast(context)) {
      context.add(field, context.event.actor);
      if (context.level(2)) {
        context.add(context.level(3) ? 'buffId_2_2' : 'buffId_2_1', context.event.actor, 2);
      }
      if (context.count(field, context.event.actor) >= 2) {
        context.add('buffId_1_atk', context.event.actor);
      }
    }

    if (before(context, 2) && context.count(field, context.event.actor) >= 1) {
      context.once('onceId_1');
    }
    if (before(context, 3) && context.level(3) && context.count(field, context.event.actor) >= 3) {
      context.once('onceId_3', 3);
    }
  },

  // 마이크로 원더랜드
  214054(context) {
    if (!is(context, 3) || context.api.actorInfo(context.event.actor).job !== 1) return;
    const field = context.level(3) ? 'buffId_3_spa' : 'buffId_1';

    if (context.event.kind === 'end' && context.event.slot === 2) {
      context.add(field, context.event.actor);
      if (context.level(2)) {
        context.add(context.level(3) ? 'buffId_2_2' : 'buffId_2_1', context.event.actor, 2);
      }
      if (context.level(3) && context.count(field, context.event.actor) >= 3) {
        context.add('buffId_3_atk', context.event.actor, 3);
      }
    }

    if (hit(context, 2) && context.count(field, context.event.actor) >= 1) {
      context.add('debuffId_1', 'boss');
    }
    if (before(context, 2) && context.count(field, context.event.actor) >= 2) {
      context.once('onceId_1');
    }
  },

  // 장막 아래의 단잠
  214068(context) {
    if (hit(context) && is(context, 3) && context.api.actorInfo(context.event.actor).job === 2) {
      if (context.event.hit?.damageType === 1 && context.count('buffId_1_you', 'boss')) {
        context.add('buffId_1_youNormal', 'boss');
      }
      context.add('buffId_1_you', 'boss');
    }

    if (hit(context, 1) && context.level(3) && context.event.actor !== context.main) {
      context.add('buffId_3_leaf', context.event.actor, 3);
    }

    if (before(context) && context.count('buffId_1_you', 'boss')) {
      if (context.level(2) && is(context, 3) && [1, 2].includes(context.event.hit!.damageType)) {
        context.once('onceId_2_dmg', 2);
      }

      if (
        context.level(3) &&
        context.event.actor === context.main &&
        mainIs(context, 3) &&
        context.event.hit?.damageType === 2
      ) {
        context.once('onceId_3_skill', 3);
      }
    }
  },

  // 응급 구조
  214069(context) {
    if (before(context, 1) && is(context, 3) && context.event.actor !== context.main) {
      context.once('onceId_1_assistNormal');
    }
    if (cast(context) && is(context, 3) && context.api.actorInfo(context.event.actor).job === 2) {
      context.add('buffId_1_youyou');
    }
    if (context.event.kind === 'mark' && context.event.element === 3 && context.level(2)) {
      context.group('buffId_2_ultimate', 3, 2);
    }

    if (context.event.kind === 'tick' && context.level(3)) {
      for (const actor of context.api.actorsByElement(3)) {
        if (max(context, 'buffId_1_youyou')) {
          if (!context.count('buffId_3_atk', actor, 3)) {
            context.add('buffId_3_atk', actor, 3);
          }
        } else {
          context.remove('buffId_3_atk', actor, 3);
        }
      }
    }
  },

  // 푸른 하늘 너머로
  214008(context) {
    if (
      hit(context, 2) &&
      player(context) &&
      is(context, 1) &&
      context.api.actorInfo(context.event.actor).job === 2
    ) {
      context.add('buffId_1', 'boss');
    }

    if (!before(context)) return;
    const n = context.count('buffId_1', 'boss');

    if (n >= context.value('count_1')) {
      context.once('onceId_1', 1, 1, true);
    }
    if (n >= context.value('count_1_2')) {
      context.once('onceId_1_2', 1, 1, true);
    }

    if (player(context) && mainIs(context, 1)) {
      if (context.event.actor === context.main && context.level(2)) {
        context.once('onceId_2', 2, n);
      }
      if (context.level(3)) {
        context.once('onceId_3', 3, n);
      }
    }
  },

  // 사슴의 울음
  214015(context) {
    if (cast(context) && is(context, 4) && context.level(2)) {
      context.add('buffId_s2', context.event.actor, 2);
    }

    if (hit(context, 2) && is(context, 4) && context.event.actor !== context.main) {
      context.add('buffId_s1', 'boss');

      if (context.count('buffId_s1', 'boss') >= context.value('maxCount_s1')) {
        context.remove('buffId_s1', 'boss');
        context.add('buffId_s1_skill', 'boss');
      }
    }

    if (
      before(context) &&
      mainIs(context, 4) &&
      context.event.actor === context.main &&
      context.level(3) &&
      context.count('buffId_s1', 'boss')
    ) {
      context.once('once_s3', 3);
    }
  },

  // 봄날의 기록
  214016(context) {
    if (
      (cast(context) || context.event.kind === 'charge') &&
      context.event.actor === context.main &&
      mainIs(context, 4)
    ) {
      context.add('buffId_1');
      if (context.level(2)) {
        context.add('buffId_2', context.main, 2);
      }
      if (context.level(3)) {
        context.add('buffId_3', context.main, 3);
      }
    }

    if (hit(context, 1) && context.count('buffId_1', context.event.actor)) {
      copy(context, 'buffId_1', 'buffId_1_atk');
    }
    if (hit(context, 2) && context.count('buffId_1', context.event.actor)) {
      copy(context, 'buffId_1', 'buffId_1_skill');
    }
  },

  // 불꽃
  214017(context) {
    if (context.event.kind === 'remove' && context.event.buff === context.value('buffId_s1_burn')) {
      context.remove('buffId_s1_atk', context.event.owner);
      if (context.level(3)) {
        context.remove('buffId_s3_crit1', context.event.owner, 3);
      }
    }

    if (
      context.event.actor === context.main &&
      mainIs(context, 2) &&
      (cast(context) || context.event.kind === 'ammo')
    ) {
      const n = cast(context)
        ? context.value('count_s1_1')
        : (context.event.count ?? 1) * context.value('count_s1_2');

      context.add('buffId_s1_atk', context.main, 1, n);
      if (context.level(3)) {
        context.add('buffId_s3_crit1', context.main, 3, n);
      }
      if (context.count('buffId_s1_atk') >= context.value('maxCount_s1')) {
        context.add('buffId_s1_burn');
      }
    }

    if (hit(context, 1) && context.count('buffId_s1_burn', context.event.actor)) {
      context.add('buffId_s1_hurt', 'boss');
    }
  },

  // 반짝이는 옛 연못
  214026(context) {
    if (
      !context.level(2) ||
      !hit(context) ||
      context.event.actor !== context.main ||
      context.count('buff_2_atk', context.main, 2)
    ) {
      return;
    }

    if (context.counter('hits') >= context.value('count_2', 2)) {
      for (const actor of context.api.party) {
        context.add('buff_2_atk', actor, 2);
      }
      context.set('hits', 0);
    }
  },

  // 대낮의 화원
  214028(context) {
    if (
      !context.level(3) ||
      !hit(context) ||
      !player(context) ||
      context.count('buffId_3', 'boss', 3)
    ) {
      return;
    }

    if (
      context.counter('hits') >= context.value('count_3', 3) &&
      context.api.time > context.get('ready')
    ) {
      context.add('buffId_3', 'boss', 3);
      context.set('hits', 0);
      context.set('ready', context.api.time + context.value('cd_3', 3));
    }
  },

  // 진실☆꿈 공장
  214032(context) {
    if (
      !hit(context) ||
      !player(context) ||
      !is(context, 6) ||
      context.event.hit?.slot === 5 ||
      context.api.randomPercent() >= context.value('prob_l')
    ) {
      return;
    }

    context.add('buffId_1', 'boss');
    if (context.level(2)) {
      context.group('buffId_2', 6, 2);
    }
  },

  // 함께하는 항해
  214057(context) {
    if (hit(context, 3) && context.event.actor === context.main && mainIs(context, 6)) {
      context.add('buffId_1');
      if (context.level(2)) {
        context.add('buffId_2', context.main, 2);
      }
    }

    if (hit(context, 1)) {
      copy(context, 'buffId_1', 'debuffId_1');
    }
    if (hit(context, 3)) {
      copy(context, 'buffId_1', 'debuffId_2');
    }

    if (before(context) && is(context, 6)) {
      if (
        context.level(2) &&
        context.event.hit?.damageType === 3 &&
        context.api.hasBuffTag('boss', 'DarkAnZhuo')
      ) {
        context.once('onceId_2', 2);
      }

      if (context.level(3) && context.event.hit?.damageType === 1) {
        context.once('onceId_3', 3);
      }
    }
  },

  // 영광의 순간
  214060(context) {
    if (
      hit(context) &&
      [1, 2].includes(context.event.hit!.damageType) &&
      is(context, 4) &&
      context.api.actorInfo(context.event.actor).job === 2 &&
      mainIs(context, 4)
    ) {
      context.add('buffId_1');
    }

    if (!before(context) || !player(context)) return;
    const n = mainIs(context, 4) ? context.count('buffId_1') : 0;

    if (n >= 10) {
      context.once('onceId_1_wind');
    }
    if (n >= 20 && is(context, 4) && context.event.hit?.damageType === 1) {
      context.once('onceId_1_normal');
    }

    if (
      context.level(2) &&
      context.event.actor === context.main &&
      context.event.hit?.damageType === 2
    ) {
      context.once('onceId_2', 2, n);
    }

    if (context.level(3) && is(context, 4) && mainIs(context, 4) && max(context, 'buffId_1')) {
      context.once('onceId_3', 3);
    }
  },

  // 잠자리 동화
  214061(context) {
    if (
      context.event.kind === 'cast' &&
      [2, 4].includes(context.event.slot ?? 0) &&
      context.event.actor === context.main &&
      mainIs(context, 1)
    ) {
      context.add('buffId_1');
    }

    if (hit(context) && context.count('buffId_1', context.event.actor)) {
      context.add('debuffId_1_skillDmg', 'boss');
      context.add('debuffId_1_markDmg', 'boss');
    }

    if (
      context.level(2) &&
      context.event.kind === 'mark' &&
      context.event.element === 1 &&
      context.event.actor === context.main &&
      mainIs(context, 1)
    ) {
      context.add('buffId_2_memory', context.main, 2, context.count('buffId_1'));
    }

    if (context.level(3) && context.level(2)) {
      if (
        context.event.kind === 'buff' &&
        context.event.buff === context.value('buffId_2_memory', 2) &&
        mainIs(context, 1)
      ) {
        context.group('buffId_3_teamSkillDmg', 1, 3);
        if (max(context, 'buffId_2_memory', context.main, 2)) {
          context.add('buffId_3_markDmg', context.main, 3);
        }
      }

      if (context.event.kind === 'tick' && !max(context, 'buffId_2_memory', context.main, 2)) {
        context.remove('buffId_3_markDmg', context.main, 3);
      }
    }
  },

  // 행복은 어제에
  214062(context) {
    if (
      ((context.event.kind === 'mark' && context.event.element === 1) ||
        context.event.kind === 'hurt') &&
      context.event.actor === context.main &&
      mainIs(context, 1)
    ) {
      context.add('buffId_1_jueze');

      if (max(context, 'buffId_1_jueze')) {
        context.add('buffId_1_markDmg');
        if (context.level(2)) {
          context.add('buffId_2_atk', context.main, 2);
        }
      }
    }

    if (
      context.level(2) &&
      hit(context) &&
      context.event.actor === context.main &&
      mainIs(context, 1) &&
      max(context, 'buffId_1_jueze')
    ) {
      context.add('debuffId_2_tomorrow', 'boss', 2);
    }

    if (before(context)) {
      if (is(context, 1) && context.count('buffId_1_jueze') >= 3) {
        context.once('onceId_1_teamWaterDmg');
      }

      if (
        context.level(2) &&
        context.event.hit?.damageType === 2 &&
        context.count('debuffId_2_tomorrow', 'boss', 2)
      ) {
        context.once('onceId_2_waterSkillDmg', 2);
      }
    }

    if (
      context.level(3) &&
      context.level(2) &&
      context.event.kind === 'buff' &&
      context.event.buff === context.value('debuffId_2_tomorrow', 2) &&
      context.event.actor === context.main &&
      mainIs(context, 1)
    ) {
      for (const actor of context.api.party) {
        context.add('buffId_3_teamAtk', actor, 3);
      }
    }

    if (context.event.kind === 'tick' && !max(context, 'buffId_1_jueze')) {
      context.remove('buffId_1_markDmg');
      if (context.level(2)) {
        context.remove('buffId_2_atk', context.main, 2);
      }
    }
  },

  // Disc_214070: ACTOR_ADD_SHIELD on the controlled member,
  // OnPlayerActorDamaged and ACTOR_GET_BUFF (sender = the buff receiver).
  // 즐거움 속에서
  214070(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.party) {
        context.add('buffId_2_teamFire', actor, 2);
      }
    }

    if (
      context.event.kind === 'shield' &&
      context.level() &&
      context.event.actor === context.main
    ) {
      for (const actor of context.api.party) {
        if (fireBalance(context, actor)) {
          context.add('buffId_1_fengfeng', actor);
        }
      }
    }

    if (hit(context) && player(context)) {
      const actor = context.event.actor;
      const type = context.event.hit!.damageType;

      if (context.level() && type === 2 && context.count('buffId_1_fengfeng', actor)) {
        context.add('debuffId_1_fireSkill', 'boss');
        context.add('debuffId_1_fireNormal', 'boss');
      }

      if (context.level(2) && fireBalance(context, actor) && (type === 2 || type === 1)) {
        for (const member of context.api.party) {
          if (fireOr316(context, member)) {
            context.add(type === 2 ? 'buffId_2_skillCrit' : 'buffId_2_normalCrit', member, 2);
          }
        }
      }
    }

    if (
      context.level(3) &&
      context.event.kind === 'buff' &&
      context.event.owner &&
      context.api.party.includes(context.event.owner) &&
      context.event.buff === context.value('buffId_1_fengfeng') &&
      context.api.actorInfo(context.event.owner).job === 2
    ) {
      for (const member of context.api.party) {
        if (fireOr316(context, member)) {
          context.add('buffId_3_normalSkill', member, 3);
        }
      }
    }
  },

  // Disc_214071: same shield trigger; NORMAL damage by a holder of
  // mumu gives the controlled fire member the main-skill buff.
  // 어서 와
  214071(context) {
    if (context.event.kind === 'init' && context.level(2)) {
      for (const actor of context.api.party) {
        if (fireOr316(context, actor)) {
          context.add('buffId_2_teamAtk', actor, 2);
        }
      }
    }

    if (
      context.event.kind === 'shield' &&
      context.level() &&
      context.event.actor === context.main
    ) {
      for (const actor of context.api.party) {
        if (fireBalance(context, actor)) {
          context.add('buffId_1_mumu', actor);
        }
      }
    }

    if (
      hit(context, 1) &&
      player(context) &&
      context.level() &&
      context.count('buffId_1_mumu', context.event.actor) &&
      mainIs(context, 2)
    ) {
      context.add('buffId_1_mainSkill', context.main);
    }

    if (
      context.event.kind === 'buff' &&
      context.event.owner &&
      context.api.party.includes(context.event.owner) &&
      context.level() &&
      context.event.buff === context.value('buffId_1_mumu') &&
      context.api.actorInfo(context.event.owner).job === 2
    ) {
      if (context.level(2)) {
        context.add('buffId_2_mumuExtra', context.event.owner, 2);
      }

      if (context.level(3)) {
        for (const member of context.api.party) {
          if (fireOr316(context, member)) {
            context.add('buffId_3_fireSkill', member, 3);
          }
        }
      }
    }
  },

  // Disc_214072: the controlled wind member's skill/ultimate hits stack
  // shengDan on the target; 10 stacks hold the wind damage debuff and 20
  // stacks raise any wind member's skill crit damage.
  // 손안의 성망
  214072(context) {
    const shengDan = context.value('buffId_1_shengDan');

    if (context.level()) {
      if (
        hit(context) &&
        context.event.actor === context.main &&
        mainIs(context, 4) &&
        [2, 3].includes(context.event.hit!.damageType)
      ) {
        context.add('buffId_1_shengDan', 'boss');
      }

      if (
        before(context, 2) &&
        player(context) &&
        is(context, 4) &&
        context.count('buffId_1_shengDan', 'boss') >= context.value('shengDanThreshold_20')
      ) {
        context.once('onceId_1_critDmg');
      }

      if (
        context.event.kind === 'mark' &&
        context.event.element === 4 &&
        context.event.variant === 2 &&
        context.event.actor === context.main
      ) {
        context.add('buffId_1_critRate');
      }

      if (
        context.event.kind === 'buff' &&
        context.event.owner === 'boss' &&
        context.event.buff === shengDan &&
        context.count('buffId_1_shengDan', 'boss') >= context.value('shengDanThreshold_10') &&
        !context.count('buffId_1_windDmgUp', 'boss')
      ) {
        context.add('buffId_1_windDmgUp', 'boss');
      }

      if (
        context.event.kind === 'remove' &&
        context.event.owner === 'boss' &&
        context.event.buff === shengDan &&
        context.count('buffId_1_shengDan', 'boss') < context.value('shengDanThreshold_10') &&
        context.count('buffId_1_windDmgUp', 'boss')
      ) {
        context.remove('buffId_1_windDmgUp', 'boss');
      }
    }

    if (
      context.level(2) &&
      context.event.kind === 'end' &&
      context.event.slot === 2 &&
      context.event.actor === context.main &&
      mainIs(context, 4)
    ) {
      context.add('buffId_2_xiaoHe', context.main, 2);
    }

    if (
      context.level(2) &&
      context.level(3) &&
      context.event.kind === 'buff' &&
      context.event.owner === context.main &&
      context.event.buff === context.value('buffId_2_xiaoHe', 2)
    ) {
      for (const actor of context.api.party) {
        if (is(context, 4, actor)) {
          context.add('buffId_3_windAtk', actor, 3);
        }
      }

      context.add('buffId_3_xiaoHeExtra', context.main, 3);
    }
  },

  // Disc_214073: the controlled wind member's skill/ultimate hits stack
  // heHe; at max stacks the wind team (and wind vanguards with lane 3)
  // hold their buffs, and lane 2 scales its normal/skill hits per stack.
  // 커튼콜의 순간
  214073(context) {
    if (!context.level()) return;
    const heHe = context.value('buffId_1_heHe');
    const windVanguard = (actor: string) =>
      is(context, 4, actor) && context.api.actorInfo(actor).job === 1;

    if (
      hit(context) &&
      context.event.actor === context.main &&
      mainIs(context, 4) &&
      [2, 3].includes(context.event.hit!.damageType)
    ) {
      context.add('buffId_1_heHe');
    }

    if (
      context.event.kind === 'buff' &&
      context.event.owner === context.main &&
      context.event.buff === heHe &&
      max(context, 'buffId_1_heHe')
    ) {
      for (const actor of context.api.party) {
        if (is(context, 4, actor)) {
          context.add('buffId_1_teamWindSkill', actor);
        }
        if (context.level(3) && windVanguard(actor)) {
          context.add('buffId_3_vanguardUlt', actor, 3);
        }
      }
    }

    if (
      context.event.kind === 'remove' &&
      context.event.owner === context.main &&
      context.event.buff === heHe &&
      !max(context, 'buffId_1_heHe')
    ) {
      for (const actor of context.api.party) {
        if (is(context, 4, actor)) {
          context.remove('buffId_1_teamWindSkill', actor);
        }
        if (context.level(3) && windVanguard(actor)) {
          context.remove('buffId_3_vanguardUlt', actor, 3);
        }
      }
    }

    if (
      context.level(2) &&
      before(context) &&
      context.event.actor === context.main &&
      [1, 2].includes(context.event.hit!.damageType)
    ) {
      context.once('onceId_2_perStack', 2, context.count('buffId_1_heHe'));
    }
  },
};

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Whether an actor has the element
 */
function is(context: DiscContext, element: number, actor = context.event.actor) {
  return context.api.actorInfo(actor).element === element;
}

/**
 * Whether the main character has the element
 */
function mainIs(context: DiscContext, element: number) {
  return is(context, element, context.main);
}

/**
 * Whether the event comes from a party member, not a summon
 */
function player(context: DiscContext) {
  return !context.event.entity && context.api.party.includes(context.event.actor);
}

/**
 * Whether the event is a main skill cast
 */
function cast(context: DiscContext) {
  return context.event.kind === 'cast' && context.event.slot === 2;
}

/**
 * Whether the buff of the event has the tag
 */
function buffTag(context: DiscContext, tag: string) {
  return Boolean(context.event.buffTags?.includes(combatTagHash(tag)));
}

/**
 * Whether the event is a hit, optionally of one damage type
 */
function hit(context: DiscContext, type?: number, minions = false) {
  return (
    context.event.kind === 'hit' &&
    (minions || !context.event.entity) &&
    (type === undefined || context.event.hit?.damageType === type)
  );
}

/**
 * Whether the event is right before a hit, optionally of one damage type
 */
function before(context: DiscContext, type?: number, minions = false) {
  return (
    context.event.kind === 'before' &&
    (minions || !context.event.entity) &&
    (type === undefined || context.event.hit?.damageType === type)
  );
}

/**
 * Whether a buff is at its maximum stacks
 */
function max(context: DiscContext, field: string, owner = context.main, lane = 1) {
  return (
    Boolean(context.value(field, lane)) &&
    context.count(field, owner, lane) >=
      (context.api.buffLimit?.(context.value(field, lane)) ?? Infinity)
  );
}

/**
 * Copy the stacks of a buff to a boss buff
 */
function copy(context: DiscContext, from: string, to: string, owner = context.event.actor) {
  const n = context.count(from, owner);
  context.remove(to, 'boss');
  context.add(to, 'boss', 1, n);
}

/**
 * Repeat an effect while a matching character is on the field
 */
function residentTick(
  context: DiscContext,
  element: number,
  job: number,
  period: number,
  callback: (actor: string) => void,
) {
  if (context.event.kind !== 'tick') return;

  for (const actor of context.api.actorsByElement(element)) {
    if (context.api.actorInfo(actor).job !== job) continue;
    const key = `resident:${actor}`;
    const active =
      context.api.actorResident?.(actor) ??
      context.api.actorActive?.(actor) ??
      actor === context.main;

    if (!active) {
      context.set(key, 0);
      continue;
    }

    const next = context.get(key);

    if (!next) {
      context.set(key, context.api.time + period);
      continue;
    }

    if (context.api.time + 1e-8 >= next) {
      callback(actor);
      context.set(key, next + period);
    }
  }
}

/**
 * Fire members or members with CharacterDes Tag 316 (HasCharacterDescTag).
 */
function fireOr316(context: DiscContext, actor: string) {
  return is(context, 2, actor) || Boolean(context.api.actorInfo(actor).tags?.includes(316));
}

/**
 * Whether an actor is a fire character of the balance job
 */
function fireBalance(context: DiscContext, actor: string) {
  return is(context, 2, actor) && context.api.actorInfo(actor).job === 2;
}
