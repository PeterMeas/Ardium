export const SMA = (bars, period = 20) => {
  if (!Array.isArray(bars) || bars.length < period) return null;
  const out = [];
  let sum = 0;
  for (let i = 0; i < bars.length; i++) {
    sum += bars[i].close;
    if (i >= period) sum -= bars[i - period].close;
    if (i >= period - 1) out.push({ time: bars[i].time, value: sum / period });
  }
  return out;
};

export const EMA = (bars, period) => {
  const out = [];
  const k = 2 / (period + 1);
  let ema = null;
  for (let i = 0; i < bars.length; i++) {
    if (ema === null) {
      if (i < period - 1) continue;
      let sum = 0;
      for (let j = 0; j < period; j++) sum += bars[j].close;
      ema = sum / period;
    } else {
      ema = bars[i].close * k + ema * (1 - k);
    }
    out.push({ time: bars[i].time, value: ema });
  }
  return out;
};

export const RSI = (bars, period = 14) => {
  if (!Array.isArray(bars) || bars.length < period + 1) return null;

  const changes = [];
  for (let i = 1; i < bars.length; i++) changes.push(bars[i].close - bars[i - 1].close);

  let avgGain = 0;
  let avgLoss = 0;
  for (let i = 0; i < period; i++) {
    const c = changes[i];
    if (c >= 0) avgGain += c;
    else avgLoss -= c;
  }
  avgGain /= period;
  avgLoss /= period;

  const value = (g, l) => (l === 0 ? 100 : 100 - 100 / (1 + g / l));
  const out = [{ time: bars[period].time, value: value(avgGain, avgLoss) }];

  // Wilder smoothing
  for (let i = period; i < changes.length; i++) {
    const c = changes[i];
    avgGain = (avgGain * (period - 1) + (c >= 0 ? c : 0)) / period;
    avgLoss = (avgLoss * (period - 1) + (c < 0 ? -c : 0)) / period;
    out.push({ time: bars[i + 1].time, value: value(avgGain, avgLoss) });
  }
  return out;
};

export const MACD = (bars, fast = 12, slow = 26, signal = 9) => {
  if (!Array.isArray(bars) || bars.length < slow + signal) return null;

  const fastEma = EMA(bars, fast);
  const slowEma = EMA(bars, slow);
  if (!fastEma.length || !slowEma.length) return null;

  // Both EMA series are timestamped, so align by time instead of by index.
  const slowByTime = new Map(slowEma.map((p) => [p.time, p.value]));
  const macdLine = fastEma
    .filter((p) => slowByTime.has(p.time))
    .map((p) => ({ time: p.time, value: p.value - slowByTime.get(p.time) }));

  if (macdLine.length < signal) return null;

  const k = 2 / (signal + 1);
  let prev = null;
  const signalLine = [];
  for (let i = 0; i < macdLine.length; i++) {
    if (prev === null) {
      if (i < signal - 1) continue;
      let sum = 0;
      for (let j = 0; j < signal; j++) sum += macdLine[j].value;
      prev = sum / signal;
    } else {
      prev = macdLine[i].value * k + prev * (1 - k);
    }
    signalLine.push({ time: macdLine[i].time, value: prev });
  }

  const signalByTime = new Map(signalLine.map((p) => [p.time, p.value]));
  const histogram = macdLine
    .filter((p) => signalByTime.has(p.time))
    .map((p) => ({ time: p.time, value: p.value - signalByTime.get(p.time) }));

  return { macd: macdLine, signal: signalLine, histogram };
};