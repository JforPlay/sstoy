/**
 * Combat Model
 * Combines the modules of this folder into one battle
 */

import type { CombatBuildExample } from '../build/build';
import { createCombatRuntime } from '../engine/runtime';
import { createPartyActions } from './actions';
import { createBuffRules } from './buffs';
import { createBuiltInCharacters } from './built-in-characters';
import { createHitRules } from './hits';
import type { CombatModel } from './model';
import { createProcDispatcher } from './procs';
import { createRecordEvents } from './records';
import { createScenario } from './scenario';
import { createModelSetup } from './setup';
import { createSupportApi } from './support-api';
import type { CombatOptions, CombatTables } from './types';
import { createWeaponRules } from './weapons';
export type { CombatOptions, CombatTables } from './types';

/**
 * Battle of one party against one raid boss, ready for the policy search.
 *
 * setup       party, boss, records and table lookups that never change
 * buffs       buffs, shields and resulting attributes
 * procs       breakthrough procs
 * records     record events and condition facts
 * weapons     areas and projectiles on the field
 * support-api what character adapters may do (field: their aimed weapons)
 * characters  characters without an adapter
 * hits        damage of one hit and everything that reacts to it
 * actions     castable actions with their combos and costs
 * scenario    casting rules for the runtime (events: scheduled events)
 */
export function createCombatModel(
  example: CombatBuildExample,
  tables: CombatTables,
  options: CombatOptions,
) {
  // The rule modules call each other through this object, so each one may only
  // use members of the setup and of earlier modules while it is being created.
  const model = createModelSetup(example, tables, options) as CombatModel;

  Object.assign(model, createBuffRules(model));
  model.proc = createProcDispatcher(model);
  Object.assign(
    model,
    createRecordEvents(model),
    createWeaponRules(model),
    createSupportApi(model),
  );
  Object.assign(model, createHitRules(model));
  const { characters, rules, rapier } = createBuiltInCharacters(model);

  model.characters = characters;
  model.actions = createPartyActions(model);
  const scenario = createScenario(model);

  return {
    model: createCombatRuntime(scenario),
    build: model.build,
    boss: model.boss,
    scenario,
    base: model.base,
    attributes: model.attributes,
    buffApi: model.buffApi,
    rules: { ...rules, records: model.records },
    helpers: { parameter: model.parameter, getCombo: model.getCombo, rapier },
    contexts: model.contexts,
    calculation: model.calculation,
  };
}
