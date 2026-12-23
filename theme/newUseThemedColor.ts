import { useIsDark } from '@/store/newThemeStore';
import { mapColorForDark, ColorRole } from '@/services/newThemeColorMapping';

/** For colours that never pass through a themed component (navigator options, native chrome). */
export function useThemedColor(color: string, role: ColorRole = 'bg'): string {
  const dark = useIsDark();
  return dark ? mapColorForDark(color, role) : color;
}
