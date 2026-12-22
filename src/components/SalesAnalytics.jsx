"use client";

// Sales over time for the admin dashboard: totals compared with the period before, and a column chart.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { TrendingDown, TrendingUp } from "lucide-react";
import API from "../services/api";
import Dropdown from "./Dropdown";
import { SALES_RANGES, axisTicks, changePercent, dayKey, earliestSalesDay, summariseSales } from "../utils/salesAnalytics";

const BAR = "#2563eb";
const PLOT_HEIGHT = 220;
const LABEL_SPACE = 54; // px each date label needs, so they never touch
const RANGE_OPTIONS = SALES_RANGES.map((r) => ({ value: r.key, label: r.label }));
const rupees = (n) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const count = (n) => n.toLocaleString("en-IN");
// Axis only, to leave the chart room on phones: ₹15K, ₹1.5L. Tooltips and totals stay in full.
const shortRupees = (n) =>
  n >= 100000 ? `₹${+(n / 100000).toFixed(2)}L` : n >= 1000 ? `₹${+(n / 1000).toFixed(1)}K` : `₹${n}`;
const METRICS = {
  revenue: { label: "Sales", format: rupees, axis: shortRupees },
  orders: { label: "Orders", format: count, axis: count },
};

const shortDay = (d) => d.toLocaleDateString("en-IN", { day: "numeric", month: "short" });
const bucketName = (b, unit) => {
  if (unit === "month") return b.start.toLocaleDateString("en-IN", { month: "short", year: "numeric" });
  if (unit === "day") return b.start.toLocaleDateString("en-IN", { weekday: "short", day: "numeric", month: "short" });
  return `${shortDay(b.start)} to ${shortDay(new Date(b.end.getTime() - 1))}`;
};
const axisName = (b, unit) =>
  unit === "month" ? b.start.toLocaleDateString("en-IN", { month: "short", year: "2-digit" }) : shortDay(b.start);

function Change({ now, before, period }) {
  if (before === undefined) return null;
  const percent = changePercent(now, before);
  if (percent === null) return <p style={styles.change}>Nothing in the {period} before</p>;
  const Icon = percent < 0 ? TrendingDown : TrendingUp;
  return (
    <p style={styles.change}>
      <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", fontWeight: "800", color: percent < 0 ? "#b91c1c" : percent > 0 ? "#15803d" : "#555" }}>
        {percent !== 0 && <Icon size={14} aria-hidden="true" />}
        {percent > 0 ? "+" : ""}{percent}%
      </span>{" "}
      vs {period} before
    </p>
  );
}

