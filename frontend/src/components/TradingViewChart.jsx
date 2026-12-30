import "./TradingViewChart.css";
import {
  createChart,
  CandlestickSeries,
  LineSeries,
  HistogramSeries,
} from 'lightweight-charts';
import { useRef, useEffect } from "react";

const THEMES = {
  light: {
    bg: '#FCFBF7', text: '#6E6A61', grid: '#E7E2D7', border: '#DCD6C9',
    up: '#14684A', down: '#9E3B23',
    sma: '#3A3730', rsi: '#2F5D8A', macd: '#2F5D8A', signal: '#9E3B23',
    histUp: '#8FB9A5', histDown: '#D9A392',
  },
  dark: {
    bg: '#1A1916', text: '#A29C90', grid: '#2D2B26', border: '#2D2B26',
    up: '#57B98B', down: '#D98169',
    sma: '#D8D3C7', rsi: '#7FA9CE', macd: '#7FA9CE', signal: '#D98169',
    histUp: '#375F4C', histDown: '#5A3A32',
  },
};

const toSeconds = (t) =>
  typeof t === 'string' ? Math.floor(new Date(t).getTime() / 1000) : t;

const normalizeBars = (data) => {
  if (!Array.isArray(data)) {
    const ts = data?.['Time Series (Daily)'] || {};
    return Object.keys(ts)
      .map((date) => {
        const d = ts[date];
        return {
          time: Math.floor(new Date(date).getTime() / 1000),
          open: parseFloat(d['1. open']),
          high: parseFloat(d['2. high']),
          low: parseFloat(d['3. low']),
          close: parseFloat(d['4. close']),
        };
      })
      .sort((a, b) => a.time - b.time);
  }
  return data
    .map((d) => ({
      time: toSeconds(d.time),
      open: Number(d.open),
      high: Number(d.high),
      low: Number(d.low),
      close: Number(d.close),
    }))
    .sort((a, b) => a.time - b.time);
};

// Indicator points arrive as {time, value}; the candle series works in epoch
// seconds, so normalise here or the overlay lands at the wrong x position.
const normalizePoints = (points) =>
  (points || []).map((p) => ({ time: toSeconds(p.time), value: p.value }));

const chartOptions = (theme) => ({
  autoSize: true,
  layout: {
    background: { color: theme.bg },
    textColor: theme.text,
    fontFamily: "'Inter', system-ui, sans-serif",
    fontSize: 11,
  },
  grid: { vertLines: { color: theme.grid }, horzLines: { color: theme.grid } },
  rightPriceScale: { borderColor: theme.border },
  timeScale: { borderColor: theme.border },
  crosshair: {
    vertLine: { color: theme.text, width: 1, style: 2, labelBackgroundColor: theme.text },
    horzLine: { color: theme.text, width: 1, style: 2, labelBackgroundColor: theme.text },
  },
});

function TradingViewChart({ data, indicatorData, selectedIndicator }) {
  const mountRef = useRef(null);
  const chartRef = useRef(null);
  const candleRef = useRef(null);
  const studyRefs = useRef([]);
  const themeRef = useRef(
    THEMES[document.body.classList.contains('dark-mode') ? 'dark' : 'light']
  );

  const clearStudies = () => {
    const chart = chartRef.current;
    if (!chart) {
      studyRefs.current = [];
      return;
    }
    studyRefs.current.forEach((series) => {
      try { chart.removeSeries(series); } catch (err) { /* already gone */ }
    });
    studyRefs.current = [];
    if (typeof chart.panes === 'function') {
      try {
        const panes = chart.panes();
        for (let i = panes.length - 1; i >= 1; i--) chart.removePane(i);
      } catch (err) { /* no panes to remove */ }
    }
  };

  // Create once; follow the theme toggle afterwards.
  useEffect(() => {
    const el = mountRef.current;
    if (!el || typeof createChart !== 'function') return;

    const theme = themeRef.current;
    const chart = createChart(el, chartOptions(theme));
    chartRef.current = chart;

    candleRef.current = chart.addSeries(CandlestickSeries, {
      upColor: theme.up,
      downColor: theme.down,
      borderVisible: false,
      wickUpColor: theme.up,
      wickDownColor: theme.down,
    });

    const observer = new MutationObserver(() => {
      const dark = document.body.classList.contains('dark-mode');
      const next = dark ? THEMES.dark : THEMES.light;
      themeRef.current = next;
      chart.applyOptions(chartOptions(next));
      candleRef.current?.applyOptions({
        upColor: next.up, downColor: next.down,
        wickUpColor: next.up, wickDownColor: next.down,
      });
    });
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });

    return () => {
      observer.disconnect();
      clearStudies();
      chart.remove();
      chartRef.current = null;
      candleRef.current = null;
    };
  }, []);

  // Price series.
  useEffect(() => {
    const chart = chartRef.current;
    const candle = candleRef.current;
    if (!chart || !candle) return;

    if (!data) {
      candle.setData([]);
      clearStudies();
      return;
    }

    const bars = normalizeBars(data);
    candle.setData(bars.map(({ time, open, high, low, close }) => ({ time, open, high, low, close })));
    chart.timeScale().fitContent();
  }, [data]);

  // Study series. SMA shares the price pane; RSI and MACD get their own pane so
  // their scales don't squash the candles.
  useEffect(() => {
    const chart = chartRef.current;
    if (!chart || !data) return;

    clearStudies();
    if (!selectedIndicator || selectedIndicator === 'none' || !indicatorData) return;

    const theme = themeRef.current;
    const lineStyle = {
      priceLineVisible: false,
      lastValueVisible: false,
      crosshairMarkerVisible: false,
    };

    try {
      if (selectedIndicator === 'SMA') {
        const series = chart.addSeries(LineSeries, { ...lineStyle, color: theme.sma, lineWidth: 1 });
        series.setData(normalizePoints(indicatorData));
        studyRefs.current.push(series);
      } else if (selectedIndicator === 'RSI') {
        const pane = chart.addPane();
        const series = pane.addSeries(LineSeries, { ...lineStyle, color: theme.rsi, lineWidth: 1, title: 'RSI 14' });
        series.setData(normalizePoints(indicatorData));
        studyRefs.current.push(series);
      } else if (selectedIndicator === 'MACD' && indicatorData.macd) {
        const pane = chart.addPane();

        const macdSeries = pane.addSeries(LineSeries, { ...lineStyle, color: theme.macd, lineWidth: 1, title: 'MACD' });
        macdSeries.setData(normalizePoints(indicatorData.macd));
        studyRefs.current.push(macdSeries);

        const signalSeries = pane.addSeries(LineSeries, { ...lineStyle, color: theme.signal, lineWidth: 1, title: 'Signal' });
        signalSeries.setData(normalizePoints(indicatorData.signal));
        studyRefs.current.push(signalSeries);

        const histSeries = pane.addSeries(HistogramSeries, { ...lineStyle, title: 'Histogram' });
        histSeries.setData(
          normalizePoints(indicatorData.histogram).map((p) => ({
            time: p.time,
            value: p.value,
            color: p.value >= 0 ? theme.histUp : theme.histDown,
          }))
        );
        studyRefs.current.push(histSeries);
      }
    } catch (err) {
      console.error('error adding study series', err);
    }
  }, [data, indicatorData, selectedIndicator]);

  return <div ref={mountRef} className="chart-container" />;
}

export default TradingViewChart;