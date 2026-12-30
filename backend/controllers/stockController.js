const cacheService = require('../utils/cacheService');
const { searchSymbol, getDailyTimeSeries } = require('../services/alphaVantageService');
const { ALPHA_VANTAGE_KEY } = require('../env');

const isRateLimitMessage = (message) => /rate limit|call frequency/i.test(message || '');
const isBadRequestMessage = (message) => /invalid|bad request/i.test(message || '');

const alphaVantageErrorStatus = (message) => {
  if (isRateLimitMessage(message)) return 429;
  if (isBadRequestMessage(message)) return 400;
  return 502;
};

const searchStock = async (req, res) => {
  const symbol = (req.params.symbol || '').trim();
  if (!ALPHA_VANTAGE_KEY) {
    return res.status(500).json({ error: 'Missing API key' });
  }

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
      return res.status(alphaVantageErrorStatus(message)).json({ error: message });
    }
    const ttL = 60 * 1000;
    cacheService.setCachedSearch(key, resp, ttL);
    return res.json(resp);
  } catch (error) {
    console.error('search error:', error?.response?.data || error.message);
    return res.status(500).json({ error: 'Error fetching stock data' });
  }
};

const getStockData = async (req, res) => {
  const symbol = req.params.symbol;
  if (!ALPHA_VANTAGE_KEY) {
    console.error('ALPHA_VANTAGE_KEY not set in .env');
    return res.status(500).json({ error: 'Missing API key' });
  }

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
      return res.status(alphaVantageErrorStatus(message)).json({ error: message });
    }

    if (!response || !response['Time Series (Daily)']) {
      return res.status(400).json({ error: 'No time series data available for symbol' });
    }

    const ttl = normalizedOutputsize === 'full' ? 24 * 60 * 60 * 1000 : 5 * 60 * 1000;
    cacheService.setCachedStock(symbol, normalizedOutputsize, response, ttl);
    console.log('alpha response keys:', Object.keys(response || {}));
    return res.json(response);
  } catch (error) {
    console.error('alpha fetch error:', error?.response?.data || error.message);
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
