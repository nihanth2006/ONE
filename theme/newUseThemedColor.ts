import { useThemeMapping } from '@/theme/newNoTheme';
import { mapColor, type ColorRole } from '@/services/newThemeColorMapping';

/**
 * For colours that never pass through a themed component (navigator options, native chrome): translates a legacy
 * brand colour to the active theme token, in light AND dark mode.
 */
export function useThemedColor(color: string, role: ColorRole = 'bg'): string {
  const mode = useThemeMapping();
  return mode ? mapColor(color, role, mode) : color;
}
