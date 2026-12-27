/**
 * Combat Model: Adapters
 * Connects the character rules of the current party
 */

import {
  combatMainFactories,
  combatSupportFactories,
  legacyCombatSupports,
} from '../characters/registry';
import type { prepareCombatBuild } from '../build/build';
import { CHARACTER } from '../common/ids';
import { createMain103 } from '../characters/103-kohaku/main';
import type { SupportCombatAdapter } from '../characters/adapter';
import type { CombatTables } from './types';

// =============================================================================
// TYPES
// =============================================================================

export type AdapterState = Record<string, unknown>;

export type CharacterAdapter = SupportCombatAdapter<AdapterState>;

type CombatBuild = ReturnType<typeof prepareCombatBuild>;

// =============================================================================
// CONSTANTS
// =============================================================================

const LEGACY_POTENTIALS: Record<number, number[]> = {
  [CHARACTER.seina]: potentialIds(CHARACTER.seina, 'main'),
  [CHARACTER.hotaru]: potentialIds(CHARACTER.hotaru, 'support'),
  [CHARACTER.tilia]: potentialIds(CHARACTER.tilia, 'support'),
  [CHARACTER.kasimira]: potentialIds(CHARACTER.kasimira, 'support'),
  [CHARACTER.gray]: potentialIds(CHARACTER.gray, 'support'),
};

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Instantiate the registered adapter of every party member.
 */
export function createPartyAdapters(
  build: CombatBuild,
  tables: CombatTables,
  parameter: (actor: string, id: number) => number,
): Record<string, CharacterAdapter> {
  const adapters: Record<string, CharacterAdapter> = {};
  const [mainActor, ...supports] = build.actors;
  const factoryContext = (actor: CombatBuild['actors'][number]) => ({
    parameter: (id: number) => parameter(String(actor.id), id),
    breakthrough: actor.context.limitBreak,
    glimmerId: tables.timings.rules.BuffId_Glimmer!,
    partyElements: build.actors.map((member) => tables.characters[member.id]!.EET!),
  });

  const main = mainActor!;
  const ammo = tables.characters[main.id]!.Ammo;

  if (main.id === CHARACTER.kohaku) {
    if (ammo === undefined) throw new Error(`Missing native ammunition capacity ${main.id}`);
    adapters[String(main.id)] = createMain103(main.context.potentials, ammo);
  }

  const mainFactory = combatMainFactories[main.id];

  if (mainFactory) {
    adapters[String(main.id)] = mainFactory(main.context.potentials, {
      ...factoryContext(main),
      ammo,
      skillCooldown: (id) => (tables.skills[id]!.SkillCD ?? 0) / 10000,
    });
  }

  for (const actor of supports) {
    const factory = combatSupportFactories[actor.id];
    if (factory) {
      adapters[String(actor.id)] = factory(actor.context.potentials, factoryContext(actor));
    }
  }

  return adapters;
}

/**
 * Reject parties the engine cannot calculate instead of silently ignoring effects.
 */
export function assertSupportedParty(
  build: CombatBuild,
  adapters: Record<string, CharacterAdapter>,
  distance: number,
  live: boolean,
): void {
  const [main, ...supports] = build.actors;
  const connected =
    (main!.id === CHARACTER.seina || adapters[String(main!.id)]) &&
    supports.every(
      (actor) => legacyCombatSupports.includes(actor.id) || adapters[String(actor.id)],
    );

  if (!connected) throw new Error('아직 계산을 지원하지 않는 여행가가 있습니다.');
  if (!live) return;

  for (const actor of build.actors) {
    const allowed = adapters[String(actor.id)]?.potentials ?? LEGACY_POTENTIALS[actor.id]!;
    const unknown = Object.keys(actor.context.potentials)
      .map(Number)
      .filter((id) => !allowed.includes(id));
    if (unknown.length) throw new Error(`여행가 ${actor.id}: 미지원 잠재력 ${unknown.join(', ')}`);
  }

  if (main!.id === CHARACTER.seina && main!.context.potentials[516203] && distance >= 2.8) {
    throw new Error('세이나(기원)의 이 잠재력은 거리 2.8 미만에서 계산할 수 있습니다.');
  }
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Potential IDs of a character: suffixes 1-13/41-43 as main, 21-33/41-43 as support.
 */
function potentialIds(character: number, role: 'main' | 'support') {
  const first = role === 'main' ? 1 : 21;
  return [...Array.from({ length: 13 }, (_, index) => first + index), 41, 42, 43].map(
    (suffix) => 500000 + character * 100 + suffix,
  );
}
