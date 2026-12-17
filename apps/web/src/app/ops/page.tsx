"use client";

import { useCallback, useEffect, useState } from "react";
import { Activity, BarChart3, CircleDollarSign, SlidersHorizontal, UsersRound } from "lucide-react";
import { AppShell } from "@/components/app-shell";
import { Button, Card, FieldLabel, TextInput } from "@/components/ui";
import { ErrorMessage, ErrorState, LoadingCards, MetricCard, PageHeader, SuccessMessage } from "@/components/page-ui";
import { apiFetch } from "@/lib/client-api";
import { formatPaise } from "@/lib/format";

interface OpsMetrics {
  metrics: {
    avgStudentCostSoloPaise: number;
    avgStudentCostSharedPaise: number;
    deliveryCostPerOrderPaise: number;
    ordersPerRiderTrip: number;
    ordersPerActiveStudentPerWeek: number;
    averageOrderValuePaise: number;
    cartCompletionRate: number;
    abandonmentRate: number;
    prepAccuracyRate: number;
    kitchenPeakToAverageRatio: number;
    contributionMarginPerOrderPaise: number;
    rewardCostPercentOfGov: number;
    cacNeutralIncrementalFrequency: number;
  };
  heatmap: { hostel: string; mealType: string; slotStart: string; orders: number }[];
  source: { windowStart: string; deliveredOrders: number; prepPredictions: number; openedCarts: number };
  costModel: { riderCostPerTripPaise: number; paymentCostPerOrderPaise: number; acquisitionCostPerStudentPaise: number };
}

type Config = Record<string, string | number | boolean>;

interface Simulation {
  input: { students: number; avgSubtotalPaise: number };
  result: {
    soloTrips: number;
    sharedCarts: number;
    sharedStudents: number;
    riderTripsAfterSharing: number;
    ordersPerRiderTrip: number;
    averageStudentCostSoloPaise: number;
    averageStudentCostSharedPaise: number;
    studentSavingsTotalPaise: number;
    riderCostSavedPaise: number;
    kitchenPeakToAverageBefore: number;
    kitchenPeakToAverageAfter: number;
  };
}

const pct = (value: number): string => `${(value * 100).toFixed(1)}%`;
const configFields = [
  ["CART_WINDOW_MINUTES", "Cart window (min)", 10, 20],
  ["BATCH_WINDOW_MINUTES", "Batch window (min)", 1, 20],
  ["BATCH_MAX_WAIT_MINUTES", "Maximum earliest-cart wait (min)", 1, 120],
  ["BATCH_DROP_RADIUS_METERS", "Drop radius (m)", 100, 5000],
  ["BATCH_MAX_ITEMS", "Max items / rider", 1, 100],
  ["BATCH_MAX_WEIGHT_GRAMS", "Max weight (g)", 1000, 50000],
  ["PREPREP_MIN_CONFIDENCE", "Pre-prep confidence", 0, 1],
  ["RIDER_COST_PER_TRIP_PAISE", "Rider cost / trip (paise)", 0, 100000],
  ["CAC_PER_STUDENT_PAISE", "CAC / student (paise)", 0, 10000000],
] as const;

