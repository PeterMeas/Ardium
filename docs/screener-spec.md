# Phase 2.1 Stock Screener Design Specification

## Overview

This specification defines the **Stock Screener** page for the Ardium platform (Phase 2.1). It covers the filtering model, backend API contracts, and React component structure, integrating with the existing Alpha Vantage data layer and in-memory cache service.

---

## 1. Filtering Model

### 1.1 Supported Filter Criteria

| Criterion | Type | Description | Example |
|-----------|------|-------------|---------|
| `priceMin` | number | Minimum stock price (USD) | `10` |
| `priceMax` | number | Maximum stock price (USD) | `200` |
| `volumeMin` | number | Minimum average daily volume (shares) | `1000000` |
| `marketCapMin` | number | Minimum market capitalization (USD) | `1000000000` ($1B) |
| `peMin` | number | Minimum trailing P/E ratio (use `null` for unbounded) | `15` |
| `peMax` | number | Maximum trailing P/E ratio (use `null` for unbounded) | `30` |
| `sector` | string | Sector filter (case-insensitive match against stored metadata) | `"Technology"` |
| `industry` | string | Industry filter (case-insensitive match against stored metadata) | `"Software"` |

### 1.2 Sorting

| Field | Description | Direction |
|-------|-------------|-----------|
| `price` | Current price | `asc` \| `desc` (default: `desc`) |
| `changePercent` | Percent change | `asc` \| `desc` (default: `desc`) |
| `volume` | Average daily volume | `asc` \| `desc` (default: `desc`) |

### 1.3 Filter State Shape in JS

Filter state is represented as a plain JavaScript object that gets serialized into URL query parameters. The shape is defined here for type safety and serialization consistency:

```js
/**
 * @typedef {Object} ScreenerFilter
 * @property {number} [priceMin] - Minimum price filter
 * @property {number} [priceMax] - Maximum price filter
 * @property {number} [volumeMin] - Minimum volume filter
 * @property {number} [marketCapMin] - Minimum market cap filter (USD)
 * @property {number} [peMin] - Minimum P/E ratio (null = unbounded)
 * @property {number} [peMax] - Maximum P/E ratio (null = unbounded)
 * @property {string} [sector] - Sector filter (case-insensitive)
 * @property {string} [industry] - Industry filter (case-insensitive)
*/

/**
 * @typedef {Object} ScreenerSort
 * @property {'price'|'changePercent'|'volume'} field - Sort field
 * @property {'asc'|'desc'} order - Sort direction
*/

/**
 * @typedef {Object} ScreenerState
 * @property {ScreenerFilter} filters - Applied filter criteria
 * @property {ScreenerSort} sort - Current sorting configuration
 * @property {number} page - Current page number (1-indexed)
 * @property {number} limit - Items per page (max 200)
*/
```

**Filter state serialization to query parameters** (frontend `api.js` helper):

```js
/**
 * Serializes a ScreenerFilter object into a URL query string.
 * @param {ScreenerFilter} filter - Filter object (undefined values omitted)
 * @returns {string} URL query string (leading ? included)
 */
function serializeFilter(filter) {
  const params = [];
  if (filter.priceMin !== undefined) params.push(`priceMin=${filter.priceMin}`);
  if (filter.priceMax !== undefined) params.push(`priceMax=${filter.priceMax}`);
  if (filter.volumeMin !== undefined) params.push(`volumeMin=${filter.volumeMin}`);
  if (filter.marketCapMin !== undefined) params.push(`marketCapMin=${filter.marketCapMin}`);
  if (filter.peMin !== undefined) params.push(`peMin=${filter.peMin}`);
  if (filter.peMax !== undefined) params.push(`peMax=${filter.peMax}`);
  if (filter.sector) params.push(`sector=${filter.sector}`);
  if (filter.industry) params.push(`industry=${filter.industry}`);
  return params.length ? `?${params.join('&')}` : '';
}
```

---

## 2. Backend API Contracts

### 2.1 Proposed Route

- **Endpoint**: `GET /api/screener`
- **Route file**: `backend/routes/screenerRoutes.js` *(new file)*
- **Mount point**: `backend/index.js` line: `app.use('/api', screenerRoutes)` *(integrates with existing `/api` prefix)*
- **Existing convention reference**: `backend/routes/stockRoutes.js` follows the pattern `router.get('/path', handler)` with optional middleware.

### 2.2 Query Parameters

| Parameter | Type | Required | Description |
|-----------|------|----------|-------------|
| `priceMin` | number | No | Minimum price (inclusive) |
| `priceMax` | number | No | Maximum price (inclusive) |
| `volumeMin` | number | No | Minimum average daily volume |
| `marketCapMin` | number | No | Minimum market cap (USD, inclusive) |
| `peMin` | number | No | Minimum trailing P/E (use `null` for no lower bound) |
| `peMax` | number | No | Maximum trailing P/E (use `null` for no upper bound) |
| `sector` | string | No | Sector filter (case-insensitive) |
| `industry` | string | No | Industry filter (case-insensitive) |
| `sort` | `'price' \| 'changePercent' \| 'volume'` | No | Sort field (default: `price`) |
| `order` | `'asc' \| 'desc'` | No | Sort direction (default: `desc`) |
| `limit` | number | No | Items per page (default: `50`, max: `200`) |
| `page` | number | No | Page number (default: `1`) |

