import { useState, useMemo } from 'react';
import TickerInput from '../components/TickerInput.jsx';
import TradingViewChart from '../components/TradingViewChart.jsx';
import { fetchStockData } from '../services/api';
import { SMA, RSI, MACD } from '../utils/indicators.js';

const INDICATORS = [
  { id: 'none', label: 'None' },
  { id: 'SMA', label: 'SMA · 20' },
  { id: 'RSI', label: 'RSI · 14' },
  { id: 'MACD', label: 'MACD · 12/26/9' },
];

const fmt = (n, digits = 2) =>
  typeof n === 'number' && Number.isFinite(n)
    ? n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })
    : '—';

const toSeconds = (t) =>
  typeof t === 'string' ? Math.floor(new Date(t).getTime() / 1000) : t;

export default function ChartsPage() {
  const [ticker, setTicker] = useState('');
  const [chartData, setChartData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const [indicator, setIndicator] = useState('none');
  const [plottedSymbol, setPlottedSymbol] = useState('');

  const fetchStock = async () => {
    if (!ticker) return;
    if (ticker.length < 2 || ticker.length > 5) {
      setFetchError('Enter a ticker between 2 and 5 characters.');
      return;
    }

    try {
      setLoading(true);
      setFetchError(null);
      const data = await fetchStockData(ticker);

      if (data['Note'] || data['Error Message'] || data['Information']) {
        setFetchError(data['Note'] || data['Error Message'] || data['Information']);
        setChartData(null);
        return;
      }

      if (Array.isArray(data)) {
        setChartData(data);
      } else {
        const ts = data['Time Series (Daily)'] || {};
        const ohlc = Object.keys(ts).map((dateStr) => {
          const d = ts[dateStr];
          return {
            time: dateStr,
            open: parseFloat(d['1. open']),
            high: parseFloat(d['2. high']),
            low: parseFloat(d['3. low']),
            close: parseFloat(d['4. close']),
          };
        }).sort((a, b) => a.time.localeCompare(b.time));

        if (!ohlc.length) {
          setFetchError(`No daily series returned for ${ticker.toUpperCase()}.`);
          setChartData(null);
          return;
        }
        setChartData(ohlc);
      }
      setPlottedSymbol(ticker.toUpperCase());
    } catch (err) {
      console.error('Failed to fetch stock:', err);
      setFetchError(err?.response?.data?.error || err?.message || 'Failed to fetch stock data.');
      setChartData(null);
    } finally {
      setLoading(false);
    }
  };

  const bars = useMemo(() => {
    if (!Array.isArray(chartData)) return null;
    return chartData
      .map((d) => ({ time: toSeconds(d.time), close: Number(d.close) }))
      .sort((a, b) => a.time - b.time);
  }, [chartData]);

  const indicatorData = useMemo(() => {
    if (!bars || indicator === 'none') return null;
    if (indicator === 'SMA') return SMA(bars, 20);
    if (indicator === 'RSI') return RSI(bars, 14);
    if (indicator === 'MACD') return MACD(bars, 12, 26, 9);
    return null;
  }, [bars, indicator]);

  const quote = useMemo(() => {
    if (!Array.isArray(chartData) || chartData.length === 0) return null;
    const last = chartData[chartData.length - 1];
    const prev = chartData.length > 1 ? chartData[chartData.length - 2] : null;
    const delta = prev ? last.close - prev.close : null;
    const pct = prev && prev.close ? (delta / prev.close) * 100 : null;
    return { last, delta, pct, dir: delta == null ? 'flat' : delta >= 0 ? 'pos' : 'neg' };
  }, [chartData]);

  const indicatorLabel = INDICATORS.find((i) => i.id === indicator)?.label;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Equities · Daily series</p>
          <h1 className="page-title">Charts</h1>
          <p className="page-lede">
            Plot a symbol's daily history, then read momentum with a moving average,
            RSI or MACD underneath.
          </p>
        </div>
      </header>

      <div className="layout">
        <aside className="panel panel--query" aria-label="Symbol lookup">
          <p className="panel-label">Query</p>
          <TickerInput
            ticker={ticker}
            setTicker={setTicker}
            onFetch={fetchStock}
            indicator={indicator}
            setIndicator={setIndicator}
            indicators={INDICATORS}
          />
        </aside>

        <section className="panel" aria-label="Price chart">
          <div className="panel-head">
            <div>
              <p className="eyebrow" style={{ marginBottom: 2 }}>
                {plottedSymbol || 'No symbol loaded'}
              </p>
              <h2 className="panel-title">
                {plottedSymbol ? `${plottedSymbol} daily close` : 'Awaiting query'}
              </h2>
            </div>

            {quote && (
              <div className="quote">
                <div className="quote-price num">{fmt(quote.last.close)}</div>
                {quote.delta != null && (
                  <div className={`quote-change ${quote.dir}`}>
                    <span aria-hidden="true">{quote.dir === 'neg' ? '▼' : '▲'}</span>
                    <span>{fmt(Math.abs(quote.delta))}</span>
                    <span>({fmt(Math.abs(quote.pct))}%)</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {quote && (
            <div className="stat-strip">
              <div className="stat">
                <p className="stat-label">Open</p>
                <p className="stat-value num">{fmt(quote.last.open)}</p>
              </div>
              <div className="stat">
                <p className="stat-label">High</p>
                <p className="stat-value num">{fmt(quote.last.high)}</p>
              </div>
              <div className="stat">
                <p className="stat-label">Low</p>
                <p className="stat-value num">{fmt(quote.last.low)}</p>
              </div>
              <div className="stat">
                <p className="stat-label">Study</p>
                <p className="stat-value num">
                  {indicator === 'none' ? '—' : indicatorLabel}
                </p>
              </div>
            </div>
          )}

          <div className="chart-body">
            {loading ? (
              <>
                <div className="skeleton-bar" role="progressbar" aria-label="Loading price data" />
                <div className="state">
                  <p className="state-body">Fetching daily series…</p>
                </div>
              </>
            ) : fetchError ? (
              <div className="state state--error" role="alert">
                <p className="state-title">Could not load data</p>
                <p className="state-body">{fetchError}</p>
              </div>
            ) : chartData ? (
              <>
                <TradingViewChart
                  data={chartData}
                  indicatorData={indicatorData}
                  selectedIndicator={indicator}
                />
                {indicator !== 'none' && !indicatorData && (
                  <p className="field-hint" style={{ paddingTop: 'var(--s2)' }}>
                    Not enough sessions to compute {indicatorLabel} for this symbol.
                  </p>
                )}
              </>
            ) : (
              <div className="state">
                <p className="state-title">Nothing plotted yet</p>
                <p className="state-body">
                  Enter a symbol in the query panel and press Plot to see its daily
                  candles.
                </p>
              </div>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}