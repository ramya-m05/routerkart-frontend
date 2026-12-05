"use client";

import { useState } from "react";
import API from "../../../services/api";
import toast from "react-hot-toast";

// Prefill the parcel size from the product measurements saved on the order.
function defaultParcel(order) {
  const items = order.items || [];
  const weight = Number(order.estimatedWeight) ||
    items.reduce((sum, item) => sum + (Number(item.weight) || 0) * (item.qty || 1), 0);
  const single = items.length === 1 && items[0].qty === 1 ? items[0] : null;
  return {
    actualPackedWeight: weight > 0 ? String(Math.round(weight)) : "",
    actualLength: single?.packageLength ? String(single.packageLength) : "",
    actualWidth: single?.packageWidth ? String(single.packageWidth) : "",
    actualHeight: single?.packageHeight ? String(single.packageHeight) : "",
  };
}

function acceptedMode(order) {
  return order.fulfillmentSnapshot?.serviceMode || order.pricingSnapshot?.serviceMode || order.serviceMode || "";
}

function errorMessage(err, fallback) {
  const data = err?.response?.data;
  if (data?.issues?.length) return data.issues.map((issue) => issue.message).join(" · ");
  return data?.message || fallback;
}

function todayIso() {
  const now = new Date();
  const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
  return local.toISOString().slice(0, 10);
}

export default function ShipmentPanel({ order, onOrderUpdated }) {
  const [parcel, setParcel] = useState(() => defaultParcel(order));
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [pickupDate, setPickupDate] = useState(todayIso);

  const shipment = order.shipment || {};
  const mode = acceptedMode(order);
  const blockedReason =
    order.status === "cancelled" ? "Order is cancelled." :
    order.paymentMode === "online" && order.paymentStatus !== "paid" ? "Online payment is not confirmed yet." :
    order.paymentMode === "cod" && Number(order.advancePaid) > 0 && order.paymentStatus !== "advance_paid"
      ? "COD advance is not confirmed yet." : "";

  const run = async (key, action) => {
    setBusy(key);
    setError("");
    try {
      await action();
    } catch (err) {
      const message = errorMessage(err, "Delhivery request failed.");
      setError(message);
      toast.error(message);
    } finally {
      setBusy("");
    }
  };

  const book = () => run("book", async () => {
    const res = await API.post(`/shipping/orders/${order._id}/shipment`, {
      actualPackedWeight: Number(parcel.actualPackedWeight),
      actualLength: Number(parcel.actualLength),
      actualWidth: Number(parcel.actualWidth),
      actualHeight: Number(parcel.actualHeight),
    });
    toast.success(res.data?.message || "Shipment booked");
    if (res.data?.order) onOrderUpdated(res.data.order);
  });

  const downloadLabel = () => run("label", async () => {
    const res = await API.get(`/shipping/orders/${order._id}/label`, { responseType: "blob" });
    const url = URL.createObjectURL(res.data);
    const link = document.createElement("a");
    link.href = url;
    link.download = `label_${shipment.awb}.pdf`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  });

  const requestPickup = () => run("pickup", async () => {
    const res = await API.post("/shipping/pickup", { pickupDate, expectedPackageCount: 1 });
    toast.success(res.data?.message || "Pickup requested");
  });

  const cancel = () => {
    if (!window.confirm(`Cancel Delhivery shipment ${shipment.awb}? This can't be undone.`)) return;
    run("cancel", async () => {
      await API.post(`/shipping/orders/${order._id}/cancel-shipment`, { reason: "Cancelled by admin" });
      toast.success("Shipment cancelled on Delhivery");
      onOrderUpdated({ ...order, shipment: { ...shipment, status: "Cancelled", cancelledAt: new Date().toISOString() } });
    });
  };

  const field = (key, label, unit) => (
    <label style={styles.field}>
      <span style={styles.fieldLabel}>{label}</span>
      <span style={{ display: "flex", alignItems: "center", gap: "4px" }}>
        <input
          type="number"
          min="1"
          inputMode="numeric"
          value={parcel[key]}
          onChange={(e) => setParcel((p) => ({ ...p, [key]: e.target.value }))}
          style={styles.input}
        />
        <span style={styles.unit}>{unit}</span>
      </span>
    </label>
  );

  const parcelComplete = ["actualPackedWeight", "actualLength", "actualWidth", "actualHeight"]
    .every((key) => Number(parcel[key]) > 0);

  return (
    <div style={styles.panel}>
      <p style={styles.title}>Delhivery Shipment</p>

      {shipment.awb ? (
        <>
          <div style={styles.row}>
            <span style={{ color: "#888" }}>AWB</span>
            <span style={{ fontWeight: 800, fontFamily: "monospace" }}>{shipment.awb}</span>
          </div>
          <div style={styles.row}>
            <span style={{ color: "#888" }}>Status</span>
            <span style={{ fontWeight: 700 }}>{shipment.status || "Manifested"}</span>
          </div>
          <div style={styles.row}>
            <span style={{ color: "#888" }}>Mode</span>
            <span style={{ fontWeight: 700 }}>{shipment.shippingMode || mode || "—"}</span>
          </div>
          {shipment.status !== "Cancelled" && (
            <div style={styles.actions}>
              <button type="button" style={styles.button} disabled={!!busy} onClick={downloadLabel}>
                {busy === "label" ? "Downloading…" : "Download label"}
              </button>
              <input type="date" value={pickupDate} min={todayIso()} onChange={(e) => setPickupDate(e.target.value)} style={styles.input} />
              <button type="button" style={styles.button} disabled={!!busy || !pickupDate} onClick={requestPickup}>
                {busy === "pickup" ? "Requesting…" : "Request pickup"}
              </button>
              <button type="button" style={{ ...styles.button, ...styles.danger }} disabled={!!busy} onClick={cancel}>
                {busy === "cancel" ? "Cancelling…" : "Cancel shipment"}
              </button>
            </div>
          )}
        </>
      ) : blockedReason ? (
        <p style={styles.hint}>Can&apos;t book yet: {blockedReason}</p>
      ) : (
        <>
          <p style={styles.hint}>
            Customer chose <strong>{mode || "—"}</strong>. Check the packed parcel, then book.
          </p>
          <div style={styles.grid}>
            {field("actualPackedWeight", "Weight", "g")}
            {field("actualLength", "Length", "cm")}
            {field("actualWidth", "Width", "cm")}
            {field("actualHeight", "Height", "cm")}
          </div>
          <button
            type="button"
            style={{ ...styles.button, ...styles.primary }}
            disabled={!!busy || !parcelComplete}
            onClick={book}
          >
            {busy === "book" ? "Booking…" : "Book Delhivery shipment →"}
          </button>
        </>
      )}

      {error && <p style={styles.error}>{error}</p>}
    </div>
  );
}

