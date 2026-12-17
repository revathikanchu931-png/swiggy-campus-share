import { DEFAULT_CONFIG, type MealType } from "../config.js";

export interface ForecastInput {
  history: readonly number[];
  mealType: MealType;
  messTasteRating?: number;
  event?: { type: "EXAM" | "CLUB_EVENT" | "FEST"; expectedParticipants: number };
  minutesFromCurfew?: number;
  weatherFactor?: number;
}

export interface DemandForecast {
  pointEstimate: number;
  lower80: number;
  upper80: number;
  confidence: number;
  factors: { name: string; multiplier: number; contribution: number; explanation: string }[];
}

const clamp = (value: number, lower: number, upper: number): number => Math.max(lower, Math.min(upper, value));

export function minutesUntilLocalCurfew(curfew: string, instant: Date | number, utcOffsetMinutes = 330): number | undefined {
  const match = /^(\d{2}):(\d{2})$/.exec(curfew);
  if (!match || !Number.isInteger(utcOffsetMinutes)) return undefined;
  const hour = Number(match[1]);
  const minute = Number(match[2]);
  if (hour > 23 || minute > 59) return undefined;
  const timestamp = typeof instant === "number" ? instant : instant.getTime();
  const local = new Date(timestamp + utcOffsetMinutes * 60_000);
  if (!Number.isFinite(local.getTime())) return undefined;
  const slotMinute = local.getUTCHours() * 60 + local.getUTCMinutes();
  let difference = hour * 60 + minute - slotMinute;
  if (difference > 720) difference -= 1440;
  if (difference < -720) difference += 1440;
  return difference;
}

export function ewma(values: readonly number[], alpha: number = DEFAULT_CONFIG.forecastEwmaAlpha): number {
  if (!Number.isFinite(alpha) || alpha <= 0 || alpha > 1) throw new RangeError("EWMA alpha must be in (0, 1]");
  if (values.length === 0) return 0;
  return values.reduce((estimate, value, index) => index === 0 ? value : alpha * value + (1 - alpha) * estimate, 0);
}

export function forecastDemand(input: ForecastInput): DemandForecast {
  if (input.history.some((value) => !Number.isFinite(value) || value < 0)) throw new RangeError("history values must be non-negative numbers");
  const baseline = ewma(input.history);
  const factors: DemandForecast["factors"] = [];
  const add = (name: string, multiplier: number, explanation: string): void => {
    factors.push({ name, multiplier, contribution: multiplier - 1, explanation });
  };
  if (input.messTasteRating !== undefined) {
    if (input.messTasteRating < 1 || input.messTasteRating > 5) throw new RangeError("taste rating must be from 1 to 5");
    const multiplier = clamp(1 + (3.5 - input.messTasteRating) * 0.14, 0.79, 1.35);
    add("messDislike", multiplier, `Today's ${input.mealType.toLowerCase()} mess rating is ${input.messTasteRating.toFixed(1)} out of 5`);
  }
  if (input.event) {
    const normalized = clamp(input.event.expectedParticipants / 1000, 0, 1.2);
    const base = input.event.type === "EXAM" ? 1.16 : input.event.type === "FEST" ? 1.3 : 1.08;
    const multiplier = base + normalized * 0.18;
    add("event", multiplier, `${input.event.type.toLowerCase().replace("_", " ")} signal with ${input.event.expectedParticipants} expected participants`);
  }
  if (input.minutesFromCurfew !== undefined && Math.abs(input.minutesFromCurfew) <= 60) {
    const multiplier = Math.abs(input.minutesFromCurfew) <= 20 ? 1.3 : 1.17;
    add("curfew", multiplier, input.minutesFromCurfew >= 0 ? `Within ${input.minutesFromCurfew} minutes before gate curfew` : `${Math.abs(input.minutesFromCurfew)} minutes after gate curfew`);
  }
  if (input.weatherFactor !== undefined) add("weather", clamp(input.weatherFactor, 0.8, 1.25), "Optional local weather adjustment");
  const multiplier = factors.reduce((value, factor) => value * factor.multiplier, 1);
  const pointEstimate = Math.max(0, Math.round(baseline * multiplier));
  const residuals = input.history.slice(1).map((value, index) => Math.abs(value - (input.history[index] ?? value)));
  const deviation = residuals.length ? residuals.reduce((a, b) => a + b, 0) / residuals.length : Math.max(1, baseline * 0.25);
  const intervalWidth = Math.ceil(DEFAULT_CONFIG.forecastIntervalZ80 * deviation * Math.sqrt(Math.max(1, multiplier)));
  const confidence = Number(clamp(0.35 + Math.min(input.history.length, 28) / 56 - deviation / Math.max(10, baseline * 3), 0.15, 0.95).toFixed(2));
  const topFactors = [...factors].sort((a, b) => Math.abs(b.contribution) - Math.abs(a.contribution)).slice(0, 3);
  return { pointEstimate, lower80: Math.max(0, pointEstimate - intervalWidth), upper80: pointEstimate + intervalWidth, confidence, factors: topFactors };
}

export interface BacktestResult { mape: number; bias: number; predictions: number[] }

export function backtestForecast(actual: readonly number[], windowSize = 7): BacktestResult {
  if (!Number.isInteger(windowSize) || windowSize < 1 || actual.length <= windowSize) throw new RangeError("backtest requires more values than the positive window size");
  const predictions: number[] = [];
  const errors: number[] = [];
  for (let index = windowSize; index < actual.length; index += 1) {
    const predicted = Math.round(ewma(actual.slice(index - windowSize, index)));
    const observed = actual[index] ?? 0;
    predictions.push(predicted);
    errors.push(predicted - observed);
  }
  const denominator = actual.slice(windowSize).filter((value) => value !== 0).length;
  const mape = denominator === 0 ? 0 : errors.reduce((sum, error, index) => sum + (actual[index + windowSize] === 0 ? 0 : Math.abs(error / (actual[index + windowSize] ?? 1))), 0) / denominator;
  return { mape, bias: errors.reduce((sum, error) => sum + error, 0) / errors.length, predictions };
}

export const FORECAST_BACKTEST_MAX_MAPE = 0.3;
