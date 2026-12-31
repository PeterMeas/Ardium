const axios = require('axios');

// Yahoo Finance public JSON endpoints (no API key required).
const YAHOO_SEARCH = 'https://query1.finance.yahoo.com/v1/finance/search';
const YAHOO_CHART = 'https://query1.finance.yahoo.com/v8/finance/chart';

// Yahoo rejects requests without a browser-like User-Agent.
const USER_AGENT =
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const http = axios.create({
  headers: {
    'User-Agent': USER_AGENT,
    Accept: 'application/json,text/plain,*/*',
    'Accept-Language': 'en-US,en;q=0.9',
  },
  timeout: 10000,
});

// Alpha Vantage's "compact" payload is the last ~100 daily bars; Yahoo's 6mo range is the closest match.
const RANGE_BY_OUTPUTSIZE = {
  compact: '6mo',
  full: 'max',
};

const toIsoDate = (epochSeconds, gmtOffsetSeconds = 0) =>
  new Date((epochSeconds + gmtOffsetSeconds) * 1000).toISOString().slice(0, 10);

/**
 * Searches Yahoo Finance for symbols matching `symbol` and returns the result in the
 * Alpha Vantage `bestMatches` shape the frontend already understands.
 *
 * @param {string} symbol - Full or partial ticker (e.g. "AAPL", "app").
 * @returns {Promise<{bestMatches: Array<Object>}>}
 */
async function searchSymbol(symbol) {
  let data;
  try {
    ({ data } = await http.get(YAHOO_SEARCH, {
      params: { q: symbol, quotesCount: 10, newsCount: 0 },
    }));
  } catch (error) {
    if (error?.response?.status === 429) {
      return { Note: 'Yahoo Finance rate limit reached — try again shortly' };
    }
    throw error;
  }

  const quotes = Array.isArray(data?.quotes) ? data.quotes : [];
  const bestMatches = quotes
    .filter((q) => q && q.symbol && q.quoteType !== 'OPTION')
    .map((q) => ({
      '1. symbol': q.symbol,
      '2. name': q.shortname || q.longname || q.symbol,
      '3. type': q.quoteType || '',
      '4. region': q.exchange || q.region || 'US',
      '5. marketOpen': '',
      '6. marketClose': '',
      '7. timezone': q.exchangeTimezoneShortName || '',
      '8. currency': q.currency || '',
      '9. matchScore': q.score != null ? String(q.score) : '',
    }));

  return { bestMatches };
}

/**
 * Fetches daily OHLCV bars from Yahoo Finance and returns them in the Alpha Vantage
 * `Time Series (Daily)` shape the frontend already understands.
 *
 * @param {string} symbol - Ticker symbol (e.g. "AAPL").
 * @param {'compact'|'full'} [outputsize='compact'] - compact ≈ 6 months, full = max history.
 * @returns {Promise<Object>}
 */
async function getDailyTimeSeries(symbol, outputsize = 'compact') {
  const range = RANGE_BY_OUTPUTSIZE[String(outputsize).toLowerCase()] || RANGE_BY_OUTPUTSIZE.compact;

  let data;
  try {
    ({ data } = await http.get(`${YAHOO_CHART}/${encodeURIComponent(symbol)}`, {
      params: { interval: '1d', range },
    }));
  } catch (error) {
    if (error?.response?.status === 429) {
      return { Note: 'Yahoo Finance rate limit reached — try again shortly' };
    }
    throw error;
  }

  const chartError = data?.chart?.error;
  if (chartError) {
    return { 'Error Message': chartError.description || chartError.code || 'Symbol not found' };
  }

  const result = data?.chart?.result?.[0];
  const timestamps = result?.timestamp;
  if (!Array.isArray(timestamps) || timestamps.length === 0) {
    return { 'Error Message': `No time series data available for ${symbol}` };
  }

  const meta = result.meta || {};
  const quote = result.indicators?.quote?.[0] || {};
  const gmtOffset = Number(meta.gmtoffset) || 0;

  const series = {};
  timestamps.forEach((ts, i) => {
    const open = quote.open?.[i];
    const high = quote.high?.[i];
    const low = quote.low?.[i];
    const close = quote.close?.[i];
    // Yahoo leaves nulls on days with missing bars; Alpha Vantage simply omits them.
    if ([open, high, low, close].some((v) => v == null)) return;

    const date = toIsoDate(ts, gmtOffset);
    series[date] = {
      '1. open': String(open),
      '2. high': String(high),
      '3. low': String(low),
      '4. close': String(close),
      '5. volume': String(quote.volume?.[i] ?? 0),
    };
  });

  return {
    'Meta Data': {
      '1. Information': 'Daily Prices (open, high, low, close) and Volumes',
      '2. Symbol': meta.symbol || symbol,
      '3. Last Refreshed':
        meta.regularMarketTime != null ? toIsoDate(meta.regularMarketTime, gmtOffset) : '',
      '4. Output Size': String(outputsize).toLowerCase(),
      '5. Time Zone': meta.exchangeTimezoneName || 'UTC',
    },
    'Time Series (Daily)': series,
  };
}

module.exports = { searchSymbol, getDailyTimeSeries };
