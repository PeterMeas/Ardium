# Ardium? - Advanced Stock Analysis Project

## Project Overview

Hi, my name is Peter and welcome to my project!
I'm a CS major with a strong interest in finance, stocks, and full stack development.
This is sort of a passion project to me, in which I plan to combine both passions: tech & markets. I aim to build a modern, full-stack stock analysis platform built with React, Node.js, and TradingView charts, with later integration with Python and Flask for machine learning models. I want to see how far I can push myself to create this financial application with AI-powered predictions, real-time data, and comprehensive market analysis tools.

## Current Status:

- **Frontend**: React 19 + Vite, Client-side routing (`react-router-dom`), professional TradingView candlestick charts
- **Backend**: Node.js/Express API with service-layer architecture (SOLID principles)
- **UI/UX**: Clean, minimal navigation with dark/light theme support, dedicated feature pages
- **Architecture**: Refactored with service abstraction, unit tests (9 passing)
- **Testing**: Jest test suite for backend services and cache utility
- **Dev Experience**: Vite dev server (~1s start, <100ms hot reload)

## Session Summary (Latest Updates)

### Added
- **Client-Side Routing**: Integrated `react-router-dom` to support independent navigation paths.
- **Dedicated Frontend Pages**: Implemented placeholder pages for `ScreenerPage`, `NewsPage`, and `WatchlistPage`.
- **API Service Abstraction**: Added `/services/api.js` frontend client to route all network calls exclusively to the local Express backend instead of direct Alpha Vantage API calls.
- **JSDoc Generation**: Automatically added Docstrings and JSDocs to the newly abstracted functions in `api.js` and `ChartsPage.jsx`.

### Changed
- **Component Architecture**: Abstracted the complex charting state from `App.jsx` into the dedicated `ChartsPage.jsx`.
- **Navigation Engine**: Extracted link routing state from `App.jsx` and created a modular `Navigation.jsx` component.
- **Styling Segregation**: Removed inline styling from `TickerInput.jsx` and bundled them neatly inside `TickerInput.css`.

### Fixed
- **Race conditions**: Solved race condition issues in the dynamic autocompletion using `AbortController` in `TickerInput.jsx` to natively cancel stale HTTP fetches.
- **Blocking Threads**: Replaced legacy synchronous blocking `window.alert()` inside frontend fetch failures with modern inline React errors (`setFetchError`).
- **Hardcoded Infrastructure**: Standardized environment variables across the frontend (`VITE_API_URL`) leveraging `import.meta.env` with sensible localhost fallbacks.

## ![App screenshot](docs/images/screenshot.png)

## Development Roadmap

### **Phase 1: Foundation & Core Features** ✅ (In Progress)

#### **1.1 Complete Basic UI**

- [x] Implement navigation state management (active page tracking)
- [x] Add click handlers for navigation buttons
- [x] Create placeholder pages for Screener, News, Watchlist
- [~] Polish existing chart functionality
- [~] Responsive design

#### **1.2 Real Data Integration**

- [x] Replace mock data with real stock API (Alpha Vantage)
- [x] Convert backend data format to proper OHLC for TradingView
- [x] Add error handling for API failures
- [x] Implement data caching to reduce API calls
- [x] Add loading states and spinners
- [x] Add dynamic suggestions in search bar for tickers

#### **1.3 Code Quality & Architecture**

- [x] Refactor backend to service layer (SOLID principles)
- [x] Extract Alpha Vantage API calls to dedicated service
- [x] Implement dependency inversion (routes → services)
- [x] Add Jest unit tests (9 tests, 100% passing)
- [x] Test alphaVantageService (search, daily time series, defaults)
- [x] Test SimpleCache (get/set, TTL, LRU eviction, stats)
- [x] Migrate frontend from CRA to Vite (10x faster dev)
- [~] Continue refactoring (controllers, middleware, validators)

#### **1.4 Enhanced Chart Features**

- [ ] Add more technical indicators (RSI, MACD, Bollinger Bands)
- [ ] Implement timeframe selection
- [ ] Add volume chart below price chart
- [ ] Chart zoom and pan functionality
- [ ] Export chart as image feature

---

### **Phase 2: Core Pages & Functionality**