function OpsContent() {
  const [report, setReport] = useState<OpsMetrics | null>(null);
  const [config, setConfig] = useState<Config>({});
  const [simulation, setSimulation] = useState<Simulation | null>(null);
  const [participation, setParticipation] = useState(60);
  const [groupSize, setGroupSize] = useState(4);
  const [mealType, setMealType] = useState("DINNER");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const load = useCallback(async (): Promise<void> => {
    setLoading(true);
    setError("");
    try {
      const [metrics, values] = await Promise.all([
        apiFetch<OpsMetrics>("/api/v1/ops/metrics"),
        apiFetch<Config>("/api/v1/ops/config"),
      ]);
      setReport(metrics);
      setConfig(values);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not load Ops data");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const update = <K extends keyof Config>(key: K, value: Config[K]): void => {
    setConfig((current) => ({ ...current, [key]: value }));
  };

  const saveConfig = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      const saved = await apiFetch<Config>("/api/v1/ops/config", {
        method: "PATCH",
        body: JSON.stringify(config),
      });
      setConfig(saved);
      setMessage("Ops parameters were saved and will apply to new carts and batch jobs.");
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Could not save parameters");
    } finally {
      setBusy(false);
    }
  };

  const runSimulation = async (): Promise<void> => {
    setBusy(true);
    setError("");
    try {
      setSimulation(await apiFetch<Simulation>("/api/v1/ops/simulate", {
        method: "POST",
        body: JSON.stringify({ sharedParticipationPercent: participation, participantsPerCart: groupSize, mealType }),
      }));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Simulation failed");
    } finally {
      setBusy(false);
    }
  };

  if (loading && !report) return <LoadingCards count={5} />;
  if (error && !report) return <ErrorState message={error} retry={() => void load()} />;
  if (!report) return null;

  const metrics = report.metrics;
  return (
    <div>
      <PageHeader
        eyebrow="Campus unit economics"
        title="Swiggy Ops dashboard"
        description={`Last 28 days · data from delivered orders, completed campus signals, and seeded history. ${report.source.deliveredOrders} delivered orders in the report window.`}
        action={<Button variant="secondary" size="sm" onClick={() => void load()}><Activity size={15} />Refresh metrics</Button>}
      />
      {message && <div className="mb-4"><SuccessMessage>{message}</SuccessMessage></div>}
      {error && <div className="mb-4"><ErrorMessage>{error}</ErrorMessage></div>}

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard label="Student cost · solo" value={formatPaise(metrics.avgStudentCostSoloPaise)} detail="Mean delivered participant reference" icon={<CircleDollarSign size={18} />} />
        <MetricCard label="Student cost · shared" value={formatPaise(metrics.avgStudentCostSharedPaise)} detail={`${formatPaise(Math.max(0, metrics.avgStudentCostSoloPaise - metrics.avgStudentCostSharedPaise))} lower per student`} icon={<CircleDollarSign size={18} />} />
        <MetricCard label="AOV" value={formatPaise(metrics.averageOrderValuePaise)} detail="Delivered order total" icon={<BarChart3 size={18} />} />
        <MetricCard label="Delivery cost / order" value={formatPaise(metrics.deliveryCostPerOrderPaise)} detail={`${metrics.ordersPerRiderTrip.toFixed(2)} orders per rider trip`} icon={<UsersRound size={18} />} />
        <MetricCard label="Frequency / active student" value={`${metrics.ordersPerActiveStudentPerWeek.toFixed(2)} / week`} detail="Orders divided by active students and weeks" />
        <MetricCard label="Cart completion" value={pct(metrics.cartCompletionRate)} detail={`${pct(metrics.abandonmentRate)} abandonment in same window`} />
        <MetricCard label="Pre-prep hit rate" value={pct(metrics.prepAccuracyRate)} detail={`${report.source.prepPredictions} matured signals`} />
        <MetricCard label="Kitchen peak / average" value={metrics.kitchenPeakToAverageRatio.toFixed(2)} detail="Historical order count ratio" />
        <MetricCard label="Contribution / order" value={formatPaise(metrics.contributionMarginPerOrderPaise)} detail="Platform fees less configured costs" />
        <MetricCard label="Reward cost / GOV" value={`${metrics.rewardCostPercentOfGov.toFixed(2)}%`} detail="Redeemed reward value divided by gross order value" />
        <MetricCard label="CAC neutral frequency" value={`${metrics.cacNeutralIncrementalFrequency.toFixed(2)} orders`} detail="Modeled payback orders per student" />
      </section>

      <Card className="mt-6">
        <div className="flex items-center gap-2"><SlidersHorizontal className="text-brand-orange" size={18} /><h2 className="text-lg font-extrabold">Batching &amp; fee controls</h2></div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {configFields.map(([key, label, min, max]) => (
            <div key={key}>
              <FieldLabel htmlFor={key}>{label}</FieldLabel>
              <TextInput
                id={key}
                type="number"
                min={min}
                max={max}
                step={key === "PREPREP_MIN_CONFIDENCE" ? 0.01 : 1}
                value={typeof config[key] === "number" ? config[key] as number : 0}
                onChange={(event) => update(key, Number(event.target.value))}
              />
            </div>
          ))}
          <div>
            <FieldLabel htmlFor="FEE_SPLIT_STRATEGY">Fee split strategy</FieldLabel>
            <select
              id="FEE_SPLIT_STRATEGY"
              value={String(config.FEE_SPLIT_STRATEGY ?? "PROPORTIONAL_TO_SUBTOTAL")}
              onChange={(event) => update("FEE_SPLIT_STRATEGY", event.target.value)}
              className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950"
            >
              <option value="PROPORTIONAL_TO_SUBTOTAL">Proportional to subtotal</option>
              <option value="EQUAL">Equal</option>
              <option value="HYBRID">Hybrid</option>
            </select>
          </div>
        </div>
        <Button className="mt-4" disabled={busy} onClick={() => void saveConfig()}>Save parameters</Button>
        <p className="mt-3 text-xs leading-5 text-slate-500">Each new cart snapshots its fee schedule. Existing carts retain their original fee assumptions.</p>
      </Card>

      <Card className="mt-6">
        <div className="flex items-center gap-2"><UsersRound className="text-brand-orange" size={18} /><h2 className="text-lg font-extrabold">A/B-style sharing simulator</h2></div>
        <p className="mt-1 text-sm text-slate-500">Replay the seeded campus demand with a different sharing adoption rate and cart size.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-[1fr_1fr_1.2fr_auto] sm:items-end">
          <div><FieldLabel htmlFor="participation">Shared participation (%)</FieldLabel><TextInput id="participation" type="number" min={0} max={100} value={participation} onChange={(event) => setParticipation(Number(event.target.value))} /></div>
          <div><FieldLabel htmlFor="group-size">Participants per cart</FieldLabel><TextInput id="group-size" type="number" min={2} max={20} value={groupSize} onChange={(event) => setGroupSize(Number(event.target.value))} /></div>
          <div>
            <FieldLabel htmlFor="sim-meal">Meal period</FieldLabel>
            <select id="sim-meal" value={mealType} onChange={(event) => setMealType(event.target.value)} className="h-11 w-full rounded-xl border border-stone-200 bg-white px-3 text-sm dark:border-slate-700 dark:bg-slate-950">
              <option>BREAKFAST</option><option>LUNCH</option><option>SNACKS</option><option>DINNER</option>
            </select>
          </div>
          <Button disabled={busy} onClick={() => void runSimulation()}>Run comparison</Button>
        </div>
        {simulation && (
          <div className="mt-5 grid gap-4 rounded-2xl bg-orange-50 p-4 dark:bg-orange-950/30 sm:grid-cols-2 lg:grid-cols-4">
            <MetricCard label="Seeded students" value={String(simulation.input.students)} detail={`Average item subtotal ${formatPaise(simulation.input.avgSubtotalPaise)}`} />
            <MetricCard label="Solo → shared cost" value={`${formatPaise(simulation.result.averageStudentCostSoloPaise)} → ${formatPaise(simulation.result.averageStudentCostSharedPaise)}`} detail={`${formatPaise(simulation.result.studentSavingsTotalPaise)} modeled savings total`} />
            <MetricCard label="Rider trips" value={`${simulation.result.soloTrips} solo + ${simulation.result.sharedCarts} carts`} detail={`${simulation.result.riderTripsAfterSharing} trips after sharing`} />
            <MetricCard label="Rider cost saved" value={formatPaise(simulation.result.riderCostSavedPaise)} detail={`${simulation.result.ordersPerRiderTrip.toFixed(2)} orders per rider trip`} />
          </div>
        )}
      </Card>
    </div>
  );
}

export default function OpsPage() {
  return <AppShell roles={["SWIGGY_OPS"]}><OpsContent /></AppShell>;
}

