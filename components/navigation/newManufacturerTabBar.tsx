import React, { useEffect, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Ionicons } from '@expo/vector-icons';
import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Fonts } from '@/constants/theme';
import { newBusinessChatService } from '@/services/newBusinessChatService';
import { ManufacturerDesignTokens } from '@/components/manufacturer/newManufacturerThemeTokens';

interface ManufacturerTabConfig {
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  activeIcon: keyof typeof Ionicons.glyphMap;
}

const MANUFACTURER_TABS_ORDER = [
  'index',
  'newManufacturerSections',
  'newInventory',
  'newBusinessChat',
  'more',
] as const;

const TAB_CONFIG: Record<string, ManufacturerTabConfig> = {
  index: {
    label: 'Home',
    icon: 'home-outline',
    activeIcon: 'home',
  },
  newManufacturerSections: {
    label: 'Workflow',
    icon: 'git-network-outline',
    activeIcon: 'git-network',
  },
  newInventory: {
    label: 'Inventory',
    icon: 'cube-outline',
    activeIcon: 'cube',
  },
  newBusinessChat: {
    label: 'Chat',
    icon: 'chatbubbles-outline',
    activeIcon: 'chatbubbles',
  },
  more: {
    label: 'More',
    icon: 'grid-outline',
    activeIcon: 'grid',
  },
};

/**
 * Exclusive 5-section bottom navigation bar for the Manufacturer role:
 * Home · Workflow · Inventory · Chat · More.
 * White glass bar with an orange active indicator.
 */
export function NewManufacturerTabBar({
  state,
  descriptors,
  emitter,
  navigateToTab,
}: BottomTabBarProps) {
  const insets = useSafeAreaInsets();
  const [unreadChats, setUnreadChats] = useState(0);
  const activeIndex = state.index;

  // Real unread count from the backend (new_chat_unread_total); refreshed on tab changes and every 30s.
  useEffect(() => {
    let alive = true;
    const load = () => {
      newBusinessChatService.getUnreadTotal().then((n) => alive && setUnreadChats(n)).catch(() => {});
    };
    load();
    const t = setInterval(load, 30000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [activeIndex]);

  const visibleRoutes = MANUFACTURER_TABS_ORDER.map((name) => {
    const idx = state.routes.findIndex((r) => r.name === name);
    return idx >= 0 ? { route: state.routes[idx], index: idx } : null;
  }).filter(Boolean) as Array<{ route: any; index: number }>;

  return (
    <View
      style={[
        styles.floatingContainer,
        { bottom: Math.max(insets.bottom + 8, 12) },
      ]}
      pointerEvents="box-none"
      testID="manufacturer-bottom-tab-bar"
    >
      <View style={styles.barFrame} pointerEvents="box-none">
        <View style={styles.barShell}>
          {visibleRoutes.map(({ route, index }) => {
            const { options } = descriptors[route.key];
            const cfg = TAB_CONFIG[route.name];
            const label =
              cfg?.label ??
              (typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name);
            const isFocused = state.index === index;

            const onPress = () => {
              const event = emitter.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });
              if (!isFocused && !event.defaultPrevented) {
                navigateToTab(route.key);
              }
            };

            return (
              <Pressable
                key={route.key}
                onPress={onPress}
                testID={`mfg-tab-${route.name}`}
                style={({ pressed }) => [
                  styles.tabBtn,
                  isFocused && styles.tabBtnActive,
                  pressed && styles.tabPressed,
                ]}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                accessibilityLabel={label}
              >
                <View style={styles.iconWrap}>
                  <Ionicons
                    name={
                      isFocused
                        ? cfg?.activeIcon ?? 'ellipse'
                        : cfg?.icon ?? 'ellipse-outline'
                    }
                    size={19}
                    color={
                      isFocused ? '#075B25' : '#4F6A57'
                    }
                  />
                  {route.name === 'newBusinessChat' && unreadChats > 0 && (
                    <View style={styles.unreadBadge} testID="mfg-chat-unread-badge">
                      <Text style={styles.unreadBadgeText}>{unreadChats > 99 ? '99+' : unreadChats}</Text>
                    </View>
                  )}
                </View>
                <Text
                  style={[styles.label, isFocused && styles.labelActive]}
                  numberOfLines={1}
                >
                  {label}
                </Text>
                {isFocused && <View style={styles.activeGoldBar} />}
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  unreadBadge: {
    position: 'absolute',
    top: -6,
    right: -10,
    minWidth: 16,
    height: 16,
    borderRadius: 8,
    paddingHorizontal: 4,
    backgroundColor: '#087B2E',
    alignItems: 'center',
    justifyContent: 'center',
  },
  unreadBadgeText: { fontSize: 9, fontFamily: Fonts.sansBold, color: '#FFFFFF' },
  floatingContainer: {
    position: 'absolute',
    left: 12,
    right: 12,
    alignItems: 'center',
    zIndex: 100,
  },
  barFrame: {
    width: '100%',
    maxWidth: 436,
    position: 'relative',
  },
  barShell: {
    flexDirection: 'row',
    width: '100%',
    borderRadius: 30,
    borderWidth: 1,
    borderColor: '#D5EBCB',
    backgroundColor: 'rgba(255, 255, 255, 0.90)',
    paddingVertical: 6,
    paddingHorizontal: 6,
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 4,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      web: {
        backdropFilter: 'blur(18px)',
        WebkitBackdropFilter: 'blur(18px)',
        boxShadow: '0 10px 30px rgba(7, 91, 37, 0.10), inset 0 1px 0 rgba(255, 255, 255, 0.9)',
      } as any,
      default: {
        shadowColor: '#173B22',
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.12,
        shadowRadius: 16,
        elevation: 10,
      },
    }),
  },
  tabBtn: {
    flex: 1,
    minHeight: 46,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
    paddingHorizontal: 3,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  tabBtnActive: {
    backgroundColor: '#F1FBEA',
    borderWidth: 1,
    borderColor: '#BFE3B2',
    ...Platform.select({
      web: { boxShadow: '0 4px 12px rgba(8, 123, 46, 0.18)' } as any,
      default: { shadowColor: '#087B2E', shadowOffset: { width: 0, height: 2 }, shadowOpacity: 0.18, shadowRadius: 6, elevation: 3 },
    }),
  },
  tabPressed: {
    transform: [{ scale: 0.96 }],
  },
  iconWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  label: {
    fontFamily: Fonts.sansMedium,
    fontSize: 10,
    color: '#4F6A57',
    marginTop: 2,
  },
  labelActive: {
    color: '#075B25',
    fontFamily: Fonts.sansBold,
  },
  activeGoldBar: {
    marginTop: 2,
    width: 18,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: '#087B2E',
  },
});
