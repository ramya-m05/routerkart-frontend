"use client";

// Filter icon used across the shop and admin.
//   FilterMenu  - a button that opens the filters, for lists that had none on screen
//   FilterLabel - the icon beside filters that are already visible
import { useEffect, useId, useRef, useState } from "react";
import { Funnel } from "lucide-react";
import { countActiveFilters } from "../utils/listFilters";

const FONT = "'DM Sans', sans-serif";

function CountBadge({ count }) {
  if (!count) return null;
  return (
    <span
      style={{
        minWidth: "18px",
        height: "18px",
        padding: "0 5px",
        boxSizing: "border-box",
        borderRadius: "9px",
        background: "#FEE12B",
        color: "#111",
        fontSize: "11px",
        fontWeight: "900",
        lineHeight: "18px",
        textAlign: "center",
      }}
    >
      {count}
    </span>
  );
}

export function FilterMenu({ groups, values, onChange, align = "right" }) {
  const [open, setOpen] = useState(false);
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const active = countActiveFilters(groups, values);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (!rootRef.current?.contains(e.target)) setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key !== "Escape") return;
      setOpen(false);
      buttonRef.current?.focus();
    };
    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  return (
    <div ref={rootRef} style={{ position: "relative", flexShrink: 0 }}>
      <button
        ref={buttonRef}
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        aria-controls={panelId}
        aria-label={active ? `Filters, ${active} applied` : "Filters"}
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "7px",
          minHeight: "36px",
          padding: "0 13px",
          border: `1px solid ${open || active ? "#111" : "#ddd"}`,
          borderRadius: "8px",
          background: open || active ? "#111" : "white",
          color: open || active ? "white" : "#111",
          fontSize: "12px",
          fontWeight: "800",
          cursor: "pointer",
          fontFamily: FONT,
        }}
      >
        <Funnel size={15} aria-hidden="true" />
        Filter
        <CountBadge count={active} />
      </button>

      {open && (
        <div
          id={panelId}
          role="group"
          aria-label="Filters"
          style={{
            position: "absolute",
            top: "calc(100% + 8px)",
            [align]: 0,
            zIndex: 30,
            width: "min(260px, calc(100vw - 48px))",
            boxSizing: "border-box",
            padding: "16px",
            background: "white",
            border: "1px solid #e5e5e5",
            borderRadius: "10px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.14)",
            display: "grid",
            gap: "12px",
            textAlign: "left",
          }}
        >
          {groups.map((group) => (
            <label key={group.key} style={{ display: "grid", gap: "5px", fontSize: "11px", fontWeight: "800", color: "#555", fontFamily: FONT }}>
              {group.label}
              <select
                value={values[group.key]}
                onChange={(e) => onChange({ ...values, [group.key]: e.target.value })}
                style={{
                  width: "100%",
                  padding: "9px 10px",
                  border: "1px solid #ddd",
                  borderRadius: "7px",
                  background: "white",
                  color: "#111",
                  fontSize: "13px",
                  fontWeight: "600",
                  fontFamily: FONT,
                }}
              >
                {group.options.map((o) => (
                  <option key={o.value} value={o.value}>{o.label}</option>
                ))}
              </select>
            </label>
          ))}
          <button
            type="button"
            disabled={!active}
            onClick={() => onChange(Object.fromEntries(groups.map((g) => [g.key, g.options[0].value])))}
            style={{
              padding: "9px",
              border: "none",
              borderRadius: "7px",
              background: active ? "#FEE12B" : "#f3f3f1",
              color: active ? "#111" : "#777",
              fontSize: "12px",
              fontWeight: "800",
              cursor: active ? "pointer" : "default",
              fontFamily: FONT,
            }}
          >
            Clear filters
          </button>
        </div>
      )}
    </div>
  );
}

export function FilterLabel({ count = 0, onClear }) {
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: "7px", flexShrink: 0, fontSize: "12px", fontWeight: "800", color: "#111", fontFamily: FONT }}>
      <Funnel size={15} aria-hidden="true" />
      Filter
      <CountBadge count={count} />
      {count > 0 && onClear && (
        <button
          type="button"
          onClick={onClear}
          style={{ padding: "4px 2px", border: "none", background: "none", color: "#555", fontSize: "12px", fontWeight: "700", textDecoration: "underline", cursor: "pointer", fontFamily: FONT }}
        >
          Clear
        </button>
      )}
    </span>
  );
}
