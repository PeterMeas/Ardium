import "./TradingViewChart.css";
import { createChart, CandlestickSeries, LineSeries, HistogramSeries } from 'lightweight-charts';
import { useRef, useEffect } from "react";

function TradingViewChart({ data, indicatorData, selectedIndicator }) {
    const chartContainerRef = useRef(null);
    const chartRef = useRef(null);
    const candleSeriesRef = useRef(null);

    // Track added indicator series for cleanup
    const indicatorSeriesRef = useRef([]);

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
            try { if (chartRef.current && typeof chartRef.current.remove === 'function') chartRef.current.remove(); }
            catch (err) { console.warn('error removing chart', err); }
            chartRef.current = null;
            candleSeriesRef.current = null;
            // clean up indicator series
            indicatorSeriesRef.current.forEach(series => {
                try { if (series && typeof series.remove === 'function') series.remove(); }
                catch (err) { console.warn('error removing indicator series', err); }
            });
            indicatorSeriesRef.current = [];
        };
    }, []); // mount only

    // update series when data changes and manage indicator series
    useEffect(() => {
        console.log('TradingViewChart received data prop:', data && data.length, 'selectedIndicator:', selectedIndicator);

        // Clean up any old indicator series before adding new ones
        indicatorSeriesRef.current.forEach(series => {
            try { if (series && typeof series.remove === 'function') series.remove(); }
            catch (err) { console.warn('error removing old indicator series', err); }
        });
        indicatorSeriesRef.current = [];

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

        // Add indicator series based on selectedIndicator
        if (selectedIndicator && chartRef.current) {
            if (selectedIndicator === "SMA" && indicatorData) {
              const smaSeries = chartRef.current.addSeries(LineSeries, {
                color: '#ff6b6b',
                title: 'SMA'
              });
              smaSeries.setData(indicatorData);
              indicatorSeriesRef.current.push(smaSeries);
            } else if (selectedIndicator === "RSI" && indicatorData) {
              const rsiSeries = chartRef.current.addSeries(LineSeries, {
                color: '#4ecdc4',
                title: 'RSI'
              });
              rsiSeries.setData(indicatorData);
              indicatorSeriesRef.current.push(rsiSeries);
            } else if (selectedIndicator === "MACD" && indicatorData) {
              const { macd, signal, histogram } = indicatorData;
              const macdSeries = chartRef.current.addSeries(LineSeries, {
                color: '#ffe66d',
                title: 'MACD'
              });
              macdSeries.setData(macd);
              indicatorSeriesRef.current.push(macdSeries);
              const signalSeries = chartRef.current.addSeries(LineSeries, {
                color: '#ff8c42',
                title: 'Signal'
              });
              signalSeries.setData(signal);
              indicatorSeriesRef.current.push(signalSeries);
              const histSeries = chartRef.current.addSeries(HistogramSeries, {
                color: '#45b7d1'
              });
              histSeries.setData(histogram);
              indicatorSeriesRef.current.push(histSeries);
            }
        }
    }, [data, indicatorData, selectedIndicator]);

    return <div ref={chartContainerRef} className="chart-container" />;
}

export default TradingViewChart;