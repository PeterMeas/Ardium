jest.mock('axios');

const axios = require('axios');
const getMock = jest.fn();
axios.create.mockReturnValue({ get: getMock });

const { searchSymbol, getDailyTimeSeries } = require('./yahooFinanceService');

describe('yahooFinanceService', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  describe('searchSymbol', () => {
    test('maps Yahoo quotes into Alpha Vantage bestMatches shape', async () => {
      getMock.mockResolvedValue({
        data: {
          quotes: [
            {
              symbol: 'AAPL',
              shortname: 'Apple Inc.',
              quoteType: 'EQUITY',
              exchange: 'NMS',
              exchangeTimezoneShortName: 'EST',
              currency: 'USD',
              score: 1000,
            },
          ],
        },
      });

      const result = await searchSymbol('AAPL');

      expect(getMock).toHaveBeenCalledWith(
        'https://query1.finance.yahoo.com/v1/finance/search',
        { params: { q: 'AAPL', quotesCount: 10, newsCount: 0 } }
      );
      expect(result).toEqual({
        bestMatches: [
          {
            '1. symbol': 'AAPL',
            '2. name': 'Apple Inc.',
            '3. type': 'EQUITY',
            '4. region': 'NMS',
            '5. marketOpen': '',
            '6. marketClose': '',
            '7. timezone': 'EST',
            '8. currency': 'USD',
            '9. matchScore': '1000',
          },
        ],
      });
    });

    test('falls back to longname, then the symbol, when shortname is missing', async () => {
      getMock.mockResolvedValue({
        data: { quotes: [{ symbol: 'MSFT', longname: 'Microsoft Corporation' }, { symbol: 'FOO' }] },
      });

      const result = await searchSymbol('ms');

      expect(result.bestMatches.map((m) => m['2. name'])).toEqual(['Microsoft Corporation', 'FOO']);
    });

    test('returns an empty bestMatches list when Yahoo finds nothing', async () => {
      getMock.mockResolvedValue({ data: {} });

      await expect(searchSymbol('ZZZZZZ')).resolves.toEqual({ bestMatches: [] });
    });

    test('returns a rate-limit Note when Yahoo responds with HTTP 429', async () => {
      getMock.mockRejectedValue({ response: { status: 429 } });

      await expect(searchSymbol('AAPL')).resolves.toEqual({
        Note: 'Yahoo Finance rate limit reached — try again shortly',
      });
    });

    test('rethrows network failures', async () => {
      getMock.mockRejectedValue(new Error('Network Error'));

      await expect(searchSymbol('TSLA')).rejects.toThrow('Network Error');
    });
  });

  describe('getDailyTimeSeries', () => {
    const chartResponse = {
      data: {
        chart: {
          result: [
            {
              meta: {
                symbol: 'AAPL',
                exchangeTimezoneName: 'America/New_York',
                gmtoffset: -18000,
                regularMarketTime: 1735582800,
              },
              timestamp: [1735576200, 1735662600],
              indicators: {
                quote: [
                  {
                    open: [250.1, 252.0],
                    high: [255.0, 254.5],
                    low: [249.0, 251.0],
                    close: [253.5, 253.9],
                    volume: [1000000, 1200000],
                  },
                ],
              },
            },
          ],
        },
      },
    };

    test('requests the 6mo range for compact output and maps bars into Time Series (Daily)', async () => {
      getMock.mockResolvedValue(chartResponse);

      const result = await getDailyTimeSeries('AAPL');

      expect(getMock).toHaveBeenCalledWith(
        'https://query1.finance.yahoo.com/v8/finance/chart/AAPL',
        { params: { interval: '1d', range: '6mo' } }
      );
      expect(result['Meta Data']).toMatchObject({
        '2. Symbol': 'AAPL',
        '4. Output Size': 'compact',
        '5. Time Zone': 'America/New_York',
      });
      expect(result['Time Series (Daily)']).toEqual({
        '2024-12-30': {
          '1. open': '250.1',
          '2. high': '255',
          '3. low': '249',
          '4. close': '253.5',
          '5. volume': '1000000',
        },
        '2024-12-31': {
          '1. open': '252',
          '2. high': '254.5',
          '3. low': '251',
          '4. close': '253.9',
          '5. volume': '1200000',
        },
      });
    });

    test('requests the max range for full output', async () => {
      getMock.mockResolvedValue(chartResponse);

      const result = await getDailyTimeSeries('MSFT', 'full');

      expect(getMock).toHaveBeenCalledWith(
        'https://query1.finance.yahoo.com/v8/finance/chart/MSFT',
        { params: { interval: '1d', range: 'max' } }
      );
      expect(result['Meta Data']['4. Output Size']).toBe('full');
    });

    test('skips bars with missing values instead of emitting nulls', async () => {
      getMock.mockResolvedValue({
        data: {
          chart: {
            result: [
              {
                meta: { gmtoffset: 0 },
                timestamp: [1735576200, 1735662600],
                indicators: {
                  quote: [
                    { open: [250.1, null], high: [255, null], low: [249, null], close: [253.5, null], volume: [1000, null] },
                  ],
                },
              },
            ],
          },
        },
      });

      const result = await getDailyTimeSeries('AAPL');
      const dates = Object.keys(result['Time Series (Daily)']);

      expect(dates).toHaveLength(1);
      expect(result['Time Series (Daily)'][dates[0]]['4. close']).toBe('253.5');
    });

    test('returns an Error Message when Yahoo reports a chart error (unknown symbol)', async () => {
      getMock.mockResolvedValue({
        data: { chart: { result: null, error: { code: 'Not Found', description: 'No data found, symbol may be delisted' } } },
      });

      const result = await getDailyTimeSeries('NOPE');

      expect(result).toEqual({ 'Error Message': 'No data found, symbol may be delisted' });
    });

    test('returns an Error Message when there are no timestamps', async () => {
      getMock.mockResolvedValue({
        data: { chart: { result: [{ meta: {}, timestamp: [], indicators: { quote: [{}] } }] } },
      });

      const result = await getDailyTimeSeries('AAPL');

      expect(result['Error Message']).toMatch(/No time series data/);
    });

    test('returns a rate-limit Note when Yahoo responds with HTTP 429', async () => {
      getMock.mockRejectedValue({ response: { status: 429 } });

      await expect(getDailyTimeSeries('AAPL')).resolves.toEqual({
        Note: 'Yahoo Finance rate limit reached — try again shortly',
      });
    });

    test('rethrows network failures', async () => {
      getMock.mockRejectedValue(new Error('Network Error'));

      await expect(getDailyTimeSeries('MSFT')).rejects.toThrow('Network Error');
    });
  });
});
