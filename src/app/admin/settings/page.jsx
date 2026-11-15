"use client";

import { useState, useEffect, useCallback } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import API from "../../../services/api";
import toast from "react-hot-toast";
import { useIsMobile } from "../../../hooks/useIsMobile";

const lbl = {
  display: "block",
  fontSize: "11px",
  fontWeight: "800",
  color: "#555",
  letterSpacing: "1px",
  textTransform: "uppercase",
  marginBottom: "6px",
};

const inp = {
  width: "100%",
  padding: "10px 12px",
  border: "2px solid #e5e5e5",
  borderRadius: "8px",
  fontSize: "14px",
  color: "#111",
  background: "white",
  outline: "none",
  transition: "border-color 0.15s",
  boxSizing: "border-box",
  fontFamily: "'DM Sans', sans-serif",
};

export default function AdminShippingSettings() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);

  // Settings State
  const [pickupLocation, setPickupLocation] = useState("");
  const [originPincode, setOriginPincode] = useState("560027");
  const [originCity, setOriginCity] = useState("Bengaluru");
  const [originState, setOriginState] = useState("Karnataka");
  const [defaultShippingMode, setDefaultShippingMode] = useState("Express");
  const [routerkartMargin, setRouterkartMargin] = useState(10);
  const [packagingWeightAllowanceGrams, setPackagingWeightAllowanceGrams] = useState(0);
  const [surfaceEnabled, setSurfaceEnabled] = useState(true);
  const [expressEnabled, setExpressEnabled] = useState(true);
  const [codFlatThreshold, setCodFlatThreshold] = useState(2000);
  const [codFlatRate, setCodFlatRate] = useState(40);
  const [codPercentageRate, setCodPercentageRate] = useState(0.02);

  // Connectivity & Health
  const [connectivity, setConnectivity] = useState(null);

  // Quote Simulator State
  const [simPin, setSimPin] = useState("110001");
  const [simWeight, setSimWeight] = useState("500");
  const [simLength, setSimLength] = useState("15");
  const [simWidth, setSimWidth] = useState("10");
  const [simHeight, setSimHeight] = useState("5");
  const [simMode, setSimMode] = useState("online");
  const [simSubtotal, setSimSubtotal] = useState("1500");
  const [simulating, setSimulating] = useState(false);
  const [simResult, setSimResult] = useState(null);

  const applySettingsData = useCallback((s, conn) => {
    setPickupLocation(s.pickupLocation || "");
    setOriginPincode(s.originPincode || "560027");
    setOriginCity(s.originCity || "Bengaluru");
    setOriginState(s.originState || "Karnataka");
    setDefaultShippingMode(s.defaultShippingMode || "Express");
    setRouterkartMargin(s.routerkartMargin !== undefined ? s.routerkartMargin : 10);
    setPackagingWeightAllowanceGrams(0);
    setSurfaceEnabled(s.surfaceEnabled !== undefined ? s.surfaceEnabled : true);
    setExpressEnabled(s.expressEnabled !== undefined ? s.expressEnabled : true);
    setCodFlatThreshold(s.codFlatThreshold || 2000);
    setCodFlatRate(s.codFlatRate || 40);
    setCodPercentageRate(s.codPercentageRate || 0.02);
    setConnectivity(conn || null);
  }, []);

  const fetchSettings = useCallback(async () => {
    setLoading(true);
    try {
      const res = await API.get("/shipping/settings");
      if (res.data?.success) {
        applySettingsData(res.data.settings, res.data.connectivity);
      }
    } catch (err) {
      console.error("Failed to load settings:", err);
      toast.error("Failed to load shipping settings");
    } finally {
      setLoading(false);
    }
  }, [applySettingsData]);

  // Auth gate & initial load
  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    const user = (() => {
      try { return JSON.parse(localStorage.getItem("user")); } catch { return null; }
    })();

    if (!token || user?.role !== "admin") {
      router.push("/admin/login");
      return;
    }

    let active = true;
    API.get("/shipping/settings")
      .then((res) => {
        if (active && res.data?.success) {
          applySettingsData(res.data.settings, res.data.connectivity);
        }
      })
      .catch((err) => {
        console.error("Failed to load settings:", err);
        toast.error("Failed to load shipping settings");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router, applySettingsData]);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        pickupLocation,
        originPincode,
        originCity,
        originState,
        defaultShippingMode,
        routerkartMargin: Number(routerkartMargin),
        packagingWeightAllowanceGrams: 0,
        surfaceEnabled,
        expressEnabled,
        codFlatThreshold: Number(codFlatThreshold),
        codFlatRate: Number(codFlatRate),
        codPercentageRate: Number(codPercentageRate),
      };

      const res = await API.put("/shipping/settings", payload);
      if (res.data?.success) {
        toast.success("Shipping settings saved successfully! 🎉");
      }
    } catch (err) {
      console.error("Save error:", err);
      toast.error(err.response?.data?.message || "Failed to save settings");
    } finally {
      setSaving(false);
    }
  };

  const testConnection = async () => {
    setTesting(true);
    try {
      const res = await API.get("/shipping/test-connection");
      setConnectivity(res.data);
      if (res.data.connected) {
        toast.success("✅ Delhivery API connected successfully!");
      } else {
        toast.error(`❌ Delhivery connection issue: ${res.data.error || "Unknown"}`);
      }
    } catch (err) {
      console.error("Test connection error:", err);
      toast.error("Failed to connect to Delhivery API");
    } finally {
      setTesting(false);
    }
  };

  const runSimulation = async () => {
    if (!simPin || simPin.length !== 6) {
      toast.error("Enter a valid 6-digit test destination PIN");
      return;
    }
    if (!simWeight || +simWeight <= 0) {
      toast.error("Enter a valid weight in grams");
      return;
    }
    if (!simLength || +simLength <= 0 || !simWidth || +simWidth <= 0 || !simHeight || +simHeight <= 0) {
      toast.error("Enter valid package dimensions (length, width, height in cm)");
      return;
    }

    setSimulating(true);
    setSimResult(null);

    try {
      const res = await API.post("/shipping/simulate-quote", {
        destinationPin: simPin,
        weight: Number(simWeight),
        packageLength: Number(simLength),
        packageWidth: Number(simWidth),
        packageHeight: Number(simHeight),
        subtotal: Number(simSubtotal),
        paymentMode: simMode,
        serviceMode: defaultShippingMode === "Surface" ? "S" : "E",
      });

      if (res.data?.success) {
        setSimResult(res.data.quotation);
        toast.success("Quotation retrieved from Delhivery!");
      }
    } catch (err) {
      console.error("Simulation error:", err);
      toast.error(err.response?.data?.message || "Simulation failed");
    } finally {
      setSimulating(false);
    }
  };

  if (loading) {
    return (
      <div style={{ padding: "60px 20px", textAlign: "center", fontFamily: "'DM Sans', sans-serif" }}>
        <p style={{ fontSize: "16px", color: "#666" }}>Loading Shipping Configuration...</p>
      </div>
    );
  }

  return (
    <div style={{ background: "#F7F7F5", minHeight: "100vh", fontFamily: "'DM Sans', sans-serif" }}>
      {/* HEADER */}
      <div style={{ background: "#111", padding: isMobile ? "24px 16px 20px" : "36px 40px 24px", borderBottom: "4px solid #FEE12B" }}>
        <div style={{ maxWidth: "1280px", margin: "0 auto", display: "flex", justifyContent: "space-between", alignItems: "flex-end", flexWrap: "wrap", gap: "14px" }}>
          <div>
            <p style={{ fontSize: "11px", fontWeight: "700", letterSpacing: "2px", textTransform: "uppercase", color: "#FEE12B", margin: "0 0 6px" }}>
              RouterKart · Administration
            </p>
            <h1 style={{ color: "white", fontSize: isMobile ? "26px" : "36px", fontWeight: "900", letterSpacing: "-1px", margin: 0 }}>
              Shipping & Delivery Settings
            </h1>
          </div>
          <div style={{ display: "flex", gap: "10px" }}>
            <button
              onClick={() => router.push("/admin")}
              style={{
                padding: "8px 16px",
                background: "rgba(255,255,255,0.08)",
                color: "white",
                border: "1px solid rgba(255,255,255,0.2)",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
              }}
            >
              ← Products Dashboard
            </button>
            <button
              onClick={() => router.push("/admin/orders")}
              style={{
                padding: "8px 16px",
                background: "#FEE12B",
                color: "#111",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
              }}
            >
              📦 Orders & Shipments
            </button>
          </div>
        </div>
      </div>

      <div style={{ maxWidth: "1280px", margin: "0 auto", padding: isMobile ? "20px 16px" : "32px 40px" }}>
        {/* API CONNECTIVITY STATUS CARD */}
        <div
          style={{
            background: "white",
            borderRadius: "12px",
            padding: "20px 24px",
            marginBottom: "24px",
            border: "1px solid #e5e5e5",
            boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            flexWrap: "wrap",
            gap: "14px",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", marginBottom: "4px" }}>
              <span
                style={{
                  width: "12px",
                  height: "12px",
                  borderRadius: "50%",
                  background: connectivity?.connected ? "#22c55e" : "#e53e3e",
                  display: "inline-block",
                }}
              />
              <strong style={{ fontSize: "15px", color: "#111" }}>
                Delhivery One API Status:{" "}
                <span style={{ color: connectivity?.connected ? "#15803d" : "#dc2626" }}>
                  {connectivity?.connected ? "Connected & Active" : "Disconnected / Needs Configuration"}
                </span>
              </strong>
            </div>
            <p style={{ fontSize: "12px", color: "#666", margin: 0 }}>
              Environment: <strong>{connectivity?.environment ? (connectivity.environment.charAt(0).toUpperCase() + connectivity.environment.slice(1)) : "..."}</strong> · Base URL: <code>{connectivity?.baseUrl || "..."}</code> · Token Configured: <strong>{connectivity?.tokenConfigured ? "Yes (Protected)" : connectivity ? "No" : "..."}</strong>
            </p>
            {connectivity?.error && (
              <p style={{ fontSize: "11px", color: "#dc2626", margin: "4px 0 0" }}>
                ⚠️ {connectivity.error}
              </p>
            )}
          </div>
          <button
            onClick={testConnection}
            disabled={testing}
            style={{
              padding: "9px 18px",
              background: "#111",
              color: "#FEE12B",
              border: "none",
              borderRadius: "8px",
              fontSize: "13px",
              fontWeight: "800",
              cursor: testing ? "not-allowed" : "pointer",
            }}
          >
            {testing ? "Testing..." : "⚡ Test Delhivery Connection"}
          </button>
        </div>

        <form onSubmit={handleSave}>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr", gap: "24px" }}>
            {/* A. SHIPPING CONFIGURATION */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "24px",
                border: "1px solid #ececec",
                boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: "900", color: "#111", margin: "0 0 16px", borderBottom: "2px solid #FEE12B", paddingBottom: "8px" }}>
                A. Warehouse & Shipping Defaults
              </h2>

              <div style={{ marginBottom: "14px" }}>
                <label style={lbl}>Registered Delhivery Pickup Location Name *</label>
                <input
                  style={inp}
                  value={pickupLocation}
                  onChange={(e) => setPickupLocation(e.target.value)}
                  placeholder="e.g. RouterKart Warehouse"
                  required
                />
                <span style={{ fontSize: "11px", color: "#888" }}>Must match exact warehouse registered in your Delhivery One portal</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px", marginBottom: "14px" }}>
                <div>
                  <label style={lbl}>Origin Pincode *</label>
                  <input
                    style={inp}
                    value={originPincode}
                    onChange={(e) => setOriginPincode(e.target.value)}
                    placeholder="560027"
                    required
                  />
                </div>
                <div>
                  <label style={lbl}>Origin City *</label>
                  <input
                    style={inp}
                    value={originCity}
                    onChange={(e) => setOriginCity(e.target.value)}
                    placeholder="Bengaluru"
                    required
                  />
                </div>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={lbl}>Origin State *</label>
                <input
                  style={inp}
                  value={originState}
                  onChange={(e) => setOriginState(e.target.value)}
                  placeholder="Karnataka"
                  required
                />
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label style={lbl}>Default Shipping Service *</label>
                <select
                  style={inp}
                  value={defaultShippingMode}
                  onChange={(e) => setDefaultShippingMode(e.target.value)}
                >
                  <option value="Express">Express (Air / Fastest)</option>
                  <option value="Surface">Surface (Ground Transport)</option>
                </select>
              </div>

              <div>
                <label style={lbl}>RouterKart Margin (₹) *</label>
                <div style={{ position: "relative" }}>
                  <span style={{ position: "absolute", left: "12px", top: "50%", transform: "translateY(-50%)", fontWeight: "800", color: "#666" }}>₹</span>
                  <input
                    type="number"
                    style={{ ...inp, paddingLeft: "30px" }}
                    value={routerkartMargin}
                    onChange={(e) => setRouterkartMargin(e.target.value)}
                    min="0"
                    required
                  />
                </div>
                <span style={{ fontSize: "11px", color: "#888" }}>Client confirmed: Added exactly once (Delivery Charge = Delhivery Quote + ₹{routerkartMargin})</span>
              </div>
            </div>

            {/* B. PACKAGING & MODES */}
            <div
              style={{
                background: "white",
                borderRadius: "12px",
                padding: "24px",
                border: "1px solid #ececec",
                boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
              }}
            >
              <h2 style={{ fontSize: "16px", fontWeight: "900", color: "#111", margin: "0 0 16px", borderBottom: "2px solid #FEE12B", paddingBottom: "8px" }}>
                B. Packaging & Service Toggles
              </h2>

              <div style={{ marginBottom: "20px" }}>
                <label style={lbl}>Additional Packaging Weight Allowance</label>
                <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                  <input
                    type="number"
                    style={{ ...inp, flex: 1, background: "#f5f5f5", cursor: "not-allowed", color: "#666" }}
                    value={0}
                    disabled
                    readOnly
                  />
                  <span style={{ fontWeight: "700", color: "#666" }}>grams (Fixed: 0g)</span>
                </div>
                <span style={{ fontSize: "12px", color: "#15803d", display: "block", marginTop: "6px", fontWeight: "600", lineHeight: "1.4" }}>
                  ✓ Product measurements entered in Admin already include all packaging (packed dead weight, length, width, height). No separate packaging allowance is added to checkout or quotations.
                </span>
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label style={lbl}>Available Customer Delivery Modes</label>
                <div style={{ display: "flex", gap: "16px", marginTop: "8px" }}>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px", fontWeight: "600" }}>
                    <input
                      type="checkbox"
                      checked={expressEnabled}
                      onChange={(e) => setExpressEnabled(e.target.checked)}
                      style={{ accentColor: "#FEE12B", width: "16px", height: "16px" }}
                    />
                    Express (Air)
                  </label>
                  <label style={{ display: "flex", alignItems: "center", gap: "8px", cursor: "pointer", fontSize: "14px", fontWeight: "600" }}>
                    <input
                      type="checkbox"
                      checked={surfaceEnabled}
                      onChange={(e) => setSurfaceEnabled(e.target.checked)}
                      style={{ accentColor: "#FEE12B", width: "16px", height: "16px" }}
                    />
                    Surface (Ground)
                  </label>
                </div>
              </div>

              {/* E. COD POLICY */}
              <div style={{ background: "#FFFDF0", border: "1px solid #FEE12B", borderRadius: "10px", padding: "16px" }}>
                <h3 style={{ fontSize: "13px", fontWeight: "800", color: "#111", margin: "0 0 8px" }}>
                  E. Client-Confirmed COD Fee Structure
                </h3>
                <p style={{ fontSize: "12px", color: "#555", margin: "0 0 12px", lineHeight: 1.5 }}>
                  Calculated on remaining COD balance after deducting product-wise Razorpay advance, but before adding COD fee:
                </p>

                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px", marginBottom: "10px" }}>
                  <div>
                    <label style={{ fontSize: "10px", fontWeight: "800", color: "#666" }}>Threshold (₹)</label>
                    <input
                      type="number"
                      style={{ ...inp, padding: "8px" }}
                      value={codFlatThreshold}
                      onChange={(e) => setCodFlatThreshold(e.target.value)}
                    />
                  </div>
                  <div>
                    <label style={{ fontSize: "10px", fontWeight: "800", color: "#666" }}>Flat Fee (≤ Threshold)</label>
                    <input
                      type="number"
                      style={{ ...inp, padding: "8px" }}
                      value={codFlatRate}
                      onChange={(e) => setCodFlatRate(e.target.value)}
                    />
                  </div>
                </div>

                <div>
                  <label style={{ fontSize: "10px", fontWeight: "800", color: "#666" }}>Rate above Threshold (% as decimal)</label>
                  <input
                    type="number"
                    step="0.005"
                    style={{ ...inp, padding: "8px" }}
                    value={codPercentageRate}
                    onChange={(e) => setCodPercentageRate(e.target.value)}
                  />
                  <span style={{ fontSize: "11px", color: "#777" }}>0.02 = 2% fee on remaining balance</span>
                </div>
              </div>
            </div>
          </div>

          {/* SAVE BUTTON */}
          <div style={{ marginTop: "24px", display: "flex", justifyContent: "flex-end" }}>
            <button
              type="submit"
              disabled={saving}
              style={{
                padding: "14px 32px",
                background: "#FEE12B",
                color: "#111",
                border: "none",
                borderRadius: "8px",
                fontWeight: "900",
                fontSize: "15px",
                cursor: saving ? "not-allowed" : "pointer",
                boxShadow: "0 2px 10px rgba(0,0,0,0.1)",
              }}
            >
              {saving ? "Saving Changes..." : "💾 Save Shipping Settings"}
            </button>
          </div>
        </form>

        {/* D. LIVE SHIPPING QUOTE INSPECTOR / SIMULATOR */}
        <div
          style={{
            background: "white",
            borderRadius: "12px",
            padding: "24px",
            marginTop: "32px",
            border: "1px solid #ececec",
            boxShadow: "0 2px 12px rgba(0,0,0,0.04)",
          }}
        >
          <h2 style={{ fontSize: "16px", fontWeight: "900", color: "#111", margin: "0 0 8px" }}>
            D. Delhivery Live Shipping Quotation Inspector
          </h2>
          <p style={{ fontSize: "13px", color: "#666", margin: "0 0 18px" }}>
            Test live quotation calculations against your Delhivery account for any destination PIN and total packed parcel weight.
          </p>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(4, 1fr)", gap: "12px", marginBottom: "16px" }}>
            <div>
              <label style={lbl}>Test Dest. PIN</label>
              <input
                style={inp}
                value={simPin}
                onChange={(e) => setSimPin(e.target.value)}
                placeholder="110001"
              />
            </div>
            <div>
              <label style={lbl}>Total Packed Parcel Weight (grams)</label>
              <input
                type="number"
                style={inp}
                value={simWeight}
                onChange={(e) => setSimWeight(e.target.value)}
                placeholder="500"
              />
            </div>
            <div>
              <label style={lbl}>Subtotal (₹)</label>
              <input
                type="number"
                style={inp}
                value={simSubtotal}
                onChange={(e) => setSimSubtotal(e.target.value)}
                placeholder="1500"
              />
            </div>
            <div>
              <label style={lbl}>Payment Mode</label>
              <select style={inp} value={simMode} onChange={(e) => setSimMode(e.target.value)}>
                <option value="online">Prepaid (Online)</option>
                <option value="cod">Cash on Delivery (COD)</option>
              </select>
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "12px", marginBottom: "16px" }}>
            <div>
              <label style={lbl}>Package Length (cm)</label>
              <input
                type="number"
                style={inp}
                value={simLength}
                onChange={(e) => setSimLength(e.target.value)}
                placeholder="15"
              />
            </div>
            <div>
              <label style={lbl}>Package Width (cm)</label>
              <input
                type="number"
                style={inp}
                value={simWidth}
                onChange={(e) => setSimWidth(e.target.value)}
                placeholder="10"
              />
            </div>
            <div>
              <label style={lbl}>Package Height (cm)</label>
              <input
                type="number"
                style={inp}
                value={simHeight}
                onChange={(e) => setSimHeight(e.target.value)}
                placeholder="5"
              />
            </div>
          </div>

          <button
            onClick={runSimulation}
            disabled={simulating}
            style={{
              padding: "10px 20px",
              background: "#111",
              color: "#FEE12B",
              border: "none",
              borderRadius: "8px",
              fontWeight: "800",
              fontSize: "13px",
              cursor: simulating ? "not-allowed" : "pointer",
            }}
          >
            {simulating ? "Querying Delhivery API..." : "🔍 Inspect Live Delhivery Quotation"}
          </button>

          {/* SIMULATION BREAKDOWN RESULT */}
          {simResult && (
            <div style={{ marginTop: "20px", background: "#F7F7F5", borderRadius: "10px", padding: "18px", border: "1px solid #e5e5e5" }}>
              <h3 style={{ fontSize: "14px", fontWeight: "900", color: "#111", margin: "0 0 12px" }}>
                Quotation Breakdown Reconciled:
              </h3>
              <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "12px" }}>
                <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                  <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>Delhivery Quoted Shipping</span>
                  <p style={{ fontSize: "18px", fontWeight: "900", color: "#111", margin: "4px 0 0" }}>
                    ₹{simResult.delhiveryEstimate?.prepaid || 0}
                  </p>
                </div>
                <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                  <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>RouterKart Margin</span>
                  <p style={{ fontSize: "18px", fontWeight: "900", color: "#2563eb", margin: "4px 0 0" }}>
                    + ₹{simResult.routerkartMargin}
                  </p>
                </div>
                <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                  <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>Customer Delivery Charge</span>
                  <p style={{ fontSize: "18px", fontWeight: "900", color: "#16a34a", margin: "4px 0 0" }}>
                    ₹{simResult.deliveryCharge}
                  </p>
                </div>
              </div>

              {simMode === "cod" && (
                <div style={{ marginTop: "12px", display: "grid", gridTemplateColumns: isMobile ? "1fr" : "repeat(3, 1fr)", gap: "12px" }}>
                  <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                    <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>COD Charge (Customer)</span>
                    <p style={{ fontSize: "18px", fontWeight: "900", color: "#cc8800", margin: "4px 0 0" }}>
                      ₹{simResult.codCharge}
                    </p>
                  </div>
                  <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                    <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>Total Delivery-Related</span>
                    <p style={{ fontSize: "18px", fontWeight: "900", color: "#111", margin: "4px 0 0" }}>
                      ₹{simResult.totalDeliveryRelatedCharges}
                    </p>
                  </div>
                  <div style={{ background: "white", padding: "12px", borderRadius: "8px", border: "1px solid #eee" }}>
                    <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>Final Total Order Amount</span>
                    <p style={{ fontSize: "18px", fontWeight: "900", color: "#111", margin: "4px 0 0" }}>
                      ₹{simResult.totalOrderAmount}
                    </p>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
