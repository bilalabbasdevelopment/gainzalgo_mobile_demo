import { Linking, Pressable, StyleSheet, View } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import { AppText } from './ui';

const GREEN = '#00B822';
const V2_URL = 'https://gainzalgo.com/products/gainzalgo-v2';

/**
 * The site's logo, drawn the way gainzalgo.com draws it: three bars from icon.svg, then the
 * "GainzAlgo" wordmark in Inter 700 with -0.0406em letter spacing. Bars are 0.7694em tall with a 0.1325em gap.
 */
export function GainzAlgoLogo({ size = 22 }: { size?: number }) {
  const barHeight = 0.7694 * size;
  const barWidth = 0.7362 * size;
  return (
    <View style={styles.row} accessible={false}>
      <Svg
        width={barWidth}
        height={barHeight}
        viewBox="5.59 5.12 20.82 21.76"
        style={{ marginRight: 0.1325 * size, transform: [{ translateY: 0.0321 * size }] }}
      >
        <Rect x={5.59} y={11.65} width={5.28} height={15.23} rx={0.74} fill={GREEN} />
        <Rect x={13.36} y={17.87} width={5.28} height={9.01} rx={0.74} fill={GREEN} />
        <Rect x={21.13} y={5.12} width={5.28} height={21.76} rx={0.74} fill={GREEN} />
      </Svg>
      <AppText
        weight="bold"
        maxFontSizeMultiplier={1}
        style={{ fontSize: size, lineHeight: size * 1.1, letterSpacing: -0.0406 * size, color: '#ffffff' }}
      >
        GainzAlgo
      </AppText>
    </View>
  );
}

/** Bottom-left of the chart, as on the site, linking to the GainzAlgo V2 page. */
export function ChartAttribution() {
  return (
    <Pressable
      onPress={() => void Linking.openURL(V2_URL)}
      accessibilityRole="link"
      accessibilityLabel="GainzAlgo V2 Alpha"
      hitSlop={6}
      style={styles.attribution}
    >
      <GainzAlgoLogo size={22} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  // Baseline alignment puts the bottom of the bars on the text baseline, as the site's inline SVG does.
  row: { flexDirection: 'row', alignItems: 'baseline' },
  // The site places it 16px from the left and 46px from the bottom of the chart canvas.
  attribution: { position: 'absolute', left: 16, bottom: 46 },
});
