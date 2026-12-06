/**
 * GainzAlgo design tokens. Values come from gainzalgo.com/charts at a 402pt
 * phone viewport: computed styles of its components (--calc-*, --gz-pop-*,
 * --field-*) and pixels sampled from the rendered chart.
 */
export const theme = {
  bg: '#0a0a0d', // chart and top bar background
  page: '#050508', // --calc-bg
  surface1: '#0a0a0d', // --calc-surface-1
  surface2: '#101014', // --calc-surface-2
  surface3: '#16161c', // --calc-surface-3
  /** Rows, tiles and toolbar buttons: oklab(0.117 … / 0.6) on the sheet. */
  tile: 'rgba(17, 17, 21, 0.6)',
  tileSolid: '#111115',
  sheet: '#0a0a0a', // --gz-pop-bg
  border: '#1e1e28', // --calc-border
  grid: '#22252e', // chart grid lines
  sheetBorder: 'rgba(83, 244, 69, 0.26)', // --gz-pop-border
  pillBorder: 'rgba(83, 244, 69, 0.4)', // indicator pill border
  fieldBorder: '#60616b', // --field-border
  grabber: '#23252c',
  text: '#f0f0f2', // --calc-text
  textStrong: '#ffffff',
  muted: '#9ca3af', // --calc-muted-2: section labels, axis
  faint: '#6b7280', // --calc-muted: legend, secondary icons
  accent: '#53f445', // --calc-accent / --primary
  accentDim: '#3db332',
  accentInk: '#000000', // text on the green primary button
  accentSoft: 'rgba(83, 244, 69, 0.15)', // selected row / tile
  accentLine: 'rgba(83, 244, 69, 0.25)',
  danger: '#ff4d6d',
  dangerSoft: 'rgba(255, 77, 109, 0.14)',
  candleUp: '#2ee6a8',
  candleDown: '#ff4d6d',
  volumeUp: 'rgba(46, 230, 168, 0.5)',
  volumeDown: 'rgba(255, 77, 109, 0.5)',
  backdrop: 'rgba(8, 10, 8, 0.72)', // .gz-pop-backdrop
  floating: 'rgba(10, 10, 13, 0.95)',
} as const;

export const radius = {
  small: 12, // toolbar buttons, primary button, inputs
  row: 16, // sheet rows, tiles, Chart options button
  sheet: 22, // mobile .gz-pop-panel top corners
  pill: 999,
} as const;

/** Inter, as on gainzalgo.com. Loaded in src/app/_layout.tsx. */
export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
} as const;