function Columns({ buckets, unit, metric }) {
  const [active, setActive] = useState(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const plotRef = useRef(null);
  const { label, format, axis } = METRICS[metric];

  // How many date labels fit depends on the chart's width, which changes with the screen
  useEffect(() => {
    const plot = plotRef.current;
    if (!plot) return undefined;
    setPlotWidth(plot.getBoundingClientRect().width);
    const observer = new ResizeObserver(([entry]) => setPlotWidth(entry.contentRect.width));
    observer.observe(plot);
    return () => observer.disconnect();
  }, []);
  const values = buckets.map((b) => b[metric]);
  const ticks = axisTicks(Math.max(...values));
  const top = ticks[ticks.length - 1];
  const peak = values.indexOf(Math.max(...values));
  const fit = Math.max(2, Math.floor((plotWidth || 600) / LABEL_SPACE));
  const every = Math.ceil(buckets.length / fit);
  const shown = active !== null ? buckets[active] : null;
  const middle = (i) => ((i + 0.5) / buckets.length) * 100;

  const onKeyDown = (e) => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!step) return;
    e.preventDefault();
    setActive((i) => Math.min(buckets.length - 1, Math.max(0, (i ?? peak) + step)));
  };

  return (
    <div style={{ display: "flex", gap: "10px", paddingTop: "26px" }}>
      <div aria-hidden="true" style={{ position: "relative", height: PLOT_HEIGHT, width: metric === "revenue" ? "42px" : "28px", flexShrink: 0 }}>
        {ticks.map((t) => (
          <span key={t} style={{ ...styles.axisText, position: "absolute", right: 0, bottom: `${(t / top) * 100}%`, transform: "translateY(50%)" }}>
            {axis(t)}
          </span>
        ))}
      </div>
      <div ref={plotRef} style={{ flex: 1, minWidth: 0 }}>
        <div
          role="group"
          tabIndex={0}
          aria-label={`${label} per ${unit}. Use the left and right arrow keys to read each ${unit}.`}
          onKeyDown={onKeyDown}
          onFocus={(e) => e.target.matches(":focus-visible") && setActive((i) => i ?? peak)}
          onBlur={() => setActive(null)}
          onPointerLeave={() => setActive(null)}
          className="rk-dropdown"
          style={{ position: "relative", height: PLOT_HEIGHT, display: "flex" }}
        >
          {ticks.map((t) => (
            <div key={t} style={{ position: "absolute", left: 0, right: 0, bottom: `${(t / top) * 100}%`, height: "1px", background: t === 0 ? "#cfcfca" : "#eeeeea" }} />
          ))}
          {buckets.map((b, i) => (
            <div
              key={b.start.getTime()}
              onPointerEnter={() => setActive(i)}
              onPointerDown={() => setActive(i)}
              style={{ position: "relative", flex: 1, minWidth: 0, display: "flex", alignItems: "flex-end", justifyContent: "center", padding: "0 1px" }}
            >
              <div
                style={{
                  width: "100%",
                  maxWidth: "24px",
                  height: `${(b[metric] / top) * 100}%`,
                  minHeight: b[metric] > 0 ? "2px" : 0,
                  borderRadius: "4px 4px 0 0",
                  background: BAR,
                  opacity: active === null || active === i ? 1 : 0.45,
                  transition: "opacity 0.12s",
                }}
              />
            </div>
          ))}
          {!shown && values[peak] > 0 && (
            <span style={{ ...styles.peak, left: `${middle(peak)}%`, bottom: `calc(${(values[peak] / top) * 100}% + 5px)`, transform: `translateX(-${middle(peak)}%)` }}>
              {format(values[peak])}
            </span>
          )}
          {shown && (
            <div
              role="status"
              style={{ ...styles.tooltip, left: `${middle(active)}%`, bottom: `calc(${Math.min(62, (shown[metric] / top) * 100)}% + 8px)`, transform: `translateX(-${middle(active)}%)` }}
            >
              <strong style={{ display: "block", fontSize: "15px" }}>{format(shown[metric])}</strong>
              <span style={{ display: "block", color: "#555" }}>
                {metric === "revenue" ? `${count(shown.orders)} order${shown.orders === 1 ? "" : "s"}` : rupees(shown.revenue)}
              </span>
              <span style={{ display: "block", color: "#555" }}>{bucketName(shown, unit)}</span>
            </div>
          )}
        </div>
        <div aria-hidden="true" style={{ position: "relative", height: "22px", marginTop: "7px" }}>
          {buckets.map((b, i) =>
            // Counted back from the latest bucket, so the newest date is always named.
            // Each label sits under its bar, shifted in at the two ends so none hangs outside the chart.
            (buckets.length - 1 - i) % every === 0 ? (
              <span
                key={b.start.getTime()}
                style={{ ...styles.axisText, position: "absolute", top: 0, left: `${middle(i)}%`, transform: `translateX(-${middle(i)}%)` }}
              >
                {axisName(b, unit)}
              </span>
            ) : null
          )}
        </div>
      </div>
    </div>
  );
}