const styles = {
  panel: { marginTop: "20px", padding: "16px", background: "white", border: "1px solid #eee", borderRadius: "10px" },
  title: { fontSize: "10px", fontWeight: 800, letterSpacing: "1.5px", textTransform: "uppercase", color: "#aaa", margin: "0 0 10px" },
  row: { display: "flex", justifyContent: "space-between", fontSize: "13px", marginBottom: "6px", maxWidth: "360px" },
  grid: { display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(120px, 1fr))", gap: "10px", margin: "10px 0 12px" },
  field: { display: "flex", flexDirection: "column", gap: "4px" },
  fieldLabel: { fontSize: "11px", fontWeight: 700, color: "#666" },
  input: { width: "100%", padding: "7px 9px", border: "1px solid #ddd", borderRadius: "6px", fontSize: "13px" },
  unit: { fontSize: "12px", color: "#888" },
  actions: { display: "flex", flexWrap: "wrap", gap: "8px", alignItems: "center", marginTop: "10px" },
  button: { padding: "8px 14px", borderRadius: "8px", border: "1px solid #ddd", background: "white", fontWeight: 700, fontSize: "13px", cursor: "pointer" },
  primary: { background: "#FFE135", borderColor: "#FFE135", color: "#111" },
  danger: { color: "#dc2626", borderColor: "#fecaca" },
  hint: { fontSize: "13px", color: "#555", margin: "0 0 4px" },
  error: { marginTop: "10px", fontSize: "13px", color: "#dc2626", fontWeight: 600 },
};