### 2.3 Response Payload Shape

```json
{
  "stocks": [
    {
      "symbol": "AAPL",
      "name": "Apple Inc.",
      "sector": "Technology",
      "industry": "Consumer Electronics",
      "price": 195.65,
      "change": 1.23,
      "changePercent": 0.63,
      "volume": 98765432,
      "marketCap": 3000000000000,
      "peRatio": 32.4
    }
  ],
  "total": 123,
  "limit": 50,
  "offset": 0,
  "sort": "price",
  "order": "desc"
}
```

- `stocks`: Array of screener result objects (see column definitions below)
- `total`: Total number of stocks matching all filters (across all pages)
- `limit`: Page size (respects the `limit` query param, capped at 200)
- `offset`: `(page - 1) * limit`
- `sort`/`order`: Echoed back for UI state persistence

### 2.4 SOLID Architecture Integration

The endpoint follows the existing **routes → controllers → services** pattern, with caching via `backend/utils/cacheService.js`:

```
GET /api/screener
  ↓ (backend/routes/screenerRoutes.js)
screenerController.getScreener()
  ↓ (backend/controllers/screenerController.js)
  - Validates query parameters
  - Calls screenerService.getScreenerData(filters)
  - Returns formatted JSON response
  ↓ (backend/services/screenerService.js)
  - buildScreenerCacheKey(filters) → deterministic string from sorted/serialized params
  - check cacheService.getCachedScreener(key) [TTL: 60s]
  - If cache miss:
    • Fetch symbol universe (static list in screenerService)
    • Batch-fetch quotes via Alpha Vantage GLOBAL_QUOTE (new function in alphaVantageService or inline)
    • applyFilters(stocks, filters) → pure function filtering
    • sortStocks(stocks, sort, order) → pure function sorting
    • paginate(stocks, limit, page) → slice
    • setCachedScreener(key, data, ttl) via cacheService
  - Return paginated, filtered, sorted result
  ↓
  Response payload (see 2.3)
```

**Reference existing conventions**:

- `stockRoutes.js` registers routes: `router.get('/search/:symbol', validateSymbol, searchStock)` → `stockController.searchStock` → checks `cacheService.getCachedSearch` → if miss calls `alphaVantageService.searchSymbol` → caches via `cacheService.setCachedSearch` (TTL: 60s = `60 * 1000`)
- `stockController.js` pattern: check cache → if miss → fetch from Alpha Vantage → cache → return. Error handling for `Note`/`Error Message` from Alpha Vantage response.
- `cacheService.js` provides `getCachedSearch(key)`, `setCachedSearch(key, data, ttl)`, `getStats()`, `clear()`. The screener will add analogous `getCachedScreener` / `setCachedScreener` functions (or extend the module; the spec documents the intent, actual module modification would be done by the implementer).

**Cache key design**: Deterministic string built from serialized, sorted query parameters (e.g., `"priceMin=10|priceMax=200|volumeMin=1000000|sort=price|order=desc|page=1"`). This ensures identical filter configurations hit the same cache entry.

---

## 3. React Component Tree

### 3.1 ScreenerPage Breakdown

```
ScreenerPage (page-level container)
│
├─ FilterPanel
│   ├─ Price Range Slider / Inputs
│   │   ├─ priceMin input (number)
│   │   └─ priceMax input (number)
│   ├─ Volume Input
│   │   └─ volumeMin input (number)
│   ├─ Market Cap Input
│   │   └─ marketCapMin input (number)
│   ├─ P/E Ratio Inputs
│   │   ├─ peMin input (number)
│   │   └─ peMax input (number)
│   ├─ Sector Select
│   │   └─ <select> with predefined sectors (dynamically populated or static)
│   ├─ Industry Select
│   │   └─ <select> with predefined industries
│   └─ Sorting Controls
│       ├─ <select> for sort field (price / change % / volume)
│       └─ <select> for sort order (asc / desc)
│
├─ ResultsTable
│   │
│   ├─ Table Header: Symbol, Name, Sector, Price, Change %, Volume, Market Cap, P/E
│   │
│   ├─ Table Body: <StockRow> (each row clickable → navigate to /stock/{symbol})
│   │   ├─ symbol
│   │   ├─ name
│   │   ├─ sector
│   │   ├─ price (formatted $x,xxx.xx)
│   │   ├─ change ({+/-}xx.xx%)
│   │   ├─ volume (formatted K/M/B)
│   │   ├─ marketCap (formatted B/T)
│   │   └─ peRatio (xx.x or N/A)
│   │
│   └─ Empty State: "No stocks match the current filters."
│
├─ Pagination Controls
│   └─ First/Previous/Page Numbers/Next/Last (respects total / limit)
│
└─ Loading / Error / Empty States
    ├─ Loading:Spinner overlay with "Loading screener results..."
    ├─ Error: inline error message below header
    └─ Empty: message when total === 0
```

