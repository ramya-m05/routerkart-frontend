"use client";

// Second step of admin login: the 6-digit code emailed after the right password.
// Used by the shop login and the admin login pages.
import { useState } from "react";
import toast from "react-hot-toast";
import API from "../services/api";
import { saveAdminDeviceToken } from "../utils/auth";

export default function AdminCodeStep({ challenge, emailHint, dark = false, onDone, onResend, onCancel }) {
  const [code, setCode] = useState("");
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);

  const colors = dark
    ? { text: "#f5f5f5", muted: "#9a9a9a", field: "#111", border: "#333" }
    : { text: "#111", muted: "#777", field: "#fff", border: "#e0e0e0" };

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the 6-digit code from the email");
      return;
    }
    setBusy(true);
    try {
      const res = await API.post("/auth/login/verify-code", { challenge, code, rememberDevice: remember });
      if (res.data.deviceToken) saveAdminDeviceToken(res.data.deviceToken);
      onDone(res.data);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't check the code. Try again.");
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div style={{ color: colors.text, fontFamily: "'DM Sans', sans-serif" }}>
      <h3 style={{ fontSize: "20px", fontWeight: 900, margin: "0 0 6px" }}>Check your email</h3>
      <p style={{ color: colors.muted, fontSize: "14px", lineHeight: 1.6, margin: "0 0 20px" }}>
        We sent a 6-digit admin login code to <strong style={{ color: colors.text }}>{emailHint || "your email"}</strong>. It
        expires in 10 minutes.
      </p>

      <label htmlFor="rk-admin-code" style={{ display: "block", fontSize: "12px", fontWeight: 800, letterSpacing: "0.6px", textTransform: "uppercase", color: colors.muted, marginBottom: "8px" }}>
        Login code
      </label>
      <input
        id="rk-admin-code"
        inputMode="numeric"
        autoComplete="one-time-code"
        maxLength={6}
        autoFocus
        value={code}
        onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
        onKeyDown={(e) => e.key === "Enter" && verify()}
        placeholder="000000"
        style={{
          width: "100%",
          boxSizing: "border-box",
          padding: "14px 16px",
          fontSize: "26px",
          fontWeight: 900,
          letterSpacing: "10px",
          textAlign: "center",
          fontFamily: "monospace",
          background: colors.field,
          color: colors.text,
          border: `2px solid ${colors.border}`,
          borderRadius: "10px",
          outline: "none",
        }}
      />

      <label style={{ display: "flex", gap: "10px", alignItems: "flex-start", margin: "16px 0 20px", fontSize: "14px", cursor: "pointer" }}>
        <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} style={{ marginTop: "3px" }} />
        <span>
          Remember this device
          <span style={{ display: "block", color: colors.muted, fontSize: "12px", marginTop: "2px" }}>
            No code on this browser next time; the password is still needed. Untick on shared computers.
          </span>
        </span>
      </label>

      <button
        type="button"
        onClick={verify}
        disabled={busy}
        style={{
          width: "100%",
          padding: "14px",
          background: "#FEE12B",
          color: "#111",
          border: "none",
          borderRadius: "8px",
          fontWeight: 800,
          fontSize: "15px",
          cursor: busy ? "not-allowed" : "pointer",
          opacity: busy ? 0.7 : 1,
          fontFamily: "inherit",
        }}
      >
        {busy ? "Checking..." : "Verify and sign in"}
      </button>

      <div style={{ display: "flex", justifyContent: "space-between", marginTop: "14px", fontSize: "13px" }}>
        <button type="button" onClick={onCancel} style={linkBtn(colors.muted)}>
          ← Back
        </button>
        <button type="button" onClick={onResend} disabled={busy} style={linkBtn(colors.muted)}>
          Send a new code
        </button>
      </div>
    </div>
  );
}

const linkBtn = (color) => ({
  background: "none",
  border: "none",
  padding: 0,
  color,
  cursor: "pointer",
  fontSize: "13px",
  fontWeight: 700,
  fontFamily: "inherit",
  textDecoration: "underline",
});
