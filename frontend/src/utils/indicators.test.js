import { describe, it, expect } from 'vitest';
import { SMA, EMA, RSI, MACD } from './indicators.js';

// Build bars from a list of closes; timestamps are arbitrary epoch seconds.
const bars = (closes) => closes.map((close, i) => ({ time: 1000 + i, close }));

const rising = (n, start = 10) => bars(Array.from({ length: n }, (_, i) => start + i));
const falling = (n, start = 40) => bars(Array.from({ length: n }, (_, i) => start - i));

describe('SMA', () => {
  it('averages the trailing window', () => {
    // closes 1..6 with period 3 -> 2, 3, 4, 5
    expect(SMA(bars([1, 2, 3, 4, 5, 6]), 3).map((p) => p.value)).toEqual([2, 3, 4, 5]);
  });

  it('starts at the first bar with a full window', () => {
    expect(SMA(rising(10), 4)[0].time).toBe(1003);
  });

  it('returns null when there is not enough history', () => {
    expect(SMA(bars([1, 2]), 20)).toBeNull();
    expect(SMA(null, 20)).toBeNull();
  });
});

describe('EMA', () => {
  it('seeds with the SMA of the first window', () => {
    const ema = EMA(bars([1, 2, 3, 4]), 3);
    expect(ema[0].value).toBeCloseTo(2);
    expect(ema[0].time).toBe(1002);
  });

  it('applies the 2/(n+1) smoothing factor', () => {
    const ema = EMA(bars([1, 2, 3, 4, 5]), 3);
    // k = 0.5 -> prev 2, next close 4 => 4*0.5 + 2*0.5 = 3
    expect(ema[1].value).toBeCloseTo(3);
  });
});

describe('RSI', () => {
  it('is 100 when price only rises', () => {
    expect(RSI(rising(20), 14).every((p) => p.value === 100)).toBe(true);
  });

  it('is 0 when price only falls', () => {
    expect(RSI(falling(20), 14).every((p) => p.value === 0)).toBe(true);
  });

  it('seeds at 50 when the first window has equal gains and losses', () => {
    // Alternating +1 / -1 closes: the 14-change seed window has 7 gains and
    // 7 losses, so the first RSI reading is exactly the midpoint. Later bars
    // drift off 50 by design — Wilder smoothing weights the newest bar — so
    // this asserts the seed only.
    const closes = Array.from({ length: 40 }, (_, i) => (i % 2 === 0 ? 100 : 101));
    const rsi = RSI(bars(closes), 14);
    expect(rsi[0].value).toBeCloseTo(50, 6);
  });

  it('starts one bar after the window completes', () => {
    expect(RSI(rising(20), 14)[0].time).toBe(1000 + 14);
  });

  it('returns null for short input', () => {
    expect(RSI(bars([1, 2]), 14)).toBeNull();
  });
});

describe('MACD', () => {
  const ramp = rising(120, 100);

  it('produces a shorter or equal signal line than the macd line', () => {
    const { macd, signal } = MACD(ramp, 12, 26, 9);
    expect(signal.length).toBeLessThanOrEqual(macd.length);
    expect(signal.length).toBeGreaterThan(0);
  });

  it('histogram is exactly macd minus signal at every shared timestamp', () => {
    const { macd, signal, histogram } = MACD(ramp, 12, 26, 9);
    const signalAt = new Map(signal.map((p) => [p.time, p.value]));
    const macdAt = new Map(macd.map((p) => [p.time, p.value]));

    expect(histogram).toHaveLength(signal.length);
    histogram.forEach((p) => {
      expect(p.value).toBeCloseTo(macdAt.get(p.time) - signalAt.get(p.time), 9);
    });
  });

  it('aligns the two EMA legs by timestamp, not by array index', () => {
    // The fast leg starts 14 bars earlier than the slow leg. An index-based
    // join produces a wildly different (wrong) macd line, so this guards it.
    const { macd } = MACD(ramp, 12, 26, 9);
    const slowStart = 1000 + 25; // first bar where both legs exist
    expect(macd[0].time).toBe(slowStart);

    // On a constant-slope ramp, MACD converges to a constant positive value.
    const tail = macd.slice(-5).map((p) => p.value);
    tail.forEach((v) => expect(v).toBeGreaterThan(0));
    expect(Math.max(...tail) - Math.min(...tail)).toBeLessThan(1e-6);
  });

  it('returns null when there is not enough history', () => {
    expect(MACD(bars([1, 2]))).toBeNull();
  });
});