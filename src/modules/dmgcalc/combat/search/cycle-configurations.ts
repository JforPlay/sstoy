/**
 * Cycle Configurations
 * Lists the ways of playing that the cycle search compares
 */

import type { CyclePolicy } from './cycle-policy';
import { ACTION_FLAG } from '../common/ids';
import type { CombatAction } from '../engine/runtime';

// =============================================================================
// CONSTANTS
// =============================================================================

const BASELINE: CyclePolicy = {
  hotaruHold: 0,
  tiliaHold: 0,
  ultimateHold: 0,
  mainHold: 0,
  supportsFirst: false,
};

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * All policies to try for a party. The first one is the comparison baseline,
 * and the order is stable so that parallel workers can split the list.
 */
export function cycleConfigurations(
  actions: CombatAction[],
  main: string,
  deep: boolean,
): CyclePolicy[] {
  let configurations = holdConfigurations(deep);
  /** Try each policy as it is and once more per variation. */
  const addVariations = (variations: Partial<CyclePolicy>[]) => {
    configurations = [
      ...configurations,
      ...configurations.flatMap((config) =>
        variations.map((variation) => ({ ...config, ...variation })),
      ),
    ];
  };

  if (actions.some((action) => action.id.endsWith('-hold'))) {
    addVariations([{ longSkillHold: true }]);
  }

  if (
    ['tank', 'cannon'].every((form) =>
      actions.some((action) => action.id === `${main}:skill-${form}`),
    )
  ) {
    addVariations([{ transform: 'cannon' }]);
    configurations = configurations.map((config) => ({
      ...config,
      transform: config.transform ?? 'tank',
    }));
  }

  // Explore cancel timing against all existing support/ultimate policies, not
  // just the winning non-cancel policy: SP and buff alignment can change.
  if (actions.some((action) => action.actor === main && action.flag === ACTION_FLAG.dodge)) {
    addVariations([1, 2, 3, 4].map((normalCancelEvery) => ({ normalCancelEvery })));
  }
  // Compare committing outstanding releases against legal early cancels for
  // every party. Never add character-specific hit counts or damage multipliers.
  addVariations([{ completeAttackEvents: true }]);

  return configurations;
}

// =============================================================================
// HELPERS
// =============================================================================

/**
 * Every combination of the given hold times.
 */
function holdGrid(
  firstSupport: number[],
  secondSupport: number[],
  ultimate: number[],
  mainHold: (ultimateHold: number) => number,
  supportOrders: boolean[],
): CyclePolicy[] {
  return firstSupport.flatMap((hotaruHold) =>
    secondSupport.flatMap((tiliaHold) =>
      ultimate.flatMap((ultimateHold) =>
        supportOrders.map((supportsFirst) => ({
          hotaruHold,
          tiliaHold,
          ultimateHold,
          mainHold: mainHold(ultimateHold),
          supportsFirst,
        })),
      ),
    ),
  );
}

/**
 * Policies that differ only in hold times and support order
 */
function holdConfigurations(deep: boolean): CyclePolicy[] {
  const standard = holdGrid(
    [0, 2, 4, 6],
    [0, 1.5, 3],
    [0, 2, 4],
    (ultimate) => (ultimate ? 1 : 0),
    [true],
  );
  const configurations = [
    BASELINE,
    ...standard,
    // Compare both actor priorities; support order also matters for mark/buff
    // applications on the same tick.
    ...standard.map((config) => ({ ...config, supportsFirst: false })),
    ...holdGrid([1, 3, 8], [0, 2, 6], [0, 3], () => 2, [true]),
  ];

  if (deep) {
    configurations.push(
      ...holdGrid(
        [0, 1, 2, 4, 6, 8],
        [0, 1, 2, 3, 4, 6],
        [0, 2, 4, 6],
        (ultimate) => (ultimate ? 3 : 0),
        [false, true],
      ),
    );
  }

  return [...new Map(configurations.map((config) => [JSON.stringify(config), config])).values()];
}