export default function SalesAnalytics() {
  const [orders, setOrders] = useState(null);
  const [failed, setFailed] = useState(false);
  const [rangeKey, setRangeKey] = useState("30");
  const [custom, setCustom] = useState({ from: "", to: "" });
  const today = dayKey(new Date());

  const chooseRange = (key) => {
    // Custom starts from the last 30 days, ready to adjust
    if (key === "custom" && !custom.from && !custom.to) {
      const now = new Date();
      setCustom({ from: dayKey(new Date(now.getFullYear(), now.getMonth(), now.getDate() - 29)), to: dayKey(now) });
    }
    setRangeKey(key);
  };
  const [metric, setMetric] = useState("revenue");

  const load = useCallback(() => {
    API.get("/orders/admin")
      .then((res) => {
        setOrders(Array.isArray(res.data) ? res.data : []);
        setFailed(false);
      })
      .catch(() => setFailed(true));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const summary = useMemo(
    () => (orders ? summariseSales(orders, rangeKey, new Date(), custom) : null),
    [orders, rangeKey, custom]
  );

  return (
    <section aria-label="Sales" style={styles.card}>
      <div style={styles.top}>
        <h2 style={styles.title}>Sales</h2>
        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", alignItems: "center" }}>
          <Dropdown ariaLabel="Sales period" value={rangeKey} options={RANGE_OPTIONS} onChange={chooseRange} style={{ width: "165px", padding: "8px 12px" }} />
          <div role="group" aria-label="Show on chart" style={styles.toggle}>
            {Object.entries(METRICS).map(([key, m]) => (
              <button
                key={key}
                type="button"
                aria-pressed={metric === key}
                onClick={() => setMetric(key)}
                style={{ ...styles.toggleButton, background: metric === key ? "#111" : "transparent", color: metric === key ? "white" : "#444" }}
              >
                {m.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {rangeKey === "custom" && (
        <div style={styles.dates}>
          {[
            ["from", "From"],
            ["to", "To"],
          ].map(([key, text]) => (
            <label key={key} style={styles.dateLabel}>
              {text}
              <input
                type="date"
                value={custom[key]}
                min={orders ? dayKey(earliestSalesDay(orders)) : undefined}
                max={today}
                onChange={(e) => setCustom((prev) => ({ ...prev, [key]: e.target.value }))}
                style={styles.dateInput}
              />
            </label>
          ))}
        </div>
      )}

      {summary?.error ? (
        <p role="alert" style={{ minHeight: "120px", display: "grid", placeItems: "center", margin: 0, color: "#b91c1c", fontSize: "13px", fontWeight: "700" }}>
          {summary.error}
        </p>
      ) : !summary ? (
        <div style={{ minHeight: "320px", display: "grid", placeItems: "center", color: "#666", fontSize: "13px" }}>
          {failed ? (
            <span>
              Couldn&apos;t load sales.{" "}
              <button type="button" onClick={load} style={styles.link}>Try again</button>
            </span>
          ) : (
            "Loading sales…"
          )}
        </div>
      ) : (
        <>
          <div style={styles.tiles}>
            {[
              { key: "revenue", label: "Sales", format: rupees },
              { key: "orders", label: "Orders", format: count },
              { key: "average", label: "Average order", format: rupees },
            ].map((t) => (
              <div key={t.key}>
                <p style={styles.tileLabel}>{t.label}</p>
                <p style={styles.tileValue}>{t.format(summary.totals[t.key])}</p>
                <Change now={summary.totals[t.key]} before={summary.previous?.[t.key]} period={summary.range.period} />
              </div>
            ))}
          </div>

          <p style={styles.chartTitle}>
            {METRICS[metric].label} per {summary.range.unit}
          </p>
          {summary.totals.orders === 0 ? (
            <p style={{ color: "#666", fontSize: "13px", padding: "60px 0", textAlign: "center", margin: 0 }}>No sales in this period.</p>
          ) : (
            <Columns key={`${rangeKey}-${custom.from}-${custom.to}-${metric}`} buckets={summary.buckets} unit={summary.range.unit} metric={metric} />
          )}

          <p style={styles.note}>
            Counts orders that are paid or have the COD advance paid, at full order value. Leaves out unpaid, cancelled and returned orders.
          </p>
          <details>
            <summary style={styles.summary}>Show as a table</summary>
            <div style={{ maxHeight: "260px", overflowY: "auto", marginTop: "10px" }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px", fontVariantNumeric: "tabular-nums" }}>
                <thead>
                  <tr>
                    <th style={{ ...styles.cell, textAlign: "left" }}>{{ day: "Day", week: "Week", month: "Month" }[summary.range.unit]}</th>
                    <th style={styles.cell}>Orders</th>
                    <th style={styles.cell}>Sales</th>
                  </tr>
                </thead>
                <tbody>
                  {[...summary.buckets].reverse().map((b) => (
                    <tr key={b.start.getTime()}>
                      <td style={{ ...styles.cell, textAlign: "left" }}>{bucketName(b, summary.range.unit)}</td>
                      <td style={styles.cell}>{count(b.orders)}</td>
                      <td style={styles.cell}>{rupees(b.revenue)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        </>
      )}
    </section>
  );
}

const styles = {
  card: { background: "white", border: "1px solid #ececec", borderRadius: "12px", padding: "clamp(14px, 4vw, 20px)", marginBottom: "20px", boxShadow: "0 2px 10px rgba(0,0,0,0.04)", fontFamily: "'DM Sans', sans-serif" },
  dates: { display: "flex", flexWrap: "wrap", gap: "10px", margin: "-6px 0 18px" },
  dateLabel: { display: "grid", gap: "4px", flex: "1 1 140px", maxWidth: "200px", fontSize: "12px", fontWeight: "700", color: "#555" },
  dateInput: { width: "100%", boxSizing: "border-box", padding: "8px 10px", border: "1px solid #ddd", borderRadius: "8px", background: "white", color: "#111", fontSize: "13px", fontWeight: "600", fontFamily: "'DM Sans', sans-serif" },
  top: { display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginBottom: "18px" },
  title: { margin: 0, fontSize: "18px", fontWeight: "900", color: "#111" },
  toggle: { display: "flex", padding: "3px", border: "1px solid #ddd", borderRadius: "8px" },
  toggleButton: { padding: "6px 12px", border: "none", borderRadius: "6px", fontSize: "12px", fontWeight: "800", cursor: "pointer" },
  tiles: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "16px", marginBottom: "22px" },
  tileLabel: { margin: 0, fontSize: "12px", fontWeight: "700", color: "#555" },
  tileValue: { margin: "2px 0", fontSize: "26px", fontWeight: "900", color: "#111", letterSpacing: "-0.5px" },
  change: { margin: 0, fontSize: "12px", color: "#555" },
  chartTitle: { margin: 0, fontSize: "13px", fontWeight: "800", color: "#111" },
  axisText: { fontSize: "11px", color: "#666", whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" },
  peak: { position: "absolute", fontSize: "12px", fontWeight: "800", color: "#111", whiteSpace: "nowrap", pointerEvents: "none" },
  tooltip: { position: "absolute", zIndex: 2, padding: "8px 11px", background: "white", border: "1px solid #ddd", borderRadius: "8px", boxShadow: "0 8px 22px rgba(0,0,0,0.14)", color: "#111", fontSize: "12px", lineHeight: 1.4, whiteSpace: "nowrap", pointerEvents: "none" },
  note: { margin: "16px 0 10px", fontSize: "12px", color: "#666", lineHeight: 1.5 },
  summary: { fontSize: "12px", fontWeight: "800", color: "#111", cursor: "pointer" },
  cell: { padding: "8px 10px", borderBottom: "1px solid #f0f0ec", textAlign: "right", color: "#222" },
  link: { border: "none", background: "none", padding: 0, color: "#111", fontWeight: "800", textDecoration: "underline", cursor: "pointer" },
};
