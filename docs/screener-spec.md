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
| `peMin` | number | Minimum trailing P/E ratio (omit the parameter for no lower bound) | `15` |
| `peMax` | number | Maximum trailing P/E ratio (omit the parameter for no upper bound) | `30` |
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
 * @property {number} [peMin] - Minimum P/E ratio (omit for unbounded lower bound)
 * @property {number} [peMax] - Maximum P/E ratio (omit for unbounded upper bound)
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
| `peMin` | number | No | Minimum trailing P/E (omit the parameter for no lower bound) |
| `peMax` | number | No | Maximum trailing P/E (omit the parameter for no upper bound) |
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
  - buildScreenerCacheKey(filters) → deterministic string from sorted/serialized params (see 6.5)
  - check cacheService.getCachedScreener(key) [TTL: 60s]
  - If cache miss:
    • Load symbol universe from static metadata (see 6.2)
    • Batch-fetch quotes via Alpha Vantage GLOBAL_QUOTE (new function in alphaVantageService or inline; respect rate limits per 6.3)
    • applyFilters(stocks, filters) → pure function filtering (see 7.1 for missing-data handling)
    • sortStocks(stocks, sort, order) → pure function sorting
    • paginate(stocks, limit, page) → slice (see 7.2 for edge cases)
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
│   ├─ Loading State: render `<p>Loading screener results...</p>` while `state.loading === true`
│   ├─ Error State: render `<p className="error-text">{state.error}</p>` when `state.error` is set
│   └─ Empty State: render `<p className="empty-text">No stocks match the current filters.</p>` when `state.total === 0 && !state.loading && !state.error`
│
├─ Pagination Controls
│   └─ First/Previous/Page Numbers/Next/Last (respects total / limit; hidden when total === 0)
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
 * @param {AbortSignal} [signal] - Optional AbortController signal to cancel in-flight requests when filters change rapidly
 * @returns {Promise<Object>} Payload with stocks array, total, pagination info
 * @throws {Error} If the network request fails or is deliberately aborted
 */
