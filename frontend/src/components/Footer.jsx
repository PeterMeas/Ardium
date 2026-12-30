function Footer() {
  return (
    <footer className="footer">
      <div className="footer-inner">
        <span>Ardium — equity research workspace</span>
        <span>
          Charts by{' '}
          <a href="https://www.tradingview.com/lightweight-charts/" target="_blank" rel="noopener noreferrer">
            TradingView Lightweight Charts
          </a>
          {' · '}Prices by{' '}
          <a href="https://www.alphavantage.co/" target="_blank" rel="noopener noreferrer">
            Alpha Vantage
          </a>
          {' · '}Delayed data, not investment advice
        </span>
      </div>
    </footer>
  );
}

export default Footer;