import { useState, useEffect } from 'react';
import TickerInput from '../components/TickerInput.jsx';
import TradingViewChart from '../components/TradingViewChart.jsx';
import IndicatorSelector from '../components/IndicatorSelector.jsx';
import { fetchStockData } from '../services/api';

/**
 * The main Charts Page component.
 * Tracks user input, retrieves relevant stock data, and renders the TradingView chart.
 * 
 * @returns {JSX.Element} The charts page layout containing search and charting capabilities.
 */
export default function ChartsPage() {
  const [ticker, setTicker] = useState('');
  const [chartData, setChartData] = useState(null);
  const [indicatorData, setIndicatorData] = useState(null);
  const [selectedIndicator, setSelectedIndicator] = useState("none");
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState(null);
  const indicators = ["none", "SMA", "RSI", "MACD"];

  /**
   * Computes a Simple Moving Average over the close prices.
   * Returns an array of {time, value} points (empty for periods before enough data).
   */
  const computeSMA = (ohlc, period) => {
    const values = [];
    for (let i = 0; i < ohlc.length; i++) {
      if (i >= period - 1) {
        let sum = 0;
        for (let j = i - period + 1; j <= i; j++) {
          sum += ohlc[j].close;
        }
        values.push({ time: ohlc[i].time, value: sum / period });
      }
    }
    return values;
  };

  /**
   * Computes Exponential Moving Average over the close prices.
   * Returns an array of {time, value} for all points (starting from index 0).
   */
  const computeEMA = (ohlc, period) => {
    const values = [];
    const k = 2 / (period + 1);
    let ema = null;
    for (let i = 0; i < ohlc.length; i++) {
      if (ema === null) {
        // First EMA value is just the SMA of the first `period` values
        if (i < period - 1) {
          ema = null;
          continue;
        }
        let sum = 0;
        for (let j = 0; j < period; j++) {
          sum += ohlc[j].close;
        }
        ema = sum / period;
        values.push({ time: ohlc[i].time, value: ema });
      } else {
        ema = ohlc[i].close * k + ema * (1 - k);
        values.push({ time: ohlc[i].time, value: ema });
      }
    }
    return values;
  };

  /**
   * RSI (14-period) calculation.
   * Returns array of {time, value} for the RSI line.
   */
  const computeRSI = (ohlc, period = 14) => {
    const values = [];
    if (ohlc.length < period + 1) return values;

    // Compute price changes
    const changes = [];
    for (let i = 1; i < ohlc.length; i++) {
      changes.push(ohlc[i].close - ohlc[i - 1].close);
    }

    // Initial average gain/loss for the first `period` changes
    let avgGain = 0;
    let avgLoss = 0;
    for (let i = 0; i < period; i++) {
      const ch = changes[i];
      if (ch >= 0) avgGain += ch;
      else avgLoss += -ch;
    }
    avgGain /= period;
    avgLoss /= period;

    // First RSI value corresponds to ohlc[period]
    const firstRsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
    values.push({ time: ohlc[period].time, value: firstRsi });

    // Wilder's smoothing for subsequent values
    for (let i = period; i < changes.length; i++) {
      const ch = changes[i];
      const gain = ch >= 0 ? ch : 0;
      const loss = ch < 0 ? -ch : 0;
      avgGain = (avgGain * (period - 1) + gain) / period;
      avgLoss = (avgLoss * (period - 1) + loss) / period;
      const rsi = avgLoss === 0 ? 100 : 100 - (100 / (1 + avgGain / avgLoss));
      values.push({ time: ohlc[i + 1].time, value: rsi });
    }

    return values;
  };

  /**
   * MACD (12, 26, 9) calculation.
   * Returns { macd: [{time, value}], signal: [{time, value}], histogram: [{time, value}] }.
   */
  const computeMACD = (ohlc, fastPeriod = 12, slowPeriod = 26, signalPeriod = 9) => {
    const fastEMA = computeEMA(ohlc, fastPeriod);
    const slowEMA = computeEMA(ohlc, slowPeriod);

    // MACD line: EMA12 - EMA26, aligned to the slowEMA timestamps (index offset)
    const fastOffset = fastPeriod - 1; // index in ohlc where fastEMA starts
    const slowOffset = slowPeriod - 1; // index in ohlc where slowEMA starts

    const macdLine = [];
    const macdMap = new Map(); // time -> value

    // Pair up EMA values by time (index into ohlc)
    // fastEMA[i] corresponds to ohlc[fastOffset + i]
    // slowEMA[j] corresponds to ohlc[slowOffset + j]
    // We match by ohlc index (time)
    for (let i = 0; i < fastEMA.length; i++) {
      const ohlcIdx = fastOffset + i;
      const slowIdx = ohlcIdx - slowOffset;
      if (slowIdx >= 0 && slowIdx < slowEMA.length) {
        const val = fastEMA[i].value - slowEMA[slowIdx].value;
        macdLine.push({ time: fastEMA[i].time, value: val });
        macdMap.set(fastEMA[i].time, val);
      }
    }

    // Signal line: EMA of MACD line over `signalPeriod`
    // Use the macdLine values as input to computeEMA-like logic
    const signalLine = [];
    const k = 2 / (signalPeriod + 1);
    let signalEma = null;
    for (let i = 0; i < macdLine.length; i++) {
      if (signalEma === null) {
        if (i < signalPeriod - 1) {
          signalEma = null;
          continue;
        }
        let sum = 0;
        for (let j = 0; j < signalPeriod; j++) {
          sum += macdLine[j].value;
        }
        signalEma = sum / signalPeriod;
        signalLine.push({ time: macdLine[i].time, value: signalEma });
      } else {
        signalEma = macdLine[i].value * k + signalEma * (1 - k);
        signalLine.push({ time: macdLine[i].time, value: signalEma });
      }
    }

    // Histogram: MACD - Signal
    const histogram = [];
    const signalMap = new Map();
    for (const s of signalLine) {
      signalMap.set(s.time, s.value);
    }
    for (const m of macdLine) {
      const sig = signalMap.get(m.time);
      if (sig !== undefined) {
        histogram.push({ time: m.time, value: m.value - sig });
      }
    }

    return { macd: macdLine, signal: signalLine, histogram: histogram };
  };

  /**
   * Validates the currently selected ticker and initiates the API call to fetch stock data.
   * Updates component state (loading, error, chartData, indicatorData) based on the response.
   * 
   * @returns {Promise<void>} Resolves when state has been completely updated after the fetch attempt.
   */
  const fetchStock = async () => {
    if (!ticker) return;
    if (ticker.length <= 1 || ticker.length > 5) {
      setFetchError("Ticker length must be between 2 and 5 characters.");
      return;
    }

    try {
      setLoading(true);
      setFetchError(null);
      const data = await fetchStockData(ticker);
      
      if (data['Note'] || data['Error Message'] || data['Information']) {
        const reason = data['Note'] || data['Error Message'] || data['Information'];
        setFetchError(reason);
        setChartData([]);
        setIndicatorData(null);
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
        setChartData(ohlc);
      }
      // indicatorData is recomputed by the useEffect when chartData or selectedIndicator changes
    } catch (err) {
      console.error("Failed to fetch stock:", err);
      setFetchError(err.response?.data?.error || err.message || 'Failed to fetch stock data.');
    } finally {
      setLoading(false);
    }
  };

  // Recompute indicator data when selectedIndicator changes (without re-fetching)
  useEffect(() => {
    if (!chartData || !Array.isArray(chartData) || chartData.length === 0) {
      setIndicatorData(null);
      return;
    }

    if (selectedIndicator === "SMA") {
      setIndicatorData(computeSMA(chartData, 20));
    } else if (selectedIndicator === "RSI") {
      setIndicatorData(computeRSI(chartData));
    } else if (selectedIndicator === "MACD") {
      setIndicatorData(computeMACD(chartData));
    } else {
      setIndicatorData(null);
    }
  }, [selectedIndicator, chartData]);

  return (
    <div className="charts-page-wrapper">
      <section className="card">
        <div className="form-group">
          <TickerInput
            ticker={ticker}
            setTicker={setTicker}
            onFetch={fetchStock}
            indicator={selectedIndicator}
            setIndicator={setSelectedIndicator}
            indicators={indicators}
          />
          <IndicatorSelector
            selectedIndicator={selectedIndicator}
            setIndicator={setSelectedIndicator}
            indicators={indicators}
          />
        </div>
      </section>

      <section className="chart-wrapper">
        {loading ? (
          <p>Loading...</p>
        ) : fetchError ? (
          <p className="error-text">{fetchError}</p>
        ) : (
          <TradingViewChart data={chartData} indicatorData={indicatorData} selectedIndicator={selectedIndicator} />
        )}
      </section>
    </div>
  );
}
