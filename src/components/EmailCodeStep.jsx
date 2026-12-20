"use client";

// Enter the 6-digit code emailed to verify an address. Used at signup, at login for accounts
// that haven't verified yet, and in the reminder for older accounts.
import { useEffect, useState } from "react";
import toast from "react-hot-toast";

const RESEND_WAIT = 60;

export default function EmailCodeStep({
  emailHint,
  title = "Verify your email",
  intro,
  submitLabel = "Verify email",
  onVerify,
  onResend,
  onCancel,
  cancelLabel = "Back",
  compact = false,
}) {
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [wait, setWait] = useState(RESEND_WAIT);

  useEffect(() => {
    if (wait <= 0) return undefined;
    const t = setTimeout(() => setWait((w) => w - 1), 1000);
    return () => clearTimeout(t);
  }, [wait]);

  const verify = async () => {
    if (!/^\d{6}$/.test(code)) {
      toast.error("Enter the 6-digit code from the email");
      return;
    }
    setBusy(true);
    try {
      await onVerify(code);
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't check the code. Try again.");
      setCode("");
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setWait(RESEND_WAIT);
    try {
      const data = await onResend();
      toast.success(data?.message || "A new code is on its way.");
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't send a new code. Try again in a minute.");
      setWait(0);
    }
  };

  return (
    <div style={{ color: "#111", fontFamily: "'DM Sans', sans-serif" }}>
      <h3 style={{ fontSize: compact ? "18px" : "22px", fontWeight: 900, margin: "0 0 6px" }}>{title}</h3>
      <p style={{ color: "#666", fontSize: "14px", lineHeight: 1.6, margin: "0 0 18px" }}>
        {intro || "We sent a 6-digit code to"} <strong style={{ color: "#111", overflowWrap: "anywhere" }}>{emailHint || "your email"}</strong>.
        It expires in 10 minutes. Check your spam folder if you don&apos;t see it.
      </p>

      <label htmlFor="rk-email-code" style={{ display: "block", fontSize: "12px", fontWeight: 800, letterSpacing: "0.6px", textTransform: "uppercase", color: "#777", marginBottom: "8px" }}>
        Code
      </label>
      <input
        id="rk-email-code"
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
          padding: "13px 16px",
          fontSize: "26px",
          fontWeight: 900,
          letterSpacing: "10px",
          textAlign: "center",
          fontFamily: "monospace",
          background: "#fff",
          color: "#111",
          border: "2px solid #e0e0e0",
          borderRadius: "10px",
          outline: "none",
          marginBottom: "16px",
        }}
      />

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
        {busy ? "Checking…" : submitLabel}
      </button>

      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap", marginTop: "14px", fontSize: "13px" }}>
        <button
          type="button"
          onClick={resend}
          disabled={wait > 0}
          style={{ padding: 0, border: "none", background: "none", color: wait > 0 ? "#999" : "#111", fontWeight: 700, textDecoration: wait > 0 ? "none" : "underline", cursor: wait > 0 ? "default" : "pointer", fontFamily: "inherit" }}
        >
          {wait > 0 ? `Send a new code in ${wait}s` : "Send a new code"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            style={{ padding: 0, border: "none", background: "none", color: "#555", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            {cancelLabel}
          </button>
        )}
      </div>
    </div>
  );
}
