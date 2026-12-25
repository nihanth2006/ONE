import React, { useMemo } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from '@/theme/newThemedReactNative';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { Fonts } from '@/constants/theme';
import NewBrandLogo from '@/components/brand/newBrandLogo';
import { NewNoTheme } from '@/theme/newNoTheme';
import { getBrandContentsSource, getBrandLabelSource } from '@/constants/newBrandAssets';
import { resolveJarKey } from '@/services/newBrandProductImageRules';
import { getJarBubbles, getJarChunkLayout } from '@/services/newJarChunkLayout';
import { getJarVisualProfile } from '@/services/exploreCarouselEngine';
import { CustomerProduct } from '@/types';

export const JAR_BASE_WIDTH = 136;
export const JAR_BASE_HEIGHT = 208;

const BODY_W = 118;
const BODY_H = 146;
const LABEL_W = 104;
const LABEL_H = Math.round((LABEL_W * 413) / 480); // the real label crop is 480 x 413

interface HangingPickleJarProps {
  product: CustomerProduct;
  displayName: string;
  positionNumber: number;
  totalCount: number;
  isCenter: boolean;
  isHighlighted: boolean;
  onPress: () => void;
  showHook?: boolean;
  testID?: string;
}

/**
 * Physically shaded hanging glass jar, one per product (all 56 use the same consistent jar system):
 * - golden hook + ring clasping the rope, brushed metal screw cap with bevel, glass neck
 * - thick-walled glass body: back interior, product-coloured pickle + oil contents with a deterministic
 *   per-product arrangement of pieces, air gap, meniscus, bubbles
 * - the front label: for the six original products it is the real printed label cropped from the uploaded
 *   photograph (and the real pickle contents above it); for every other product it is a MA INTI PACHALLU label
 *   built from the exact brand logo asset plus that product's real name, size and spice level
 * - cylindrical edge shading, curved specular streaks, thick glass base, contact shadow for depth
 * Layered perspective 3D (the carousel applies perspective + rotateY + pendulum swing); not a WebGL mesh.
 */
