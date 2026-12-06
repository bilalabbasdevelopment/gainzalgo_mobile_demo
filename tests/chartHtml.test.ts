import assert from 'node:assert/strict';
import test from 'node:test';
import { CHART_HTML } from '../src/constants/chartHtml';

test('the chart page embeds Lightweight Charts with the GainzAlgo palette, markers and price lines', () => {
  const match = CHART_HTML.match(/atob\('([^']+)'\)/);
  assert.ok(match);
  const source = Buffer.from(match[1], 'base64').toString('utf8');
  assert.match(source, /window\.LightweightCharts=/);
  assert.match(CHART_HTML, /addCandlestickSeries/);
  assert.match(CHART_HTML, /#2ee6a8/);
  assert.match(CHART_HTML, /#0a0a0d/);
  assert.match(CHART_HTML, /setMarkers/);
  assert.match(CHART_HTML, /createPriceLine/);
  assert.doesNotMatch(CHART_HTML, /\$\{theme\./, 'theme tokens are interpolated');
});
