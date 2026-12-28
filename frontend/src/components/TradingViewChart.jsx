import "./TradingViewChart.css";
import { createChart, CandlestickSeries, LineSeries, HistogramSeries } from 'lightweight-charts';
import { useRef, useEffect } from "react";

/**
 * Normalizes a time value to the same representation used by the candle series.
 * The candle series converts business-day strings (e.g. "2024-01-05") to UNIX
 * seconds, so indicator series must use the same encoding or the two will
 * disagree on the horizontal scale and the line will render at the wrong place.
 */
const toSeriesTime = (t) => (typeof t === 'string' ? Math.floor(new Date(t).getTime() / 1000) : t);

const normalizeSeries = (points) =>
    (points || []).map((p) => ({ time: toSeriesTime(p.time), value: p.value }));

function TradingViewChart({ data, indicatorData, selectedIndicator }) {
    const chartContainerRef = useRef(null);
    const chartRef = useRef(null);
    const candleSeriesRef = useRef(null);

    // Track added indicator series for cleanup
    const indicatorSeriesRef = useRef([]);

    // Removes all indicator series and any panes created for them, leaving
    // only the default price pane (index 0) that holds the candlestick series.
    const clearIndicators = () => {
        const chart = chartRef.current;
        if (!chart) {
            indicatorSeriesRef.current = [];
            return;
        }

        indicatorSeriesRef.current.forEach((series) => {
            try { chart.removeSeries(series); }
            catch (err) { console.warn('error removing indicator series', err); }
        });
        indicatorSeriesRef.current = [];

        if (typeof chart.panes === 'function') {
            try {
                const panes = chart.panes();
                for (let i = panes.length - 1; i >= 1; i--) {
                    chart.removePane(i);
                }
            } catch (err) { console.warn('error removing indicator panes', err); }
        }
    };

    // create chart once (mount)
    useEffect(() => {
        if (!chartContainerRef.current) return;
        if (typeof createChart !== 'function') {
            console.error('createChart is not a function. Check lightweight-charts installation/import.');
            return;
        }

        chartRef.current = createChart(chartContainerRef.current, {
            width: chartContainerRef.current.clientWidth || 800,
            height: 400,
            layout: { background: { color: '#ffffff' }, textColor: '#333' },
        });

        // v5 API: addSeries(SeriesConstructor, options)
        try {
            candleSeriesRef.current = chartRef.current.addSeries(CandlestickSeries, {
                upColor: '#26a69a',
                downColor: '#ef5350',
                borderVisible: false,
                wickUpColor: '#26a69a',
                wickDownColor: '#ef5350'
            });
            console.log('created candleSeriesRef via addSeries(CandlestickSeries, ...)', !!candleSeriesRef.current);
        } catch (err) {
            console.error('failed to create candlestick series via addSeries:', err);
        }

        return () => {
            clearIndicators();
            try { if (chartRef.current && typeof chartRef.current.remove === 'function') chartRef.current.remove(); }
            catch (err) { console.warn('error removing chart', err); }
            chartRef.current = null;
            candleSeriesRef.current = null;
        };
    }, []); // mount only

    // update series when data changes and manage indicator series
    useEffect(() => {
        console.log('TradingViewChart received data prop:', data && data.length, 'selectedIndicator:', selectedIndicator);

        // Remove any indicator series/panes from a previous render before rebuilding
        clearIndicators();

        if (!candleSeriesRef.current) {
            console.warn('candleSeriesRef not created yet; cannot setData');
            return;
        }

        if (!data) {
            try { candleSeriesRef.current.setData([]); } catch (e) {}
            return;
        }

        // Convert OHLC data and set candle series
        let candleData;
        if (Array.isArray(data)) {
            candleData = data.map(d => ({
                time: (typeof d.time === 'string') ? Math.floor(new Date(d.time).getTime() / 1000) : d.time,
                open: Number(d.open),
                high: Number(d.high),
                low: Number(d.low),
                close: Number(d.close),
            }));
        } else if (data['Time Series (Daily)']) {
            const alphaVantageData = data['Time Series (Daily)'];
            candleData = Object.keys(alphaVantageData).map(date => {
                const dp = alphaVantageData[date];
                return {
                    time: Math.floor(new Date(date).getTime() / 1000),
                    open: parseFloat(dp['1. open']),
                    high: parseFloat(dp['2. high']),
                    low: parseFloat(dp['3. low']),
                    close: parseFloat(dp['4. close']),
                };
            }).sort((a,b) => a.time - b.time);
        }

        if (candleData) {
            try {
                candleSeriesRef.current.setData(candleData);
                chartRef.current && chartRef.current.timeScale().fitContent();
            } catch (err) {
                console.error('error calling setData on candleSeriesRef', err);
            }
        } else {
            try { candleSeriesRef.current.setData([]); } catch (e) {}
        }

        // Add indicator series based on selectedIndicator.
        // SMA shares the price pane (same units as close price). RSI (0-100) and
        // MACD (small values around zero) get their own panes so their ranges do
        // not distort the price scale or get squashed behind the candles.
        if (chartRef.current) {
            try {
                if (selectedIndicator === "SMA" && indicatorData) {
                    const smaSeries = chartRef.current.addSeries(LineSeries, {
                        color: '#ff6b6b',
                        title: 'SMA',
                        priceLineVisible: false,
                        lastValueVisible: false,
                    });
                    smaSeries.setData(normalizeSeries(indicatorData));
                    indicatorSeriesRef.current.push(smaSeries);
                } else if (selectedIndicator === "RSI" && indicatorData) {
                    const pane = chartRef.current.addPane();
                    const rsiSeries = pane.addSeries(LineSeries, {
                        color: '#4ecdc4',
                        title: 'RSI',
                        priceLineVisible: false,
                        lastValueVisible: false,
                    });
                    rsiSeries.setData(normalizeSeries(indicatorData));
                    indicatorSeriesRef.current.push(rsiSeries);
                } else if (selectedIndicator === "MACD" && indicatorData) {
                    const { macd, signal, histogram } = indicatorData;
                    const pane = chartRef.current.addPane();

                    const macdSeries = pane.addSeries(LineSeries, {
                        color: '#ffe66d',
                        title: 'MACD',
                        priceLineVisible: false,
                        lastValueVisible: false,
                    });
                    macdSeries.setData(normalizeSeries(macd));
                    indicatorSeriesRef.current.push(macdSeries);

                    const signalSeries = pane.addSeries(LineSeries, {
                        color: '#ff8c42',
                        title: 'Signal',
                        priceLineVisible: false,
                        lastValueVisible: false,
                    });
                    signalSeries.setData(normalizeSeries(signal));
                    indicatorSeriesRef.current.push(signalSeries);

                    const histSeries = pane.addSeries(HistogramSeries, {
                        color: '#45b7d1',
                        title: 'Histogram',
                        priceLineVisible: false,
                        lastValueVisible: false,
                    });
                    histSeries.setData(normalizeSeries(histogram));
                    indicatorSeriesRef.current.push(histSeries);
                }
            } catch (err) {
                console.error('error adding indicator series', err);
            }
        }
    }, [data, indicatorData, selectedIndicator]);

    return <div ref={chartContainerRef} className="chart-container" />;
}

export default TradingViewChart;