/**
 * Combat Model: Weapon Parts
 * Reads and changes the components of a weapon
 */

import type { ExtractedCombatWeapon, ExtractedWeaponComponent } from '../weapons/weapons';

// =============================================================================
// TYPES
// =============================================================================

type Data = Record<string, any>;

// =============================================================================
// PUBLIC API
// =============================================================================

/**
 * Data of a weapon's first component of the given type.
 */
export function weaponPart(
  weapon: ExtractedCombatWeapon | undefined,
  type: string,
): Data | undefined {
  return weapon?.components.find((component) => component.type === type)?.data;
}

/**
 * Whether a weapon has one of the components
 */
export function hasPart(weapon: ExtractedCombatWeapon, ...types: string[]): boolean {
  return weapon.components.some((component) => types.includes(component.type));
}

/**
 * Copy of the weapon with some fields of one component type replaced.
 */
export function patchPart(
  weapon: ExtractedCombatWeapon,
  type: string,
  data: Data,
): ExtractedCombatWeapon {
  return {
    ...weapon,
    components: weapon.components.map((component) =>
      component.type === type ? { ...component, data: { ...component.data, ...data } } : component,
    ),
  };
}

/**
 * Copy a weapon without a component
 */
export function withoutPart(weapon: ExtractedCombatWeapon, type: string): ExtractedCombatWeapon {
  return {
    ...weapon,
    components: weapon.components.filter((component) => component.type !== type),
  };
}

/**
 * Copy a weapon with an extra component
 */
export function addPart(
  weapon: ExtractedCombatWeapon,
  type: ExtractedWeaponComponent['type'],
  data: Data,
): ExtractedCombatWeapon {
  return { ...weapon, components: [...weapon.components, { type, data }] };
}

/**
 * Copy a weapon with a different size
 */
export function scaleWeapon(weapon: ExtractedCombatWeapon, factor: number): ExtractedCombatWeapon {
  const scale = weaponPart(weapon, 'Transform')?.m_LocalScale?.x ?? 1;
  return addPart(withoutPart(weapon, 'Transform'), 'Transform', {
    m_LocalScale: { x: scale * factor },
  });
}
