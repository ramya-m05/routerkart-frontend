"use client";

import Dropdown from "./Dropdown";
import { useState, useEffect, useRef } from "react";
import API from "../services/api";
import { getLeadAttribution } from "../utils/visitTracking";
import toast from "react-hot-toast";
import { useIsMobile } from "../hooks/useIsMobile";

function makeEnquiryKey() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `enq-${globalThis.crypto.randomUUID()}`;
  }
  return `enq-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

export default function EnquiryForm({
  products = [],
  source = "homepage",
  defaultType = "bulk_order",
}) {
  const isMobile = useIsMobile();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [enquiryType, setEnquiryType] = useState(defaultType);
  const [selectedProductId, setSelectedProductId] = useState("");
  const [productName, setProductName] = useState("");
  const [quantity, setQuantity] = useState("");
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submittedEnquiry, setSubmittedEnquiry] = useState(null);
  const idempotencyKeyRef = useRef(makeEnquiryKey());

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem("token")) return;
    let cancelled = false;
    API.get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        const user = res.data || {};
        if (user.name) setName((prev) => prev || user.name);
        if (user.email) setEmail((prev) => prev || user.email);
        if (user.phone) setPhone((prev) => prev || user.phone);
      })
      .catch(() => {
        // Prefill is optional; ignore errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const resetSubmissionKey = () => {
    idempotencyKeyRef.current = makeEnquiryKey();
    if (submittedEnquiry) setSubmittedEnquiry(null);
  };

  const handleProductPick = (id) => {
    setSelectedProductId(id);
    const match = (products || []).find((p) => String(p._id) === String(id));
    setProductName(match ? match.name : "");
    resetSubmissionKey();
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (submitting) return;

    const cleanName = name.trim();
    const cleanEmail = email.trim();
    const cleanPhone = phone.trim();
    const cleanMessage = message.trim();

    if (!cleanName || cleanName.length < 2) {
      toast.error("Please enter your name");
      return;
    }
    const phoneDigits = cleanPhone.replace(/\D/g, "");
    const hasPhone = phoneDigits.length >= 10 && phoneDigits.length <= 15;
    const hasEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail);
    if (!hasPhone && !hasEmail) {
      toast.error("Please provide a valid 10-digit phone number or email");
      return;
    }
    if (cleanEmail && !hasEmail) {
      toast.error("Please enter a valid email address");
      return;
    }
    if (!cleanMessage || cleanMessage.length < 5) {
      toast.error("Please describe your enquiry (at least 5 characters)");
      return;
    }

    setSubmitting(true);
    try {
      const res = await API.post("/enquiries", {
        name: cleanName,
        email: cleanEmail,
        phone: cleanPhone,
        company: company.trim(),
        enquiryType,
        productId: selectedProductId || undefined,
        productName: productName.trim(),
        quantity: quantity.trim(),
        message: cleanMessage,
        source,
        idempotencyKey: idempotencyKeyRef.current,
        attribution: getLeadAttribution(),
      });
      setSubmittedEnquiry(res.data?.enquiry || { name: cleanName });
      toast.success(
        res.data?.duplicate
          ? "Enquiry already received. Our team will reach out shortly."
          : "Enquiry submitted! Our team will contact you soon."
      );
      setMessage("");
      setQuantity("");
      idempotencyKeyRef.current = makeEnquiryKey();
    } catch (err) {
      toast.error(
        err?.response?.data?.message || "Could not submit enquiry. Please try again."
      );
    } finally {
      setSubmitting(false);
    }
  };

  const inp = {
    width: "100%",
    padding: "11px 14px",
    border: "2px solid #e5e5e5",
    borderRadius: "8px",
    fontSize: "14px",
    color: "#111",
    background: "#fff",
    outline: "none",
    boxSizing: "border-box",
    fontFamily: "'DM Sans', sans-serif",
  };

  const lbl = {
    display: "block",
    fontSize: "11px",
    fontWeight: "800",
    color: "#555",
    letterSpacing: "0.8px",
    textTransform: "uppercase",
    marginBottom: "6px",
  };

  return (
    <section
      id="enquiry"
      style={{
        margin: isMobile ? "24px 16px" : "44px 40px 20px",
        padding: isMobile ? "24px 18px" : "36px 40px",
        background: "#F7F7F5",
        borderRadius: "16px",
        border: "1px solid #e5e5e5",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      <div
        style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "1fr 1.35fr",
          gap: isMobile ? "24px" : "40px",
          alignItems: "start",
        }}
      >
        <div>
          <span
            style={{
              display: "inline-block",
              background: "#111",
              color: "#FEE12B",
              fontSize: "10px",
              fontWeight: "800",
              letterSpacing: "2px",
              textTransform: "uppercase",
              padding: "4px 10px",
              borderRadius: "4px",
              marginBottom: "12px",
            }}
          >
            Leads &amp; Bulk Enquiry
          </span>
          <h2
            style={{
              fontSize: isMobile ? "24px" : "32px",
              fontWeight: "900",
              color: "#111",
              margin: "0 0 10px",
              letterSpacing: "-0.8px",
              lineHeight: 1.1,
            }}
          >
            Need Bulk Pricing or Product Guidance?
          </h2>
          <p
            style={{
              fontSize: "14px",
              color: "#555",
              lineHeight: 1.6,
              margin: "0 0 18px",
            }}
          >
            ISPs, installers, offices and resellers: send us your requirement and
            our team will follow up with availability, bulk rates and delivery
            timelines.
          </p>
          <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
            {[
              "GPON / XPON & enterprise router bulk pricing",
              "Pan-India GST billing & courier dispatch",
              "Quick response from the RouterKart team",
            ].map((item) => (
              <p
                key={item}
                style={{
                  margin: 0,
                  fontSize: "13px",
                  fontWeight: "600",
                  color: "#333",
                }}
              >
                {item}
              </p>
            ))}
          </div>
        </div>

        <form
          onSubmit={handleSubmit}
          style={{
            background: "#fff",
            padding: isMobile ? "20px 16px" : "26px",
            borderRadius: "12px",
            border: "1px solid #ececec",
            boxShadow: "0 2px 14px rgba(0,0,0,0.04)",
          }}
        >
          {submittedEnquiry && (
            <div
              role="status"
              style={{
                background: "#F0FDF4",
                border: "1px solid #86EFAC",
                borderRadius: "8px",
                padding: "12px 14px",
                marginBottom: "16px",
                fontSize: "13px",
                color: "#166534",
                fontWeight: "600",
              }}
            >
              ✓ Thank you, {submittedEnquiry.name}. Your enquiry has been logged
              with status <strong>New</strong>.
            </div>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div>
              <label style={lbl}>
                Your Name <span style={{ color: "#e53e3e" }}>*</span>
              </label>
              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  resetSubmissionKey();
                }}
                placeholder="Full name"
                style={inp}
              />
            </div>
            <div>
              <label style={lbl}>
                Phone Number <span style={{ color: "#e53e3e" }}>*</span>
              </label>
              <input
                type="tel"
                value={phone}
                onChange={(e) => {
                  setPhone(e.target.value);
                  resetSubmissionKey();
                }}
                placeholder="10-digit mobile number"
                style={inp}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div>
              <label style={lbl}>Email</label>
              <input
                type="email"
                value={email}
                onChange={(e) => {
                  setEmail(e.target.value);
                  resetSubmissionKey();
                }}
                placeholder="you@example.com"
                style={inp}
              />
            </div>
            <div>
              <label style={lbl}>Enquiry Type</label>
              <Dropdown
                ariaLabel="Enquiry type"
                value={enquiryType}
                onChange={(next) => {
                  setEnquiryType(next);
                  resetSubmissionKey();
                }}
                options={[
                  { value: "bulk_order", label: "Bulk Order Quote" },
                  { value: "product", label: "Product Question" },
                  { value: "general", label: "General Support" },
                ]}
                style={inp}
              />
            </div>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: isMobile ? "minmax(0, 1fr)" : "repeat(2, minmax(0, 1fr))",
              gap: "12px",
              marginBottom: "12px",
            }}
          >
            <div>
              <label style={lbl}>Product Context (Optional)</label>
              {products.length > 0 ? (
                <Dropdown
                  ariaLabel="Product"
                  value={selectedProductId}
                  onChange={handleProductPick}
                  options={[
                    { value: "", label: "Select a product or describe below" },
                    ...products.map((p) => ({ value: p._id, label: p.name })),
                  ]}
                  style={inp}
                />
              ) : (
                <input
                  value={productName}
                  onChange={(e) => {
                    setProductName(e.target.value);
                    resetSubmissionKey();
                  }}
                  placeholder="e.g. AX1800 / GPON ONT"
                  style={inp}
                />
              )}
            </div>
            <div>
              <label style={lbl}>
                {enquiryType === "bulk_order"
                  ? "Estimated Quantity"
                  : "Company / ISP (Optional)"}
              </label>
              {enquiryType === "bulk_order" ? (
                <input
                  value={quantity}
                  onChange={(e) => {
                    setQuantity(e.target.value);
                    resetSubmissionKey();
                  }}
                  placeholder="e.g. 25 units"
                  style={inp}
                />
              ) : (
                <input
                  value={company}
                  onChange={(e) => {
                    setCompany(e.target.value);
                    resetSubmissionKey();
                  }}
                  placeholder="Organization name"
                  style={inp}
                />
              )}
            </div>
          </div>

          <div style={{ marginBottom: "14px" }}>
            <label style={lbl}>
              Message / Requirement <span style={{ color: "#e53e3e" }}>*</span>
            </label>
            <textarea
              rows={3}
              value={message}
              onChange={(e) => {
                setMessage(e.target.value);
                resetSubmissionKey();
              }}
              placeholder="Tell us the model, quantity, delivery PIN or question..."
              style={{ ...inp, resize: "vertical" }}
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            style={{
              width: "100%",
              padding: "13px",
              background: "#111",
              color: "#FEE12B",
              border: "none",
              borderRadius: "8px",
              fontWeight: "900",
              fontSize: "14px",
              cursor: submitting ? "not-allowed" : "pointer",
              opacity: submitting ? 0.65 : 1,
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            {submitting ? "Submitting Enquiry..." : "Submit Enquiry →"}
          </button>
        </form>
      </div>
    </section>
  );
}
