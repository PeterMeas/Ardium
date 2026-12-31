export default function NewsPage() {
  return (
    <div className="page">
      <header className="page-head">
        <div>
          <p className="eyebrow">Phase 2.2</p>
          <h1 className="page-title">News</h1>
          <p className="page-lede">
            Headlines tied to the symbols you follow, with sentiment tags.
          </p>
        </div>
      </header>

      <div className="placeholder">
        <p className="placeholder-title">Not built yet</p>
        <p className="placeholder-body">
          No news provider is wired up. Yahoo Finance's search endpoint already returns
          related headlines, so that is the likely source.
        </p>
      </div>
    </div>
  );
}