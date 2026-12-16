"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import API from "../../../services/api";
import SourceBadge from "../../../components/SourceBadge";
import { FilterLabel } from "../../../components/Filters";
import { useIsMobile } from "../../../hooks/useIsMobile";

const RANGES = [
  { days: 1, label: "24 hours" },
  { days: 7, label: "7 days" },
  { days: 30, label: "30 days" },
  { days: 90, label: "90 days" },
];

const EVENTS = [
  { key: "", label: "All activity" },
  { key: "pageview", label: "Page views" },
  { key: "whatsapp_click", label: "WhatsApp clicks" },
];

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
      })
    : "—";

const place = (v) => [v.city, v.state].filter(Boolean).join(", ") || v.country || "Unknown";

export default function AdminSiteVisitors() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [days, setDays] = useState(7);
  // "devices": one row per device (default); "all": every page view.
  const [view, setView] = useState("devices");
  const [event, setEvent] = useState("");
  const [source, setSource] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [journey, setJourney] = useState(null);

  const handleAuthError = useCallback(
    (err) => {
      const status = err?.response?.status;
      if (status === 401 || status === 403) {
        router.replace("/admin/login");
        return true;
      }
      return false;
    },
    [router]
  );

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await API.get("/visits/admin", {
        params: {
          days,
          group: view === "devices" ? "device" : undefined,
          event: event || undefined,
          source: source || undefined,
          search: query || undefined,
          page,
          limit: 50,
        },
      });
      setData(res.data);
    } catch (err) {
      if (!handleAuthError(err)) setError(err?.response?.data?.message || "Couldn't load site visitors.");
    } finally {
      setLoading(false);
    }
  }, [days, view, event, source, query, page, handleAuthError]);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      router.replace("/admin/login");
      return;
    }
    // Deferred so filter changes in quick succession fetch once.
    const timer = setTimeout(load, 0);
    return () => clearTimeout(timer);
  }, [load, router]);

  const openJourney = useCallback(
    async (visitorId, visit = null) => {
      setSelected(visit);
      setJourney({ loading: true, visitorId });
      try {
        const res = await API.get(`/visits/admin/visitor/${encodeURIComponent(visitorId)}`);
        setJourney({ loading: false, ...res.data });
        if (!visit && res.data?.events?.length) setSelected(res.data.events[0]);
      } catch (err) {
        if (!handleAuthError(err)) setJourney({ loading: false, visitorId, error: "Couldn't load this visitor." });
      }
    },
    [handleAuthError]
  );

  // Opened from a lead: /admin/visitors?visitor=<id>
  useEffect(() => {
    const visitorId = new URLSearchParams(window.location.search).get("visitor");
    if (!visitorId || !localStorage.getItem("token")) return;
    const timer = setTimeout(() => openJourney(visitorId), 0);
    return () => clearTimeout(timer);
  }, [openJourney]);

  const closeModal = () => {
    setSelected(null);
    setJourney(null);
  };

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && closeModal();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const stats = data?.stats;
  const topSource = stats?.sources?.[0];
  const visits = data?.visits || [];
  const devices = data?.devices || [];

  return (
    <div style={{ minHeight: "100vh", background: "#F7F7F5", fontFamily: "'DM Sans', sans-serif" }}>
      <div style={{ maxWidth: "1400px", margin: "0 auto", padding: isMobile ? "16px 16px 0" : "28px 32px 0", display: "flex", justifyContent: "space-between", alignItems: "flex-end", gap: "12px", flexWrap: "wrap" }}>
        <div>
          <h1 style={{ margin: 0, fontSize: isMobile ? "24px" : "32px", fontWeight: 900, letterSpacing: "-0.8px", color: "#111" }}>Website Visitors</h1>
          <p style={{ margin: "4px 0 0", fontSize: "13px", color: "#666" }}>
            Each device appears once, with the page it landed on, where it came from and how many pages it viewed.
          </p>
        </div>
        <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
          {RANGES.map((r) => (
            <button
              key={r.days}
              type="button"
              onClick={() => { setDays(r.days); setPage(1); }}
              style={{ ...styles.pill, ...(days === r.days ? styles.pillActive : {}) }}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div style={{ maxWidth: "1400px", margin: "0 auto", padding: isMobile ? "16px" : "20px 32px 32px" }}>
        {/* Stats */}
        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "repeat(2, minmax(0, 1fr))" : "repeat(4, minmax(0, 1fr))", gap: "12px", marginBottom: "18px" }}>
          {[
            { label: "Today", value: stats?.todayVisitors ?? "—", note: "devices since midnight" },
            { label: "Visitors", value: stats?.visitors ?? "—", note: `devices, ${RANGES.find((r) => r.days === days)?.label.toLowerCase()}` },
            { label: "Page views", value: stats?.pageViews ?? "—", note: topSource ? `top source: ${topSource.source}` : "pages opened" },
            { label: "WhatsApp clicks", value: stats?.whatsappClicks ?? "—", note: "chat buttons tapped" },
          ].map((card) => (
            <div key={card.label} style={styles.card}>
              <p style={styles.cardLabel}>{card.label}</p>
              <p style={{ ...styles.cardValue, fontSize: typeof card.value === "string" && card.value.length > 10 ? "18px" : "26px" }}>{card.value}</p>
              <p style={styles.cardNote}>{card.note}</p>
            </div>
          ))}
        </div>

        {/* Breakdown */}
        {stats && (
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(3, minmax(0, 1fr))", gap: "12px", marginBottom: "18px" }}>
            <Breakdown
              title="Where visitors come from"
              rows={stats.sources.map((s) => ({ key: s.source, label: <SourceBadge source={s.source} />, count: s.count }))}
              onPick={(key) => { setSource(key === source ? "" : key); setPage(1); }}
              active={source}
              unit="visitors"
            />
            <Breakdown
              title="Top pages"
              rows={stats.pages.map((p) => ({ key: p.page, label: <code style={{ fontSize: "12px" }}>{p.page}</code>, count: p.count }))}
              unit="views"
            />
            <Breakdown
              title="Top locations"
              rows={stats.cities.map((c) => ({ key: `${c.city}|${c.state}`, label: [c.city, c.state].filter(Boolean).join(", "), count: c.count }))}
              unit="visitors"
              empty={data?.geoProvider === "none" ? "Location lookup is turned off." : "No locations yet."}
            />
          </div>
        )}

        {/* Filters */}
        <div style={{ ...styles.card, display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center", marginBottom: "12px" }}>
          <FilterLabel
            count={Number(Boolean(event)) + Number(Boolean(source)) + Number(Boolean(query))}
            onClear={() => { setEvent(""); setSource(""); setSearch(""); setQuery(""); setPage(1); }}
          />
          <select value={view} onChange={(e) => { setView(e.target.value); setPage(1); }} style={{ ...styles.select, fontWeight: 700 }} aria-label="List">
            <option value="devices">One row per device</option>
            <option value="all">Every page view</option>
          </select>
          <select value={event} onChange={(e) => { setEvent(e.target.value); setPage(1); }} style={styles.select} aria-label="Activity type">
            {EVENTS.map((ev) => <option key={ev.key} value={ev.key}>{ev.label}</option>)}
          </select>
          <select value={source} onChange={(e) => { setSource(e.target.value); setPage(1); }} style={styles.select} aria-label="Source">
            <option value="">All sources</option>
            {(stats?.sources || []).map((s) => <option key={s.source} value={s.source}>{s.source}</option>)}
          </select>
          <form
            onSubmit={(e) => { e.preventDefault(); setQuery(search.trim()); setPage(1); }}
            style={{ display: "flex", gap: "6px", flex: 1, minWidth: "220px" }}
          >
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search page, city, state, referrer, ISP or IP"
              style={{ ...styles.select, flex: 1 }}
            />
            <button type="submit" style={styles.darkButton}>Search</button>
          </form>
          <button type="button" onClick={load} disabled={loading} style={styles.lightButton}>
            {loading ? "Loading…" : "Refresh"}
          </button>
        </div>

        {error && <p style={{ color: "#dc2626", fontWeight: 700, fontSize: "13px" }}>{error}</p>}

        {/* Table */}
        {view === "devices" ? (
          <div style={{ ...styles.card, padding: 0, overflowX: "auto" }}>
            <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "900px" }}>
              <thead>
                <tr style={{ background: "#FAFAF8" }}>
                  {["#", "Page visited", "Location", "Source", "Device & browser", "Last seen", "Details"].map((h) => (
                    <th key={h} style={styles.th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {devices.length === 0 && (
                  <tr>
                    <td colSpan={7} style={{ padding: "28px", textAlign: "center", color: "#888", fontSize: "13px" }}>
                      {loading ? "Loading visitors…" : "No visitors match these filters."}
                    </td>
                  </tr>
                )}
                {devices.map((d, i) => (
                  <tr key={d.deviceKey} style={{ borderTop: "1px solid #f0f0f0" }}>
                    <td style={{ ...styles.td, color: "#999", width: "40px" }}>{(data.page - 1) * 50 + i + 1}</td>
                    <td style={styles.td}>
                      <code style={{ fontSize: "12px", wordBreak: "break-all" }}>{d.page}</code>
                      <span style={{ display: "block", fontSize: "11px", color: "#888", marginTop: "3px" }}>
                        {d.pageViews} {d.pageViews === 1 ? "page" : "pages"}
                        {d.whatsappClicks > 0 && <span style={{ ...styles.waTag, marginLeft: "6px" }}>WhatsApp ×{d.whatsappClicks}</span>}
                      </span>
                    </td>
                    <td style={styles.td}>{place(d)}</td>
                    <td style={styles.td}>
                      <SourceBadge source={d.source} title={d.referrer || d.utmSource || "No referrer"} />
                    </td>
                    <td style={styles.td}>
                      <span style={{ fontWeight: 700 }}>{d.device || "—"}</span>
                      <span style={{ color: "#888" }}> / {d.browser || "—"}</span>
                    </td>
                    <td style={{ ...styles.td, whiteSpace: "nowrap", color: "#555" }}>
                      {formatDateTime(d.lastSeen)}
                      <span style={d.isNew ? styles.newTag : styles.returningTag}>{d.isNew ? "New" : "Returning"}</span>
                    </td>
                    <td style={{ ...styles.td, textAlign: "right" }}>
                      <button
                        type="button"
                        onClick={() => (d.visitorId ? openJourney(d.visitorId, d) : setSelected(d))}
                        style={styles.viewButton}
                      >
                        View
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
        <div style={{ ...styles.card, padding: 0, overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", minWidth: "820px" }}>
            <thead>
              <tr style={{ background: "#FAFAF8" }}>
                {["Page", "Location", "Source", "Device", "Date & time", ""].map((h) => (
                  <th key={h} style={styles.th}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {visits.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ padding: "28px", textAlign: "center", color: "#888", fontSize: "13px" }}>
                    {loading ? "Loading visitors…" : "No visits match these filters."}
                  </td>
                </tr>
              )}
              {visits.map((v) => (
                <tr key={v._id} style={{ borderTop: "1px solid #f0f0f0" }}>
                  <td style={styles.td}>
                    {v.event === "whatsapp_click" && <span style={styles.waTag}>WhatsApp click</span>}
                    <code style={{ fontSize: "12px", wordBreak: "break-all" }}>{v.page}</code>
                  </td>
                  <td style={styles.td}>{place(v)}</td>
                  <td style={styles.td}>
                    <SourceBadge source={v.source} title={v.referrer || v.utmSource || "No referrer"} />
                  </td>
                  <td style={styles.td}>
                    <span style={{ fontWeight: 700 }}>{v.device || "—"}</span>
                    <span style={{ color: "#888" }}> · {v.browser || "—"}</span>
                  </td>
                  <td style={{ ...styles.td, whiteSpace: "nowrap", color: "#555" }}>{formatDateTime(v.createdAt)}</td>
                  <td style={{ ...styles.td, textAlign: "right" }}>
                    <button
                      type="button"
                      onClick={() => (v.visitorId ? openJourney(v.visitorId, v) : setSelected(v))}
                      style={styles.viewButton}
                    >
                      View
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        )}

        {data && data.pages > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: "10px", marginTop: "14px" }}>
            <button type="button" style={styles.lightButton} disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>
              ← Newer
            </button>
            <span style={{ fontSize: "13px", color: "#555" }}>Page {data.page} of {data.pages} · {data.total} {view === "devices" ? "devices" : "records"}</span>
            <button type="button" style={styles.lightButton} disabled={page >= data.pages || loading} onClick={() => setPage((p) => p + 1)}>
              Older →
            </button>
          </div>
        )}

        <p style={{ fontSize: "11px", color: "#999", marginTop: "16px", lineHeight: 1.6 }}>
          Location and ISP are approximate, looked up from the visitor&apos;s IP address. Search-engine bots and admin pages
          are not counted. Records are deleted automatically after {data?.retentionDays || 90} days.
        </p>
      </div>

      {(selected || journey) && (
        <VisitorModal visit={selected} journey={journey} onClose={closeModal} onPick={setSelected} isMobile={isMobile} />
      )}
    </div>
  );
}

function Breakdown({ title, rows, unit, onPick, active, empty = "No data yet." }) {
  const max = Math.max(1, ...rows.map((r) => r.count));
  return (
    <div style={styles.card}>
      <p style={styles.cardLabel}>{title}</p>
      {rows.length === 0 && <p style={{ fontSize: "12px", color: "#999", margin: "8px 0 0" }}>{empty}</p>}
      {rows.slice(0, 8).map((r) => (
        <button
          key={r.key}
          type="button"
          onClick={onPick ? () => onPick(r.key) : undefined}
          disabled={!onPick}
          title={onPick ? (active === r.key ? "Clear filter" : "Show only this source") : undefined}
          style={{
            display: "block",
            width: "100%",
            textAlign: "left",
            background: active === r.key ? "#FFFBEA" : "transparent",
            border: "none",
            padding: "6px 4px",
            cursor: onPick ? "pointer" : "default",
            borderRadius: "6px",
            fontFamily: "inherit",
            color: "#111",
          }}
        >
          <span style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "13px", alignItems: "center" }}>
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{r.label}</span>
            <span style={{ fontWeight: 800, whiteSpace: "nowrap" }}>
              {r.count} <span style={{ color: "#999", fontWeight: 500, fontSize: "11px" }}>{unit}</span>
            </span>
          </span>
          <span style={{ display: "block", height: "4px", background: "#f0f0ee", borderRadius: "4px", marginTop: "4px" }}>
            <span style={{ display: "block", height: "4px", width: `${(r.count / max) * 100}%`, background: "#FEE12B", borderRadius: "4px" }} />
          </span>
        </button>
      ))}
    </div>
  );
}

function VisitorModal({ visit, journey, onClose, onPick, isMobile }) {
  const v = visit || {};
  const rows = [
    ["IP address", v.ip],
    ["Date & time", formatDateTime(v.createdAt)],
    ["Device", v.device],
    ["Browser / OS", [v.browser, v.os].filter(Boolean).join(" / ")],
    ["Screen", v.resolution],
    ["Country", v.country],
    ["State", v.state],
    ["City", v.city],
    ["ISP", v.isp],
    ["Page", v.page],
    ["Source", v.source],
    ["Referrer", v.referrer || "None (typed the address, bookmark or app)"],
    ["Landing page", v.landingPage],
    ["Campaign", [v.utmSource, v.utmMedium, v.utmCampaign].filter(Boolean).join(" / ")],
  ];
  const pageViews = (journey?.events || []).filter((e) => e.event === "pageview");
  const whatsappClicks = (journey?.events || []).filter((e) => e.event === "whatsapp_click").length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Visitor details"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.5)", zIndex: 1000, display: "flex", alignItems: "center", justifyContent: "center", padding: "16px" }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "white", borderRadius: "14px", width: "100%", maxWidth: "760px", maxHeight: "90vh", overflowY: "auto", boxShadow: "0 20px 60px rgba(0,0,0,0.3)" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", padding: "16px 20px", borderBottom: "1px solid #eee", position: "sticky", top: 0, background: "white" }}>
          <h2 style={{ margin: 0, fontSize: "17px", fontWeight: 900 }}>Visitor details</h2>
          <button type="button" onClick={onClose} aria-label="Close" style={{ ...styles.lightButton, padding: "4px 10px" }}>✕</button>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))", gap: "20px", padding: "18px 20px" }}>
          <div>
            {visit ? (
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label} style={{ borderBottom: "1px solid #f3f3f3" }}>
                      <td style={{ padding: "7px 8px 7px 0", color: "#888", fontWeight: 700, whiteSpace: "nowrap", verticalAlign: "top" }}>{label}</td>
                      <td style={{ padding: "7px 0", color: "#111", wordBreak: "break-all" }}>
                        {label === "Source" ? <SourceBadge source={value} /> : value || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p style={{ fontSize: "13px", color: "#888" }}>{journey?.loading ? "Loading…" : journey?.error || "No visits recorded for this visitor in the last 90 days."}</p>
            )}
          </div>

          <div>
            <p style={styles.cardLabel}>This visitor&apos;s journey</p>
            {journey?.loading && <p style={{ fontSize: "13px", color: "#888" }}>Loading…</p>}
            {journey && !journey.loading && !journey.error && (
              <>
                <p style={{ fontSize: "12px", color: "#555", margin: "4px 0 10px" }}>
                  {pageViews.length} page views{whatsappClicks ? ` · ${whatsappClicks} WhatsApp clicks` : ""}
                  {journey.enquiries?.length ? ` · ${journey.enquiries.length} enquiry` : ""}
                </p>
                {journey.enquiries?.map((q) => (
                  <p key={q._id} style={{ fontSize: "12px", background: "#F0FDF4", border: "1px solid #BBF7D0", borderRadius: "8px", padding: "8px 10px", margin: "0 0 8px" }}>
                    Sent an enquiry as <strong>{q.name}</strong> on {formatDateTime(q.createdAt)} ({q.status})
                  </p>
                ))}
                <ol style={{ listStyle: "none", padding: 0, margin: 0, maxHeight: "360px", overflowY: "auto" }}>
                  {journey.events?.map((e) => (
                    <li key={e._id}>
                      <button
                        type="button"
                        onClick={() => onPick(e)}
                        style={{
                          display: "block",
                          width: "100%",
                          textAlign: "left",
                          border: "none",
                          borderLeft: `3px solid ${visit?._id === e._id ? "#FEE12B" : "#eee"}`,
                          background: visit?._id === e._id ? "#FFFBEA" : "transparent",
                          padding: "6px 10px",
                          cursor: "pointer",
                          fontFamily: "inherit",
                        }}
                      >
                        <span style={{ display: "block", fontSize: "12px", color: "#111", wordBreak: "break-all" }}>
                          {e.event === "whatsapp_click" ? "Clicked WhatsApp on " : ""}
                          <code>{e.page}</code>
                        </span>
                        <span style={{ fontSize: "11px", color: "#999" }}>{formatDateTime(e.createdAt)} · {e.source}</span>
                      </button>
                    </li>
                  ))}
                </ol>
              </>
            )}
            {!journey && <p style={{ fontSize: "12px", color: "#999" }}>No visitor ID on this record.</p>}
          </div>
        </div>
      </div>
    </div>
  );
}

const styles = {
  pill: { padding: "8px 14px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "white", color: "#111", fontWeight: 700, fontSize: "13px", cursor: "pointer", fontFamily: "inherit" },
  newTag: { display: "inline-block", marginLeft: "8px", fontSize: "10px", fontWeight: 800, color: "#1d4ed8", background: "#EFF6FF", border: "1px solid #BFDBFE", borderRadius: "4px", padding: "1px 6px" },
  returningTag: { display: "inline-block", marginLeft: "8px", fontSize: "10px", fontWeight: 800, color: "#555", background: "#F4F4F5", border: "1px solid #E4E4E7", borderRadius: "4px", padding: "1px 6px" },
  pillActive: { background: "#FEE12B", color: "#111", borderColor: "#FEE12B" },
  card: { background: "white", borderRadius: "12px", padding: "16px", border: "1px solid #ececec", boxShadow: "0 2px 10px rgba(0,0,0,0.04)" },
  cardLabel: { fontSize: "10px", fontWeight: 800, letterSpacing: "1.5px", textTransform: "uppercase", color: "#999", margin: 0 },
  cardValue: { fontWeight: 900, color: "#111", margin: "6px 0 2px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" },
  cardNote: { fontSize: "12px", color: "#888", margin: 0 },
  select: { padding: "8px 10px", border: "1px solid #e5e5e5", borderRadius: "8px", fontSize: "13px", background: "white", fontFamily: "inherit" },
  darkButton: { padding: "8px 14px", borderRadius: "8px", border: "none", background: "#111", color: "#FEE12B", fontWeight: 700, fontSize: "13px", cursor: "pointer", fontFamily: "inherit" },
  lightButton: { padding: "8px 14px", borderRadius: "8px", border: "1px solid #e5e5e5", background: "white", color: "#111", fontWeight: 700, fontSize: "13px", cursor: "pointer", fontFamily: "inherit" },
  viewButton: { padding: "6px 14px", borderRadius: "6px", border: "none", background: "#111", color: "#FEE12B", fontWeight: 800, fontSize: "12px", cursor: "pointer", fontFamily: "inherit", letterSpacing: "0.5px" },
  th: { textAlign: "left", padding: "11px 14px", fontSize: "10px", fontWeight: 800, letterSpacing: "1.2px", textTransform: "uppercase", color: "#888" },
  td: { padding: "11px 14px", fontSize: "13px", color: "#111", verticalAlign: "middle" },
  waTag: { display: "inline-block", fontSize: "10px", fontWeight: 800, color: "#15803d", background: "#ECFDF3", border: "1px solid #BBF7D0", borderRadius: "4px", padding: "1px 6px", marginRight: "6px" },
};