export const HangingPickleJar = React.memo(function HangingPickleJar({
  product,
  displayName,
  positionNumber,
  totalCount,
  isCenter,
  isHighlighted,
  onPress,
  showHook = true,
  testID,
}: HangingPickleJarProps) {
  const visual = getJarVisualProfile(product.name, product.category);
  const jarKey = resolveJarKey(product);
  const seed = product.id || product.name;
  const chunks = useMemo(() => getJarChunkLayout(seed, 18), [seed]);
  const bubbles = useMemo(() => getJarBubbles(seed), [seed]);
  const tones = [visual.fillDeep, visual.fillMid, visual.fillAccent];

  const fontSize = displayName.length > 22 ? 8.2 : displayName.length > 16 ? 9.2 : 10.6;
  const isOutOfStock = product.isAvailable === false || product.manualOutOfStock === true;

  return (
    <Pressable
      onPress={onPress}
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={`${displayName}, ${positionNumber} of ${totalCount}`}
      style={({ pressed }) => [styles.root, pressed && styles.rootPressed]}
    >
      <NewNoTheme>
        {/* Soft golden aura behind the centre / selected jar */}
        {(isCenter || isHighlighted) && (
          <View
            pointerEvents="none"
            style={[
              styles.auraWrap,
              isHighlighted && styles.auraWrapStrong,
              Platform.OS === 'web' && ({ filter: isHighlighted ? 'blur(20px)' : 'blur(14px)' } as any),
            ]}
          >
            <LinearGradient
              colors={
                isHighlighted
                  ? ['rgba(255, 224, 122, 0.7)', 'rgba(244, 174, 52, 0.38)', 'rgba(218, 62, 28, 0.12)', 'rgba(0, 0, 0, 0)']
                  : ['rgba(255, 214, 108, 0.4)', 'rgba(242, 166, 52, 0.18)', 'rgba(0, 0, 0, 0)']
              }
              style={styles.auraCircle}
            />
          </View>
        )}

        {/* Cast shadow on the wall behind the jar (gives depth between jars) */}
        <View
          pointerEvents="none"
          style={[
            styles.castShadow,
            isHighlighted && styles.castShadowStrong,
            Platform.OS === 'web' && ({ filter: 'blur(9px)' } as any),
          ]}
        />

        {/* 1. Golden metal hook & ring (clasps the rope) */}
        {showHook && (
          <View style={styles.hookAssembly} pointerEvents="none">
            <View style={styles.hookTopArc}>
              <View style={styles.hookTopArcInner} />
            </View>
            <LinearGradient colors={['#7B4F12', '#F8DB84', '#C68D26']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.hookStem} />
            <View style={styles.hangingRingOuter}>
              <View style={styles.hangingRingInner} />
            </View>
            <LinearGradient colors={['#9E6B18', '#FFE496', '#A8711A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={styles.lidEyelet} />
          </View>
        )}

        {/* 2. Brushed gold screw cap */}
        <View style={styles.lidWrap} pointerEvents="none">
          <LinearGradient
            colors={['#6B410B', '#C99028', '#FFF0B0', '#F4C450', '#B37A1A', '#5A340A']}
            locations={[0, 0.16, 0.34, 0.56, 0.82, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={styles.lidBody}
          >
            <View style={styles.lidTopSpecular} />
            {/* knurled ridges */}
            <View style={styles.lidRidges}>
              {Array.from({ length: 16 }).map((_, i) => (
                <View key={i} style={styles.lidRidge} />
              ))}
            </View>
            <View style={styles.lidGroove} />
            <LinearGradient colors={['rgba(0,0,0,0)', 'rgba(34, 14, 2, 0.6)']} style={styles.lidBottomShade} />
          </LinearGradient>
          <View style={styles.lidNeckShadow} />
        </View>

        {/* 3. Glass neck with thread ring */}
        <View style={styles.glassNeck} pointerEvents="none">
          <LinearGradient
            colors={['rgba(255,244,218,0.34)', visual.fillDeep, 'rgba(255,232,188,0.3)']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <View style={styles.neckHighlight} />
          <View style={styles.neckThread} />
        </View>

        {/* 4. Thick-walled glass body */}
        <View
          style={[
            styles.jarBody,
            {
              backgroundColor: visual.fillDeep,
              borderColor: isHighlighted
                ? 'rgba(255, 232, 160, 0.95)'
                : isCenter
                ? 'rgba(255, 236, 190, 0.7)'
                : 'rgba(255, 236, 200, 0.5)',
            },
            Platform.OS === 'web' &&
              ({
                boxShadow: isHighlighted
                  ? '0 18px 30px rgba(8, 2, 2, 0.6), 0 0 26px rgba(248, 198, 76, 0.5)'
                  : isCenter
                  ? '0 14px 24px rgba(8, 2, 2, 0.52), 0 0 14px rgba(248, 198, 76, 0.22)'
                  : '0 9px 16px rgba(8, 2, 2, 0.42)',
              } as any),
          ]}
        >
          {/* back wall of the glass + oil / pickle colour body */}
          <LinearGradient
            pointerEvents="none"
            colors={[visual.fillMid, visual.fillDeep, visual.fillDeep, visual.fillMid]}
            locations={[0, 0.3, 0.72, 1]}
            style={StyleSheet.absoluteFill}
          />

          {/* air gap under the cap */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 248, 226, 0.5)', 'rgba(255, 244, 214, 0.18)', 'rgba(255, 244, 214, 0)']}
            style={styles.airGap}
          />

          {/* real pickle contents above the label (original six) */}
          {jarKey ? (
            <Image
              source={getBrandContentsSource(jarKey) as any}
              style={styles.realContents}
              contentFit="cover"
              testID={`jar-real-contents-${jarKey}`}
            />
          ) : null}

          {/* pickle pieces seen through the glass (unique arrangement per product) */}
          {chunks.map((c, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: Math.max(-4, c.x * BODY_W - c.w / 2),
                top: c.y * BODY_H - c.h / 2,
                width: c.w,
                height: c.h,
                borderRadius: c.h / 2.1,
                backgroundColor: tones[c.tone],
                opacity: 0.9,
                transform: [{ rotate: `${c.rotateDeg}deg` }],
                borderTopWidth: c.glossy ? 1 : 0,
                borderTopColor: 'rgba(255, 236, 190, 0.5)',
              }}
            />
          ))}

          {/* oil meniscus + glow */}
          <LinearGradient
            pointerEvents="none"
            colors={[visual.fillMid, visual.oilGlow, 'rgba(0,0,0,0)']}
            locations={[0, 0.5, 1]}
            style={styles.meniscus}
          />
          <View pointerEvents="none" style={styles.meniscusLine} />

          {bubbles.map((b, i) => (
            <View
              key={i}
              pointerEvents="none"
              style={{
                position: 'absolute',
                left: b.x * BODY_W,
                top: b.y * BODY_H,
                width: b.size,
                height: b.size,
                borderRadius: b.size,
                backgroundColor: 'rgba(255, 244, 214, 0.55)',
              }}
            />
          ))}

          {/* 5. The front label */}
          <View style={styles.labelOuter} testID={`jar-label-${jarKey ?? 'brand'}`}>
            {jarKey ? (
              <Image
                source={getBrandLabelSource(jarKey) as any}
                style={styles.labelImage}
                contentFit="fill"
                accessibilityLabel={`${displayName} label`}
              />
            ) : (
              <LinearGradient colors={['#FDF7E6', '#F7E9C4', '#EAD09A']} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={styles.labelFace}>
                <View style={styles.labelLogoWrap}>
                  <NewBrandLogo height={27} />
                </View>
                <Text style={styles.labelTagline} numberOfLines={1}>
                  Home Style Pickles
                </Text>
                <View style={[styles.labelNamePill, { backgroundColor: visual.labelAccent }]}>
                  <Text style={[styles.labelNameText, { fontSize }]} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.7}>
                    {displayName}
                  </Text>
                </View>
                <View style={styles.labelFooterRow}>
                  <View style={[styles.flavorDot, { backgroundColor: visual.fillMid }]} />
                  <Text style={styles.labelSubTag} numberOfLines={1}>
                    {[product.weightLabel, product.spiceLevel].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={[styles.flavorDot, { backgroundColor: visual.fillAccent }]} />
                </View>
              </LinearGradient>
            )}
            {/* label wraps the cylinder: darker toward the edges */}
            <LinearGradient
              pointerEvents="none"
              colors={['rgba(30, 10, 4, 0.34)', 'rgba(30, 10, 4, 0)', 'rgba(255, 255, 255, 0.08)', 'rgba(30, 10, 4, 0)', 'rgba(30, 10, 4, 0.38)']}
              locations={[0, 0.2, 0.4, 0.8, 1]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={StyleSheet.absoluteFill}
            />
          </View>

          {/* cylindrical glass depth */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(20, 4, 2, 0.58)', 'rgba(20, 4, 2, 0.1)', 'rgba(20, 4, 2, 0)', 'rgba(20, 4, 2, 0.12)', 'rgba(20, 4, 2, 0.6)']}
            locations={[0, 0.16, 0.5, 0.84, 1]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />

          {/* shoulder highlight */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 252, 240, 0.5)', 'rgba(255, 252, 240, 0)']}
            style={styles.shoulderGlint}
          />
          {/* tall curved specular streak (left) */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 253, 244, 0.7)', 'rgba(255, 250, 232, 0.22)', 'rgba(255, 250, 232, 0)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0.2 }}
            style={styles.specLeft}
          />
          <View pointerEvents="none" style={styles.specLeftThin} />
          {/* soft rim reflection (right) + warm bounce light */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 238, 196, 0)', 'rgba(255, 238, 196, 0.42)']}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={styles.specRight}
          />
          {/* thick glass base */}
          <LinearGradient
            pointerEvents="none"
            colors={['rgba(255, 232, 170, 0)', 'rgba(255, 226, 160, 0.4)', 'rgba(20, 4, 2, 0.62)']}
            locations={[0, 0.5, 1]}
            style={styles.glassBase}
          />
          <View pointerEvents="none" style={styles.baseEdgeLine} />

          {isOutOfStock && (
            <>
              <View pointerEvents="none" style={styles.outOfStockVeil} />
              <View pointerEvents="none" style={styles.outOfStockRibbon}>
                <Text style={styles.outOfStockRibbonText}>OUT OF STOCK</Text>
              </View>
            </>
          )}
        </View>
      </NewNoTheme>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  root: {
    width: JAR_BASE_WIDTH,
    height: JAR_BASE_HEIGHT,
    alignItems: 'center',
    justifyContent: 'flex-start',
    position: 'relative',
  },
  rootPressed: {
    opacity: 0.96,
  },
  auraWrap: {
    position: 'absolute',
    top: 34,
    width: 162,
    height: 176,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 0,
  },
  auraWrapStrong: {
    top: 26,
    width: 186,
    height: 198,
  },
  auraCircle: {
    width: '100%',
    height: '100%',
    borderRadius: 96,
  },
  hookAssembly: {
    alignItems: 'center',
    zIndex: 4,
    marginBottom: -2,
  },
  hookTopArc: {
    width: 16,
    height: 13,
    borderTopLeftRadius: 9,
    borderTopRightRadius: 9,
    borderWidth: 3,
    borderBottomWidth: 0,
    borderColor: '#F6D172',
    alignItems: 'center',
    justifyContent: 'flex-end',
    shadowColor: '#120302',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.72,
    shadowRadius: 3,
  },
  hookTopArcInner: {
    width: 8,
    height: 5,
    borderTopLeftRadius: 5,
    borderTopRightRadius: 5,
    borderTopWidth: 1,
    borderColor: 'rgba(255, 248, 220, 0.76)',
  },
  hookStem: {
    width: 3.5,
    height: 8,
    borderRadius: 2,
    marginTop: -1,
  },
  hangingRingOuter: {
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2.4,
    borderColor: '#F7D47A',
    backgroundColor: 'transparent',
    marginTop: -2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  hangingRingInner: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    borderWidth: 0.8,
    borderColor: 'rgba(122, 76, 14, 0.7)',
  },
  lidEyelet: {
    width: 16,
    height: 5,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    marginTop: -2,
    borderWidth: 0.6,
    borderColor: 'rgba(255, 244, 200, 0.55)',
  },
  lidWrap: {
    alignItems: 'center',
    zIndex: 3,
  },
  lidBody: {
    width: 84,
    height: 20,
    borderRadius: 6,
    borderTopLeftRadius: 8,
    borderTopRightRadius: 8,
    borderWidth: 1,
    borderColor: 'rgba(255, 236, 174, 0.64)',
    overflow: 'hidden',
    position: 'relative',
  },
  lidTopSpecular: {
    position: 'absolute',
    top: 2,
    left: 6,
    right: 6,
    height: 2.5,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 250, 225, 0.68)',
  },
  lidGroove: {
    position: 'absolute',
    top: 8,
    left: 2,
    right: 2,
    height: 1.5,
    backgroundColor: 'rgba(92, 54, 8, 0.38)',
  },
  lidBottomShade: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 7,
  },
  lidNeckShadow: {
    width: 72,
    height: 3,
    backgroundColor: 'rgba(24, 5, 3, 0.55)',
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  glassNeck: {
    width: 74,
    height: 9,
    borderTopLeftRadius: 4,
    borderTopRightRadius: 4,
    overflow: 'hidden',
    position: 'relative',
    zIndex: 2,
    marginTop: -2,
  },
  neckHighlight: {
    position: 'absolute',
    left: 10,
    top: 1,
    bottom: 1,
    width: 11,
    backgroundColor: 'rgba(255, 248, 228, 0.36)',
    borderRadius: 4,
  },
  jarBody: {
    width: BODY_W,
    height: BODY_H,
    marginTop: -2,
    borderTopLeftRadius: 32,
    borderTopRightRadius: 32,
    borderBottomLeftRadius: 22,
    borderBottomRightRadius: 22,
    borderWidth: 2,
    overflow: 'hidden',
    position: 'relative',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  castShadow: {
    position: 'absolute',
    top: 52,
    left: 26,
    width: 104,
    height: 150,
    borderRadius: 30,
    backgroundColor: 'rgba(8, 4, 2, 0.2)',
    zIndex: 0,
  },
  castShadowStrong: {
    left: 30,
    top: 60,
    backgroundColor: 'rgba(8, 4, 2, 0.3)',
  },
  neckThread: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 2,
    height: 1.5,
    backgroundColor: 'rgba(255, 244, 214, 0.5)',
  },
  lidRidges: {
    position: 'absolute',
    top: 4,
    bottom: 5,
    left: 3,
    right: 3,
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  lidRidge: {
    width: 1,
    height: '100%',
    backgroundColor: 'rgba(70, 40, 6, 0.3)',
  },
  airGap: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 14,
  },
  realContents: {
    position: 'absolute',
    top: 10,
    left: 0,
    width: BODY_W,
    height: 30,
    opacity: 0.98,
  },
  meniscus: {
    position: 'absolute',
    top: 8,
    left: 0,
    right: 0,
    height: 22,
    opacity: 0.8,
  },
  meniscusLine: {
    position: 'absolute',
    top: 9,
    left: 5,
    right: 5,
    height: 1.2,
    borderRadius: 1,
    backgroundColor: 'rgba(255, 238, 190, 0.55)',
  },
  labelOuter: {
    position: 'absolute',
    top: 36,
    left: (BODY_W - LABEL_W) / 2 - 2,
    width: LABEL_W,
    height: LABEL_H,
    borderRadius: 9,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E3B755',
    backgroundColor: '#F7E9C4',
    shadowColor: '#120302',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.5,
    shadowRadius: 4,
    elevation: 5,
  },
  labelImage: {
    width: '100%',
    height: '100%',
  },
  labelFace: {
    flex: 1,
    alignItems: 'center',
    paddingTop: 3,
    paddingHorizontal: 4,
  },
  labelLogoWrap: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelTagline: {
    fontFamily: Fonts.serifItalic,
    fontSize: 7.5,
    color: '#5B3A16',
    marginTop: 1,
  },
  labelNamePill: {
    width: LABEL_W - 16,
    minHeight: 21,
    borderRadius: 11,
    marginTop: 3,
    paddingHorizontal: 5,
    paddingVertical: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  labelNameText: {
    fontFamily: Fonts.serif,
    color: '#FFFFFF',
    textAlign: 'center',
  },
  labelFooterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    marginTop: 4,
  },
  flavorDot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  labelSubTag: {
    fontFamily: Fonts.sansBold,
    fontSize: 6,
    color: '#6B3A14',
    letterSpacing: 0.1,
    textTransform: 'uppercase',
    maxWidth: 86,
  },
  shoulderGlint: {
    position: 'absolute',
    top: 0,
    left: 12,
    right: 12,
    height: 14,
    borderBottomLeftRadius: 40,
    borderBottomRightRadius: 40,
  },
  specLeft: {
    position: 'absolute',
    top: 12,
    left: 7,
    width: 11,
    height: 112,
    borderRadius: 8,
  },
  specLeftThin: {
    position: 'absolute',
    top: 20,
    left: 21,
    width: 2.5,
    height: 70,
    borderRadius: 2,
    backgroundColor: 'rgba(255, 252, 240, 0.34)',
  },
  specRight: {
    position: 'absolute',
    top: 16,
    right: 3,
    width: 9,
    height: 104,
    borderRadius: 6,
  },
  glassBase: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    height: 22,
  },
  baseEdgeLine: {
    position: 'absolute',
    left: 8,
    right: 8,
    bottom: 5,
    height: 1,
    backgroundColor: 'rgba(255, 240, 200, 0.5)',
  },
  outOfStockVeil: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(20, 10, 8, 0.28)',
  },
  outOfStockRibbon: {
    position: 'absolute',
    bottom: 8,
    left: 8,
    right: 8,
    backgroundColor: 'rgba(153, 27, 27, 0.94)',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 6,
    paddingVertical: 3,
    alignItems: 'center',
    justifyContent: 'center',
  },
  outOfStockRibbonText: {
    fontFamily: Fonts.sansBold,
    fontSize: 7.5,
    letterSpacing: 0.7,
    color: '#FFFFFF',
  },
});
