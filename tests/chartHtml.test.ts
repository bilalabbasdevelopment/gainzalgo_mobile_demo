import assert from 'node:assert/strict';
import test from 'node:test';
import { CHART_HTML } from '../src/constants/chartHtml';

test('the chart page embeds Lightweight Charts and candlestick setup', () => {
  const match = CHART_HTML.match(/atob\('([^']+)'\)/);
  assert.ok(match);
  const source = Buffer.from(match[1], 'base64').toString('utf8');
  assert.match(source, /window\.LightweightCharts=/);
  assert.match(CHART_HTML, /addCandlestickSeries/);
  assert.match(CHART_HTML, /addHistogramSeries/);
  assert.match(CHART_HTML, /#089981/);
  assert.match(CHART_HTML, /#f23645/);
});
