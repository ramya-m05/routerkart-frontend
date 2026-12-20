"use client";

// Reminds signed-in customers whose email isn't verified yet (accounts from before verification
// existed) to verify it with an emailed code. "Later" hides it for 3 days. The profile page can
// open it any time with: window.dispatchEvent(new Event("rk-verify-email")).
import { useCallback, useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import Link from "next/link";
import toast from "react-hot-toast";
import API from "../services/api";
import EmailCodeStep from "./EmailCodeStep";
import { getToken, getUser } from "../utils/auth";

const HIDDEN_ON = ["/admin", "/login", "/signup", "/forgot-password", "/checkout"];
const LATER_MS = 3 * 24 * 60 * 60 * 1000;
const laterKey = (email) => `rk_verify_email_later:${email}`;
export const VERIFIED_EVENT = "rk-email-verified";

const read = (key) => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const write = (key, value) => {
  try { localStorage.setItem(key, value); } catch { /* storage unavailable */ }
};

/** Keeps the saved user in step with the account, so the reminder doesn't come back. */
function saveVerified(value) {
  const user = getUser();
  if (user) write("user", JSON.stringify({ ...user, emailVerified: value }));
}

export default function VerifyEmailReminder() {
  const pathname = usePathname() || "";
  const [open, setOpen] = useState(false);
  const [step, setStep] = useState("ask"); // ask | code
  const [email, setEmail] = useState("");
  const [sending, setSending] = useState(false);

  const show = useCallback((address) => {
    setEmail(address);
    setStep("ask");
    setOpen(true);
  }, []);

  // Asked for from the profile page
  useEffect(() => {
    const onAsk = () => {
      const user = getUser();
      if (getToken() && user?.email) show(user.email);
    };
    window.addEventListener("rk-verify-email", onAsk);
    return () => window.removeEventListener("rk-verify-email", onAsk);
  }, [show]);

  // Shown by itself a few seconds after a page opens, unless snoozed
  useEffect(() => {
    if (HIDDEN_ON.some((p) => pathname.startsWith(p))) return undefined;
    const user = getUser();
    if (!getToken() || !user?.email || user.role === "admin" || user.emailVerified === true) return undefined;
    if (Number(read(laterKey(user.email))) > Date.now()) return undefined;

    let cancelled = false;
    const timer = setTimeout(async () => {
      let verified = user.emailVerified;
      if (verified === undefined) {
        // Signed in before this existed: ask the account once
        try {
          verified = (await API.get("/users/profile")).data?.emailVerified === true;
          saveVerified(verified);
        } catch {
          return;
        }
      }
      if (!cancelled && verified === false) show(user.email);
    }, 4000);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [pathname, show]);

  const later = useCallback(() => {
    if (email) write(laterKey(email), String(Date.now() + LATER_MS));
    setOpen(false);
  }, [email]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => e.key === "Escape" && later();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, later]);

  const finished = () => {
    saveVerified(true);
    window.dispatchEvent(new Event(VERIFIED_EVENT));
    setOpen(false);
  };

  const sendCode = async () => {
    setSending(true);
    try {
      const { data } = await API.post("/users/verify-email/send");
      if (data.alreadyVerified) {
        toast.success("Your email is already verified.");
        finished();
        return data;
      }
      setStep("code");
      return data;
    } catch (err) {
      toast.error(err.response?.data?.message || "Couldn't send the code. Try again in a minute.");
      throw err;
    } finally {
      setSending(false);
    }
  };

  if (!open) return null;

  return (
    <>
      <div onClick={later} aria-hidden="true" style={{ position: "fixed", inset: 0, background: "rgba(0,0,0,0.45)", zIndex: 9998 }} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="rk-verify-title"
        style={{
          position: "fixed",
          left: "16px",
          right: "16px",
          top: "50%",
          transform: "translateY(-50%)",
          maxWidth: "420px",
          maxHeight: "calc(100vh - 32px)",
          overflowY: "auto",
          margin: "0 auto",
          boxSizing: "border-box",
          background: "white",
          borderRadius: "16px",
          padding: "clamp(20px, 5vw, 28px)",
          zIndex: 9999,
          boxShadow: "0 20px 60px rgba(0,0,0,0.3)",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <button
          type="button"
          onClick={later}
          aria-label="Remind me later"
          style={{ position: "absolute", top: "10px", right: "12px", width: "36px", height: "36px", border: "none", background: "none", color: "#777", fontSize: "20px", cursor: "pointer" }}
        >
          ✕
        </button>

        {step === "ask" ? (
          <>
            <h3 id="rk-verify-title" style={{ fontSize: "20px", fontWeight: 900, color: "#111", margin: "0 36px 8px 0" }}>
              Please verify your email
            </h3>
            <p style={{ color: "#555", fontSize: "14px", lineHeight: 1.6, margin: "0 0 6px" }}>
              Your order updates and password reset codes go to:
            </p>
            <p style={{ fontSize: "15px", fontWeight: 800, color: "#111", margin: "0 0 14px", overflowWrap: "anywhere" }}>{email}</p>
            <p style={{ color: "#555", fontSize: "14px", lineHeight: 1.6, margin: "0 0 20px" }}>
              We&apos;ll email a 6-digit code to confirm it&apos;s yours. Wrong address?{" "}
              <Link href="/profile" onClick={later} style={{ color: "#111", fontWeight: 800, textDecoration: "underline" }}>
                Change it in My Account
              </Link>
              .
            </p>
            <button
              type="button"
              onClick={() => sendCode().catch(() => {})}
              disabled={sending}
              style={{ width: "100%", padding: "14px", background: "#FEE12B", color: "#111", border: "none", borderRadius: "8px", fontWeight: 800, fontSize: "15px", cursor: sending ? "not-allowed" : "pointer", opacity: sending ? 0.7 : 1, fontFamily: "inherit" }}
            >
              {sending ? "Sending…" : "Send code"}
            </button>
            <button
              type="button"
              onClick={later}
              style={{ width: "100%", marginTop: "10px", padding: "12px", background: "none", color: "#555", border: "none", fontWeight: 700, fontSize: "14px", cursor: "pointer", fontFamily: "inherit" }}
            >
              Later
            </button>
          </>
        ) : (
          <div id="rk-verify-title">
            <EmailCodeStep
              compact
              emailHint={email}
              onVerify={async (code) => {
                await API.post("/users/verify-email/confirm", { code });
                toast.success("Email verified. Thank you!");
                finished();
              }}
              onResend={sendCode}
              onCancel={later}
              cancelLabel="Later"
            />
          </div>
        )}
      </div>
    </>
  );
}
