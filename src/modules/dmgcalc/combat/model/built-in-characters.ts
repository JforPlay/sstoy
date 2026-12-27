/**
 * Combat Model: Built-in Characters
 * Forwards combat events to the characters that are in the party
 */

import { CHARACTER } from '../common/ids';
import type { Api, BuiltInCharacter, CombatModel, State } from './model';
import { createGray } from '../characters/149-gray/model';
import { createHotaru } from '../characters/115-hotaru/model';
import { createKasimira } from '../characters/108-kasimira/model';
import { createSeina } from '../characters/162-seina-origin/model';
import { createTilia } from '../characters/107-tilia/model';

// =============================================================================
// TYPES
// =============================================================================

/**
 * Characters written before the adapter interface. A property is undefined
 * when the character is absent or uses a registered adapter in this party.
 */
export interface BuiltInCharacters {
  seina?: ReturnType<typeof createSeina>['character'];
  hotaru?: ReturnType<typeof createHotaru>['character'];
  tilia?: ReturnType<typeof createTilia>['character'];
  kasimira?: ReturnType<typeof createKasimira>['character'];
  gray?: ReturnType<typeof createGray>['character'];
  /** Those present, in the order their hooks run. */
  members: BuiltInCharacter[];
  byActor: Record<string, BuiltInCharacter | undefined>;
  lightMarkTriggered(state: State, api: Api): void;
}

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Create the built-in characters and their event hooks
 */
export function createBuiltInCharacters(model: CombatModel) {
  const { main, party } = model;
  const seina = createSeina(model);
  const hotaru = createHotaru(model);
  const tilia = createTilia(model);
  const kasimira = createKasimira(model);
  const gray = createGray(model);

  const supports = party.slice(1);
  const present = <T extends BuiltInCharacter>(character: T): T | undefined =>
    supports.includes(character.actor) ? character : undefined;
  const characters = {
    seina: main === String(CHARACTER.seina) ? seina.character : undefined,
    hotaru: present(hotaru.character),
    tilia: present(tilia.character),
    kasimira: present(kasimira.character),
    gray: present(gray.character),
  };
  const members = Object.values(characters).filter(
    (character) => character !== undefined,
  ) as BuiltInCharacter[];

  const builtIn: BuiltInCharacters = {
    ...characters,
    members,
    byActor: Object.fromEntries(members.map((character) => [character.actor, character])),

    lightMarkTriggered(state, api) {
      characters.tilia?.lightMarkTriggered(state, api);
      characters.hotaru?.lightMarkTriggered(state, api);
    },
  };

  return {
    characters: builtIn,
    rules: {
      seina: seina.rules,
      hotaru: hotaru.rules,
      tilia: tilia.rules,
      kasimira: kasimira.rules,
      kasimiraShared: kasimira.shared,
      gray: gray.rules,
    },
    rapier: characters.seina ? seina.mainSkillStart() : undefined,
  };
}
