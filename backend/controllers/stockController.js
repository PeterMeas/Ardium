const cacheService = require('../utils/cacheService');
const { searchSymbol, getDailyTimeSeries } = require('../services/yahooFinanceService');

const isRateLimitMessage = (message) => /rate limit|call frequency|too many requests/i.test(message || '');
const isBadRequestMessage = (message) => /invalid|bad request|not found|no time series/i.test(message || '');

const upstreamErrorStatus = (message) => {
  if (isRateLimitMessage(message)) return 429;
  if (isBadRequestMessage(message)) return 400;
  return 502;
};

const isRateLimitError = (error) => error?.response?.status === 429;

const searchStock = async (req, res) => {
  const symbol = (req.params.symbol || '').trim();

  // Redundant with validateSymbol middleware; kept for direct calls.
  if (!symbol || symbol.length < 1) {
    return res.status(400).json({ error: 'Missing or invalid symbol' });
  }

  try {
    const key = symbol.toLowerCase();
    const cached = cacheService.getCachedSearch(key);
    if (cached) {
      console.log('Returning cached search for:', symbol);
      return res.json(cached);
    }
    const resp = await searchSymbol(symbol);

    if (resp.Note || resp['Error Message'] || resp.Information) {
      const message = resp.Note || resp['Error Message'] || resp.Information;
      return res.status(upstreamErrorStatus(message)).json({ error: message });
    }
    const ttL = 60 * 1000;
    cacheService.setCachedSearch(key, resp, ttL);
    return res.json(resp);
  } catch (error) {
    console.error('search error:', error?.response?.data || error.message);
    if (isRateLimitError(error)) {
      return res.status(429).json({ error: 'Market data rate limit reached — try again shortly' });
    }
    return res.status(500).json({ error: 'Error fetching stock data' });
  }
};

const getStockData = async (req, res) => {
  const symbol = req.params.symbol;

  try {
    const outputsize = (req.query && req.query.outputsize) || 'compact';
    const normalizedOutputsize = String(outputsize).toLowerCase();
    const cached = cacheService.getCachedStock(symbol, normalizedOutputsize);
    if (cached) {
      console.log('Cache HIT for', symbol);
      return res.json(cached);
    }
    console.log('Cache MISS for', symbol);
    const response = await getDailyTimeSeries(symbol, normalizedOutputsize);

    if (response.Note || response['Error Message'] || response.Information) {
      const message = response.Note || response['Error Message'] || response.Information;
      return res.status(upstreamErrorStatus(message)).json({ error: message });
    }

    if (!response || !response['Time Series (Daily)']) {
      return res.status(400).json({ error: 'No time series data available for symbol' });
    }

    const ttl = normalizedOutputsize === 'full' ? 24 * 60 * 60 * 1000 : 5 * 60 * 1000;
    cacheService.setCachedStock(symbol, normalizedOutputsize, response, ttl);
    console.log('yahoo response keys:', Object.keys(response || {}));
    return res.json(response);
  } catch (error) {
    console.error('yahoo fetch error:', error?.response?.data || error.message);
    if (isRateLimitError(error)) {
      return res.status(429).json({ error: 'Market data rate limit reached — try again shortly' });
    }
    return res.status(500).json({ error: 'Error fetching stock data' });
  }
};

const getCacheStats = (req, res) => {
  const stats = {
    ...cacheService.getStats(),
    timestamp: new Date().toISOString()
  };

  res.json(stats);
};

module.exports = { searchStock, getStockData, getCacheStats };