#### **2.1 Stock Screener Page**

- [ ] Build filtering system (price range, volume, market cap, P/E ratio)
- [ ] Add sector/industry filtering
- [ ] Implement sorting functionality (price, change %, volume)
- [ ] Create results table with clickable stocks
- [ ] Add "View Chart" functionality from screener results
- [ ] Save/export screener results

#### **2.2 Market News Page**

- [ ] Integrate financial news API (NewsAPI, Alpha Vantage News)
- [ ] Add news categories (Earnings, Market, Crypto, Sector-specific)
- [ ] Implement news search functionality
- [ ] Add news sentiment indicators
- [ ] Link news articles to relevant stock charts
- [ ] News updates

#### **2.3 Watchlist Page**

- [ ] Implement persistent storage (localStorage initially)
- [ ] Add/remove stocks functionality
- [ ] Real-time price updates for watchlist items
- [ ] Price change alerts/notifications
- [ ] Watchlist organization (folders/categories)
- [ ] Export watchlist functionality

---

### **Phase 3: Advanced Features & Backend Enhancement**

#### **3.1 Portfolio Tracker** ?

- [ ] Add positions tracking (buy/sell transactions)
- [ ] Calculate P&L (profit and loss)
- [ ] Portfolio performance charts
- [ ] Dividend tracking
- [ ] Tax reporting features
- [ ] Risk analysis and allocation charts

#### **3.2 Economic Calendar**

- [ ] Integrate economic events API
- [ ] Earnings dates and announcements
- [ ] Fed meetings, GDP releases, etc.
- [ ] Impact level indicators (High/Medium/Low)
- [ ] Calendar filtering and search
- [ ] Event notifications/reminders

#### **3.3 Advanced Charts**

- [ ] Heatmaps for sector performance
- [ ] Comparison charts (multiple stocks)
- [ ] Drawing tools (trend lines, support/resistance)
- [ ] Chart annotations and notes
- [ ] Custom chart layouts and saved templates

---

### **Phase 4: Python ML Integration**

#### **4.1 ML Infrastructure Setup**

- [ ] Create Python Flask/FastAPI microservice
- [ ] Set up Docker containers for Python service
- [ ] Implement communication between Node.js and Python services
- [ ] Database setup for storing ML models and predictions
- [ ] Model training pipeline infrastructure

#### **4.2 LSTM Stock Prediction**

- [ ] Build LSTM model using TensorFlow/PyTorch
- [ ] Integrate yfinance for historical data collection
- [ ] Create prediction API endpoints
- [ ] Display predictions on TradingView charts
- [ ] Add confidence intervals and accuracy metrics
- [ ] Model retraining automation
- [ ] Add further models

---

### **Phase 5: Production & Deployment**

---

## Tech Stack

### **Frontend**

- **React 19.1.1** - UI framework
- **Vite 5.x** - Build tool & dev server (instant HMR)
- **TradingView Lightweight Charts** - Professional financial charts
- **CSS3** - Styling with dark/light theme support

### **Backend**

- **Node.js/Express** - API server
- **Yahoo Finance** - Daily OHLCV and symbol search via public JSON endpoints (no API key)
- **Axios** - HTTP client
- **Custom caching layer** - In-memory LRU cache with TTL
- **Jest** - Unit testing framework (33 tests passing)
- **CORS** - Cross-origin resource sharing

### **Backend (Future)**

- **PostgreSQL/MongoDB** - Database for user data and market data
- **Redis** - Caching and session management
- **WebSocket** - Real-time data streaming

### **AI/ML Stack (Future)**

- **Python** - ML service backend
- **TensorFlow/PyTorch** - Deep learning frameworks
- **pandas/numpy** - Data manipulation
- **scikit-learn** - Traditional ML algorithms
- **yfinance** - Stock data collection

### **DevOps (Future)**

- **Docker** - Containerization
- **AWS/Azure** - Cloud hosting
- **GitHub Actions** - CI/CD

---

**Last Updated**: November 27, 2025  
**Current Phase**: Phase 1 - Foundation & Core Features (refactoring in progress)  
**Next Milestone**: Complete SOLID refactoring (controllers, middleware) & enhance chart features
