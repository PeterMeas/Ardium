import { useState, useEffect } from "react";
import { searchTickers } from "../services/api";
import "./TickerInput.css";

function TickerInput({ ticker, setTicker, onFetch, indicator, setIndicator, indicators }) {
  const [suggestions, setSuggestions] = useState([]);
  const [showDropdown, setShowDropdown] = useState(false);

  useEffect(() => {
    if (!ticker || ticker.length < 2) {
      setSuggestions([]);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const data = await searchTickers(ticker, controller.signal);
        const results = data.bestMatches || data || [];
        setSuggestions(results.slice(0, 5));
        setShowDropdown(true);
      } catch (err) {
        const cancelled =
          err?.name === 'CanceledError' ||
          err?.name === 'AbortError' ||
          err?.code === 'ERR_CANCELED';
        if (!cancelled) console.error("Search failed", err);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [ticker]);

  const handleSubmit = (e) => {
    e.preventDefault();
    setShowDropdown(false);
    onFetch();
  };

  const handleSelect = (symbol) => {
    setTicker(symbol);
    setShowDropdown(false);
  };

  return (
    <form className="ticker-field" onSubmit={handleSubmit}>
      <label className="field-label" htmlFor="ticker-input">Symbol</label>

      <div className="search-input-wrapper">
        <input
          id="ticker-input"
          value={ticker}
          onChange={(e) => {
            setTicker(e.target.value.toUpperCase());
            setShowDropdown(true);
          }}
          onFocus={() => {
            if (suggestions.length > 0) setShowDropdown(true);
          }}
          onBlur={() => setTimeout(() => setShowDropdown(false), 180)}
          placeholder="AAPL"
          className="input"
          autoComplete="off"
          spellCheck="false"
          aria-autocomplete="list"
          aria-describedby="ticker-hint"
        />

        {showDropdown && suggestions.length > 0 && (
          <ul className="suggestions" role="listbox">
            {suggestions.map((item, idx) => {
              const symbol = item['1. symbol'] || item.symbol || item;
              const name = item['2. name'] || item.name || '';
              return (
                <li key={idx} role="option" aria-selected="false">
                  <button type="button" className="suggestion" onMouseDown={() => handleSelect(symbol)}>
                    <span className="suggestion-symbol">{symbol}</span>
                    {name && <span className="suggestion-name">{name}</span>}
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <label className="field-label field-label--spaced" htmlFor="ticker-indicator">Study</label>

      <div className="field-row">
        <select
          id="ticker-indicator"
          value={indicator}
          onChange={(e) => setIndicator(e.target.value)}
          className="select"
        >
          {indicators.map((ind) => (
            <option key={ind.id ?? ind} value={ind.id ?? ind}>
              {ind.label ?? ind}
            </option>
          ))}
        </select>
        <button type="submit" className="btn">Plot</button>
      </div>

      <p className="field-hint" id="ticker-hint">
        Daily bars. Try AAPL, MSFT, NVDA.
      </p>
    </form>
  );
}

export default TickerInput;