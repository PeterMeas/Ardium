export default function ScreenerPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Phase 2.1</p>
          <h1 className="page-title">Screener</h1>
          <p className="page-lede">
            Filter the universe by price, volume, market cap and multiple, then sort
            the survivors.
          </p>
        </div>
      </header>

      <div className="placeholder">
        <p className="placeholder-title">Not built yet</p>
        <p className="placeholder-body">
          Spec is written in <code>docs/screener-spec.md</code>. The route, controller
          and filter panel still need to land.
        </p>
      </div>
    </div>
  );
}