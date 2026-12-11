"use client";

// Admin settings: browsers that skip the emailed login code, and a way to forget them all
// (for a lost phone or laptop, or after signing in on a shared computer).
import { useCallback, useEffect, useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api";
import { forgetAdminDeviceToken } from "../utils/auth";

const when = (value) =>
  value
    ? new Date(value).toLocaleString("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" })
    : "—";

export default function RememberedDevices() {
  const [devices, setDevices] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await API.get("/auth/trusted-devices");
      setDevices(res.data.devices || []);
    } catch {
      setDevices([]);
      toast.error("Couldn't load remembered devices");
    }
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- loads data once on mount
    load();
  }, [load]);

  const forgetAll = async () => {
    if (!window.confirm("Forget all remembered devices? Every browser, this one included, will need an emailed code at the next admin login.")) return;
    setBusy(true);
    try {
      const res = await API.post("/auth/trusted-devices/forget-all");
      forgetAdminDeviceToken();
      toast.success(res.data?.message || "Remembered devices forgotten");
      await load();
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't forget devices");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ background: "white", borderRadius: "12px", padding: "24px", marginTop: "32px", border: "1px solid #ececec", boxShadow: "0 2px 12px rgba(0,0,0,0.04)" }}>
      <h2 style={{ fontSize: "16px", fontWeight: "900", color: "#111", margin: "0 0 8px" }}>D. Admin Login Security</h2>
      <p style={{ fontSize: "13px", color: "#666", margin: "0 0 16px", lineHeight: 1.6 }}>
        Admin login needs the password and then a code sent to your email. Remembered devices skip the code (never the
        password) for 180 days after their last use. Admin sessions last 12 hours.
      </p>

      {devices === null ? (
        <p style={{ fontSize: "13px", color: "#888" }}>Loading…</p>
      ) : devices.length === 0 ? (
        <p style={{ fontSize: "13px", color: "#888" }}>No remembered devices.</p>
      ) : (
        <div style={{ overflowX: "auto", marginBottom: "16px" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "13px" }}>
            <thead>
              <tr style={{ textAlign: "left", color: "#666" }}>
                <th style={{ padding: "8px 10px", borderBottom: "1px solid #eee" }}>Device</th>
                <th style={{ padding: "8px 10px", borderBottom: "1px solid #eee" }}>Remembered on</th>
                <th style={{ padding: "8px 10px", borderBottom: "1px solid #eee" }}>Last used</th>
              </tr>
            </thead>
            <tbody>
              {devices.map((d, i) => (
                <tr key={i}>
                  <td style={{ padding: "8px 10px", borderBottom: "1px solid #f3f3f3", fontWeight: 700 }}>{d.label || "Unknown device"}</td>
                  <td style={{ padding: "8px 10px", borderBottom: "1px solid #f3f3f3" }}>{when(d.createdAt)}</td>
                  <td style={{ padding: "8px 10px", borderBottom: "1px solid #f3f3f3" }}>{when(d.lastUsedAt)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <button
        type="button"
        onClick={forgetAll}
        disabled={busy || !devices?.length}
        style={{
          padding: "10px 16px",
          background: "white",
          color: "#b91c1c",
          border: "2px solid #fca5a5",
          borderRadius: "8px",
          fontWeight: 800,
          fontSize: "13px",
          cursor: busy || !devices?.length ? "not-allowed" : "pointer",
          opacity: busy || !devices?.length ? 0.5 : 1,
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        {busy ? "Forgetting…" : "Forget all remembered devices"}
      </button>
    </div>
  );
}
