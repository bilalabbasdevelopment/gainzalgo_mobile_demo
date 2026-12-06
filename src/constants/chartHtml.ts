import { CHART_LIBRARY_BASE64 } from './chartLibrary';
import { theme } from './theme';

export const CHART_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <style>
    html, body, #chart { margin: 0; height: 100%; background: ${theme.bg}; overflow: hidden; }
  </style>
</head>
<body>
  <div id="chart"></div>
  <script>
    function post(message) {
      if (window.ReactNativeWebView) {
        window.ReactNativeWebView.postMessage(JSON.stringify(message));
      }
    }
  </script>
  <script>
    (function () {
      var script = document.createElement('script');
      script.text = atob('${CHART_LIBRARY_BASE64}');
      document.head.appendChild(script);
    })();
  </script>
  <script>
    (function () {
      if (!window.LightweightCharts) {
        post({ type: 'chartError', message: 'The chart could not start on this device.' });
        return;
      }

      var UP = '${theme.candleUp}';
      var DOWN = '${theme.candleDown}';
      var container = document.getElementById('chart');
      var chart = LightweightCharts.createChart(container, {
        layout: {
          background: { color: '${theme.bg}' },
          textColor: '${theme.muted}',
          fontFamily: 'Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
          fontSize: 11,
          // The GainzAlgo logo sits in this corner, as on the site; TradingView is credited in Chart options.
          attributionLogo: false
        },
        grid: { vertLines: { color: '${theme.grid}' }, horzLines: { color: '${theme.grid}' } },
        rightPriceScale: { borderVisible: false },
        timeScale: { borderVisible: false, timeVisible: true, secondsVisible: false, rightOffset: 6 },
        localization: { dateFormat: 'yyyy-MM-dd' },
        crosshair: {
          vertLine: { color: '${theme.fieldBorder}', labelBackgroundColor: '${theme.tileSolid}' },
          horzLine: { color: '${theme.fieldBorder}', labelBackgroundColor: '${theme.tileSolid}' }
        },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      });

      var series = chart.addCandlestickSeries({
        upColor: UP,
        downColor: DOWN,
        borderUpColor: UP,
        borderDownColor: DOWN,
        wickUpColor: UP,
        wickDownColor: DOWN,
        priceLineStyle: 2
      });
      var volume = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume',
        lastValueVisible: false,
        priceLineVisible: false
      });
      series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.26 } });
      chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });

      function resize() {
        chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
      }
      if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
      resize();

      function volumeBar(candle) {
        return {
          time: candle.time,
          value: candle.volume,
          color: candle.close >= candle.open ? '${theme.volumeUp}' : '${theme.volumeDown}'
        };
      }

      var markers = [];
      function applyMarkers() {
        series.setMarkers(markers.map(function (signal) {
          var buy = signal.side === 'buy';
          return {
            time: signal.time,
            position: buy ? 'belowBar' : 'aboveBar',
            color: buy ? UP : DOWN,
            shape: buy ? 'arrowUp' : 'arrowDown',
            text: buy ? 'BUY' : 'SELL'
          };
        }));
      }

      var lines = [];
      function applyLines(next) {
        lines.forEach(function (line) { series.removePriceLine(line); });
        lines = (next || []).map(function (line) {
          return series.createPriceLine({
            price: line.price,
            color: line.color,
            lineWidth: 1,
            lineStyle: line.dashed ? 2 : 0,
            axisLabelVisible: true,
            title: line.title
          });
        });
      }

      var lastHover = 0;
      chart.subscribeCrosshairMove(function (param) {
        var now = Date.now();
        if (now - lastHover < 80) return;
        lastHover = now;
        post({ type: 'crosshair', time: param && typeof param.time === 'number' ? param.time : null });
      });

      chart.subscribeClick(function (param) {
        if (!param || typeof param.time !== 'number') return;
        post({ type: 'candleClick', time: param.time });
      });

      window.__onMessage = function (message) {
        if (!message || !message.type) return;
        if (message.type === 'setData') {
          var rows = message.candles || [];
          series.setData(rows);
          volume.setData(rows.map(volumeBar));
          applyMarkers();
          if (message.fit === 'fit') {
            // Show the most recent ~120 bars rather than squeezing all history in.
            var count = rows.length;
            if (count > 120) chart.timeScale().setVisibleLogicalRange({ from: count - 120, to: count + 6 });
            else chart.timeScale().fitContent();
          }
          if (message.fit === 'end') chart.timeScale().scrollToRealTime();
        } else if (message.type === 'update' && message.candle) {
          series.update(message.candle);
          volume.update(volumeBar(message.candle));
        } else if (message.type === 'markers') {
          markers = message.markers || [];
          applyMarkers();
        } else if (message.type === 'lines') {
          applyLines(message.lines);
        }
      };

      post({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