### 3.2 Frontend Service Call

Add to `frontend/src/services/api.js` **(new function, consistent with existing pattern)**:

```js
/**
 * Fetches screener results from the backend API with the given filter state.
 * The backend handles Alpha Vantage data retrieval, caching, filtering, and sorting.
 * 
 * @param {Object} filters - ScreenerFilter object (priceMin, priceMax, volumeMin, marketCapMin, peMin, peMax, sector, industry)
 * @param {Object} sort - ScreenerSort object (field, order)
 * @param {number} page - Page number (default: 1)
 * @param {number} limit - Items per page (default: 50)
 * @returns {Promise<Object>} Payload with stocks array, total, pagination info
 * @throws {Error} If the network request fails
 */
export const fetchScreenerData = async (filters = {}, sort = { field: 'price', order: 'desc' }, page = 1, limit = 50) => {
  const params = new URLSearchParams({
    priceMin: filters.priceMin,
    priceMax: filters.priceMax,
    volumeMin: filters.volumeMin,
    marketCapMin: filters.marketCapMin,
    peMin: filters.peMin,
    peMax: filters.peMax,
    sector: filters.sector,
    industry: filters.industry,
    sort: sort.field,
    order: sort.order,
    page: page.toString(),
    limit: limit.toString()
  });
  
  const response = await api.get(`/screener?${params.toString()}`);
  return response.data;
};

export default api;
```

**Notes**:
- The `api` instance already points to `http://localhost:8000/api` (via `import.meta.env.VITE_API_URL`), so the route will be resolved to `GET /api/screener?...`
- `fetchStockData` and `searchTickers` patterns are followed (axios get, return `response.data`)
- Filter serialization could also use the `serializeFilter` helper from the spec's JS shape section, but direct `URLSearchParams` is shown for simplicity.

### 3.3 Routing from App.jsx

- **Already configured**: In `frontend/src/App.jsx` line 32:
  ```jsx
  <Route path="/screener" element={<ScreenerPage />} />
  ```
- **Navigation**: In `frontend/src/components/Navigation.jsx` line 7:
  ```jsx
  <NavLink to="/screener">Screener</NavLink>
  ```
- **No route changes needed** — the `/screener` path is already registered and linked in the navigation.

### 3.4 ScreenerPage Component Implementation Pattern

Following the conventions of `ChartsPage.jsx`:

```jsx
import { useState } from 'react';
import { fetchScreenerData } from '../services/api';

// Initial state shape matches ScreenerState typedef
const [state, setState] = useState({
  filters: { /* initial empty filters */ },
  sort: { field: 'price', order: 'desc' },
  page: 1,
  limit: 50,
  stocks: [],
  loading: false,
  error: null
});

const applyFilters = async () => {
  setState(prev => ({ ...prev, loading: true, error: null }));
  try {
    const data = await fetchScreenerData(
      state.filters,
      state.sort,
      state.page,
      state.limit
    );
    setState({
      ...state,
      stocks: data.stocks,
      total: data.total,
      loading: false
    });
  } catch (err) {
    console.error('Screener fetch error:', err);
    setState(prev => ({ ...prev, error: err.message, loading: false }));
  }
};

// UI: FilterPanel on left, ResultsTable on right, pagination below
// Loading state shows spinner, error state shows error message,
// empty state shows "No stocks match the current filters." when total === 0
```

---

## Summary of Integration Points

| Layer | Integration Detail |
|-------|-------------------|
| **Frontend service** | `fetchScreenerData(filters, sort, page, limit)` in `api.js` → `GET /api/screener?...` |
| **Frontend routing** | `<Route path="/screener">` already in `App.jsx`; nav link in `Navigation.jsx` |
| **Backend route** | `backend/routes/screenerRoutes.js` (new) mounted at `/api/screener` in `backend/index.js` |
| **Backend controller** | `screenerController.getScreener()` validates params, delegates to service |
| **Backend service** | `screenerService.getScreenerData(filters)` — filtering, sorting, pagination, caching |
| **Caching** | `cacheService.getCachedScreener(key)` / `setCachedScreener(key, data, ttl)` (extend existing module; TTL 60s) |
| **Alpha Vantage** | Reuse existing `alphaVantageService.js` patterns; add `GLOBAL_QUOTE` batch fetch for symbol universe quotes |
| **Filter state** | JS object shape (see 1.3) serialized to query params; React state in `ScreenerPage` mirrors this shape |