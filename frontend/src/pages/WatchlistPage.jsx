export default function WatchlistPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Phase 2.3</p>
          <h1 className="page-title">Watchlist</h1>
          <p className="page-lede">
            A standing set of symbols with last price, day change and a sparkline.
          </p>
        </div>
      </header>

      <div className="placeholder">
        <p className="placeholder-title">Not built yet</p>
        <p className="placeholder-body">
          Needs persistence (local storage or an account) before quotes are worth
          polling.
        </p>
      </div>
    </div>
  );
}