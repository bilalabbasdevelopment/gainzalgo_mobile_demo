import { CHART_LIBRARY_BASE64 } from './chartLibrary';

export const CHART_HTML = `<!DOCTYPE html>
<html>
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1" />
  <style>
    html, body, #chart { margin: 0; height: 100%; background: #07080a; overflow: hidden; }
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
        post({ type: 'chartError', message: 'Chart library failed to load. Check the network connection.' });
        return;
      }

      var container = document.getElementById('chart');
      var chart = LightweightCharts.createChart(container, {
        layout: { background: { color: '#07080a' }, textColor: '#8b93a7' },
        grid: { vertLines: { color: '#1a1f2b' }, horzLines: { color: '#1a1f2b' } },
        rightPriceScale: { borderColor: '#1a1f2b' },
        timeScale: { borderColor: '#1a1f2b', timeVisible: true, secondsVisible: false, rightOffset: 4 },
        crosshair: { vertLine: { color: '#4b5568' }, horzLine: { color: '#4b5568' } },
        handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
        handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true }
      });

      var series = chart.addCandlestickSeries({
        upColor: '#089981',
        downColor: '#f23645',
        borderUpColor: '#089981',
        borderDownColor: '#f23645',
        wickUpColor: '#089981',
        wickDownColor: '#f23645'
      });
      var volume = chart.addHistogramSeries({
        priceFormat: { type: 'volume' },
        priceScaleId: 'volume'
      });
      series.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.28 } });
      chart.priceScale('volume').applyOptions({ scaleMargins: { top: 0.78, bottom: 0 } });

      function resize() {
        chart.applyOptions({ width: container.clientWidth, height: container.clientHeight });
      }
      if (window.ResizeObserver) new ResizeObserver(resize).observe(container);
      resize();

      function volumeBar(candle) {
        return {
          time: candle.time,
          value: candle.volume,
          color: candle.close >= candle.open ? 'rgba(8,153,129,0.55)' : 'rgba(242,54,69,0.55)'
        };
      }

      var lastHover = 0;
      chart.subscribeCrosshairMove(function (param) {
        var now = Date.now();
        if (now - lastHover < 80) return;
        lastHover = now;
        if (!param || param.time == null) {
          post({ type: 'crosshair', time: null });
          return;
        }
        var time = typeof param.time === 'number' ? param.time : null;
        post({ type: 'crosshair', time: time });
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
          if (message.fit === 'fit') chart.timeScale().fitContent();
          if (message.fit === 'end') chart.timeScale().scrollToRealTime();
        } else if (message.type === 'update' && message.candle) {
          series.update(message.candle);
          volume.update(volumeBar(message.candle));
        }
      };

      post({ type: 'ready' });
    })();
  </script>
</body>
</html>`;