export const fetchScreenerData = async (
  filters = {},
  sort = { field: 'price', order: 'desc' },
  page = 1,
  limit = 50,
  signal
) => {
  // Filter out undefined/null/empty-string values so they are omitted from the
  // query string. URLSearchParams would otherwise serialize them as literal
  // "undefined" / "null" strings, which the backend validator would reject.
  const params = new URLSearchParams();
  const setIfPresent = (key, value) => {
    if (value !== undefined && value !== null && value !== '') {
      params.set(key, String(value));
    }
  };

  setIfPresent('priceMin', filters.priceMin);
  setIfPresent('priceMax', filters.priceMax);
  setIfPresent('volumeMin', filters.volumeMin);
  setIfPresent('marketCapMin', filters.marketCapMin);
  setIfPresent('peMin', filters.peMin);
  setIfPresent('peMax', filters.peMax);
  setIfPresent('sector', filters.sector);
  setIfPresent('industry', filters.industry);

  params.set('sort', sort.field);
  params.set('order', sort.order);
  params.set('page', String(page));
  params.set('limit', String(limit));

  const queryString = params.toString();
  const response = await api.get(`/screener${queryString ? `?${queryString}` : ''}`, { signal });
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
// Loading state shows "Loading screener results..." inline text,
// Error state shows error message with className="error-text",
// Empty state shows "No stocks match the current filters." when total === 0.
// See Section 9 for full UX/Accessibility details.
```
---

## 4. Validation Strategy

The screener route follows the existing `validators.js` middleware pattern. A new `validateScreenerQuery` middleware should be exported from `backend/middleware/validators.js` and chained on the route:

```js
router.get('/', validateScreenerQuery, getScreener);
```

### 4.1 Validation Rules

| Parameter | Rule | Error Message |
|-----------|------|---------------|
| `priceMin`, `priceMax` | Numeric, ≥ 0; if both present, `priceMin ≤ priceMax` | `"priceMin/priceMax must be a non-negative number; priceMin cannot exceed priceMax"` |
| `volumeMin` | Numeric, ≥ 0 | `"volumeMin must be a non-negative number"` |
| `marketCapMin` | Numeric, ≥ 0 | `"marketCapMin must be a non-negative number (USD)"` |
| `peMin`, `peMax` | Numeric, ≥ 0; if both present, `peMin ≤ peMax` | `"peMin/peMax must be non-negative; peMin cannot exceed peMax"` |
| `sector`, `industry` | Non-empty string, ≤ 64 chars, URL-decoded | `"sector/industry must be a non-empty string (max 64 chars)"` |
| `sort` | One of `price`, `changePercent`, `volume` | `"sort must be one of: price, changePercent, volume"` |
| `order` | One of `asc`, `desc` | `"order must be 'asc' or 'desc'"` |
| `page` | Integer, ≥ 1 (default `1`) | `"page must be a positive integer"` |
| `limit` | Integer, 1 ≤ limit ≤ 200 (default `50`) | `"limit must be an integer between 1 and 200"` |

### 4.2 Implementation Notes

- Reject with **HTTP 400** and `{ "error": "<message>" }` on any failure, matching the existing `validateSymbol` convention (`backend/middleware/validators.js`).
- Normalize `sector` / `industry` via `.trim().toLowerCase()` before downstream use, since matching is case-insensitive.
- Cast numeric strings via `Number()`; reject `NaN` results.
- `req.query` values are always strings (or arrays) — coerce carefully to avoid array-typed values from `?param=a&param=b` slipping through.

---

## 5. Error Handling & HTTP Responses

### 5.1 Response Status Codes

| Status | Cause | Response Body |
|--------|-------|---------------|
| `200 OK` | Successful response (including `total === 0` empty results) | Normal payload (Section 2.3) |
| `400 Bad Request` | Invalid query parameters (validator rejection) | `{ "error": "<message>" }` |
| `429 Too Many Requests` | Alpha Vantage rate-limit signal (`Note` / `Information` / `Error Message` propagated) | `{ "error": "<alpha vantage message>" }` |
| `500 Internal Server Error` | Unexpected exception, missing `ALPHA_VANTAGE_KEY`, or upstream fetch failure | `{ "error": "Error fetching screener data" }` (via `errorHandler`) |

### 5.2 Alpha Vantage Error Propagation

`alphaVantageService.js` responses may include `Note` (rate limit), `Information` (premium endpoint notice), or `Error Message` (bad symbol). The controller must forward these verbatim as **HTTP 429**, matching the existing `searchStock` / `getStockData` pattern in `stockController.js`. Do **not** swallow these into a generic 500 — the frontend surfaces them with the actual message.

### 5.3 Frontend Error UX

- Display the `error` field from the 400/429 response body in `<p className="error-text">`, matching `ChartsPage.jsx`'s pattern.
- For 500 responses, show a fallback `"Unable to load screener results. Please try again."`.
- Reset the `error` field on every new request (set `null` at the start of `applyFilters`) so a stale error from a previous request doesn't persist after a successful retry.

---

## 6. Rate Limiting & Performance

### 6.1 Alpha Vantage Free-Tier Constraints

The free tier permits **5 requests/minute** and **~500 requests/day**. A naive batch fetch of one `GLOBAL_QUOTE` per symbol in the universe will hit the rate limit almost immediately.

### 6.2 Symbol Universe Sourcing

Without a pre-populated symbol→metadata table, sector/industry filtering cannot work because `GLOBAL_QUOTE` does not return sector data. Two viable strategies:

1. **Static universe file**: A new `backend/data/symbols.js` exporting `[{ symbol, name, sector, industry }, ...]` for a curated set (~50–200 large-cap tickers). Static lookups avoid per-symbol Alpha Vantage calls for sector metadata. Quotes are still fetched live and cached.
2. **Alpha Vantage `LISTING_STATUS`**: Single call returns the full ticker list. Cached aggressively (TTL: 24h) since the set is static. Sector/industry would still need a separate metadata source.

For Phase 2.1, **strategy #1** is recommended: bounded universe, deterministic sector metadata, and the per-symbol quote calls are bounded by universe size × cache TTL. The screener service holds this list in memory; cache quotes for 60s as specified.

### 6.3 Batch Fetch Strategy

- Fetch quotes **sequentially with a small delay** (e.g., 250 ms between calls) when the cache misses across many symbols. This stays within the 5-req/min free tier.
- Alternatively, **cache-first with parallelism**: parallelize fetches but only for symbols not already in cache, and let the existing 60s TTL absorb repeated identical queries.
- Both strategies benefit from the cache: most filter changes reuse cached quotes for unchanged symbols.

### 6.4 Frontend Debouncing

- **Debounce filter changes by 300 ms** before firing `applyFilters`, so dragging a price slider doesn't spam requests.
- Use an **`AbortController`** in `ScreenerPage` so a new request cancels the previous in-flight one. `fetchScreenerData` accepts an optional `signal` parameter (see Section 3.2).
- Reset to `page = 1` whenever any filter changes, so the user always sees the first page of the new result set.

### 6.5 Cache Key Design

The cache key is a deterministic, sorted, serialized representation of the filter/sort/pagination tuple:

```
"priceMin=10|priceMax=200|volumeMin=1000000|marketCapMin=1000000000|sector=technology|industry=software|sort=price|order=desc|page=1|limit=50"
```

- Sort the filter keys alphabetically before joining.
- Omit undefined/null/empty-string fields.
- Lowercase `sector` / `industry` for case-insensitive key equivalence.

---

## 7. Edge Cases & Data Quality

### 7.1 Missing or Null Data Fields

Alpha Vantage frequently returns `null` for `peRatio` (unprofitable companies), and `"-"` or empty strings for missing values. The screener service must:

- Treat `null`, `undefined`, `""`, and `"-"` as "missing" — exclude the stock from `peMin`/`peMax` results when the user is filtering on P/E (a stock with no P/E cannot satisfy "P/E between X and Y").
- Render missing `peRatio` as `"N/A"` in the table, not as `0` or `"-"`.

### 7.2 Pagination Edge Cases

| Case | Behavior |
|------|----------|
| `page > ceil(total / limit)` | Return `{ stocks: [], total, ... }` with HTTP 200 (not 404). The frontend shows the empty state. |
| `total === 0` | Return `{ stocks: [], total: 0, limit, offset: 0, sort, order }`. Hide pagination controls. |
| `limit = 0` or negative | Rejected by validator (400). |
| `page = 0` or negative | Rejected by validator (400). |

### 7.3 Sector/Industry Filtering Without a Match

If a user selects a sector that has no symbols in the current universe, return `total: 0` with an empty `stocks` array. The frontend's empty state explains "No stocks match the current filters." and offers a "Clear filters" button.

### 7.4 Empty Symbol Universe

If the static universe is empty (misconfiguration), `getScreenerData` should return `{ stocks: [], total: 0, ... }` with a logged warning — not crash.

---

## 8. Testing Strategy

### 8.1 Backend Unit Tests (Jest)

Add `backend/services/screenerService.test.js` following the patterns in `alphaVantageService.test.js` and `cacheService.test.js`:

| Test | Coverage |
|------|----------|
| `applyFilters` with empty filters | Returns full universe |
| `applyFilters` with `priceMin` / `priceMax` | Boundary inclusion, inclusive/exclusive |
| `applyFilters` with `sector` (case-insensitive) | Lowercased match |
| `applyFilters` with null `peRatio` | Excluded from P/E-constrained queries |
| `sortStocks` by each field × each direction | Stable ordering, default direction |
| `paginate` | Offset/limit arithmetic, last page partial |
| `buildScreenerCacheKey` | Deterministic across equivalent key orders |
| Cache hit/miss path | TTL respected, stale entries re-fetched |

### 8.2 Backend Integration Tests (Jest + supertest)

Add `backend/controllers/screenerController.test.js`:

- `GET /api/screener` with valid params → 200, payload shape.
- Invalid `limit` → 400 with error message.
- Alpha Vantage mock returns `Note` → 429 with upstream message.
- Cache hit returns immediately without calling Alpha Vantage.

### 8.3 Frontend Component Tests

Add `frontend/src/pages/ScreenerPage.test.jsx` (React Testing Library):

- Renders empty state when total is 0.
- Renders error state when error is set.
- Clicking a row calls `navigate('/stock/<symbol>')`.
- Filter changes reset to page 1.

---

## 9. UX & Accessibility

### 9.1 Loading, Empty, and Error Messaging

- **Loading**: `<p>Loading screener results...</p>` — visible during the first request and after any filter change. Inline, not a full-page overlay, to match the existing `ChartsPage` pattern.
- **Empty**: `<p className="empty-text">No stocks match the current filters.</p>` when `total === 0`. Pair with a "Clear filters" button that resets state.
- **Error**: `<p className="error-text">{state.error}</p>`. Reset on next request.

### 9.2 Keyboard Navigation

- All filter inputs are reachable via `Tab` in DOM order: priceMin → priceMax → volumeMin → marketCapMin → peMin → peMax → sector → industry → sort → order → "Apply" / table.
- Table rows are focusable (`tabIndex={0}`) and activatable via `Enter`, in addition to click navigation.
- Pagination controls are real `<button>` elements with `aria-label` attributes (`"Previous page"`, `"Next page"`, `"Page 3"`).

### 9.3 Focus Management

After a pagination change, move focus to the first table row so screen reader and keyboard users land in the new content area.

### 9.4 ARIA

- The `<table>` has `aria-label="Screener results"`.
- Loading state uses `aria-live="polite"` on a visually hidden status region, so screen readers announce "Loading screener results" without disrupting the current announcement.
- Filter inputs have associated `<label>` elements (no placeholder-as-label).

### 9.5 Visual Feedback

- Disable the "Apply" button (or trigger debounced re-fetch on `onChange`) and show a subtle progress indicator while a request is in flight, so the user knows the system is working.
- Highlight the active sort column with a directional indicator (↑ / ↓) in the table header.

---

## Summary of Integration Points

| Layer | Integration Detail |
|-------|-------------------|
| **Frontend service** | `fetchScreenerData(filters, sort, page, limit, signal)` in `api.js` → `GET /api/screener?...` (Section 3.2) |
| **Frontend routing** | `<Route path="/screener">` already in `App.jsx`; nav link in `Navigation.jsx` (Section 3.3) |
| **Backend route** | `backend/routes/screenerRoutes.js` (new) mounted at `/api/screener` in `backend/index.js` (Section 2.1) |
| **Backend validator** | `validateScreenerQuery` middleware in `backend/middleware/validators.js` (Section 4) |
| **Backend controller** | `screenerController.getScreener()` validates params, delegates to service, propagates Alpha Vantage errors as 429 (Section 5) |
| **Backend service** | `screenerService.getScreenerData(filters)` — filtering, sorting, pagination, caching; reads from a static symbol universe (Sections 2.4, 6.2, 7) |
| **Caching** | `cacheService.getCachedScreener(key)` / `setCachedScreener(key, data, ttl)` (extend existing module; TTL 60s; deterministic key per Section 6.5) |
| **Alpha Vantage** | Reuse existing `alphaVantageService.js` patterns; add `GLOBAL_QUOTE` batch fetch for symbol universe quotes; respect free-tier rate limits (Section 6) |
| **Frontend UX** | Loading, empty, and error states match `ChartsPage` patterns; keyboard nav + ARIA per Section 9 |
| **Testing** | Backend Jest unit + integration tests; frontend React Testing Library tests (Section 8) |
| **Filter state** | JS object shape (Section 1.3) serialized to query params; React state in `ScreenerPage` mirrors this shape |

---

## Out of Scope (Phase 2.1)

These items are **not** part of the Phase 2.1 screener and should not be implemented in this milestone:

- **Save / export results** (CSV download, persisted saved screens) — README roadmap item.
- **Server-side persistence** of filter presets or saved screens (no DB yet).
- **Real-time price streaming** (WebSocket / SSE).
- **Heatmap visualization** of sector performance (Phase 3.3).
- **Comparison view** for selecting multiple stocks (Phase 3.3).
- **Fundamental data beyond P/E** (e.g., EPS, dividend yield, beta) — deferred to a later phase.