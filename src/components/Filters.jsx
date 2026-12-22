"use client";

// The Filter button used across the shop and admin: opens a panel of dropdowns and date boxes.
import { useEffect, useId, useRef, useState } from "react";
import { Funnel } from "lucide-react";
import Dropdown from "./Dropdown";
import { countActiveFilters, defaultFilters } from "../utils/listFilters";

const PANEL_WIDTH = 260;
const EDGE = 12;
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

/**
 * countFor(key, value), when given, is how many items that choice would show, with the other
 * filters as they are now. It appears beside each choice.
 */
export function FilterMenu({ groups, values, onChange, align = "right", countFor }) {
  const [open, setOpen] = useState(false);
  const [panel, setPanel] = useState({ left: 0, width: PANEL_WIDTH });
  const rootRef = useRef(null);
  const buttonRef = useRef(null);
  const panelId = useId();
  const active = countActiveFilters(groups, values);

  // Lines the panel up with the button, but never past either edge of the screen
  const toggle = () => {
    const box = buttonRef.current.getBoundingClientRect();
    const screen = document.documentElement.clientWidth;
    const width = Math.min(PANEL_WIDTH, screen - EDGE * 2);
    const wanted = align === "left" ? box.left : box.right - width;
    const left = Math.min(Math.max(wanted, EDGE), screen - EDGE - width);
    setPanel({ left: left - box.left, width });
    setOpen((v) => !v);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      // An open dropdown's list is drawn on <body>, outside this panel, but belongs to it
      if (rootRef.current?.contains(e.target) || e.target.closest?.("[data-dropdown-list]")) return;
      setOpen(false);
    };
    const onKeyDown = (e) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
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
        onClick={toggle}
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
            left: `${panel.left}px`,
            zIndex: 30,
            width: `${panel.width}px`,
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
          {groups.filter((group) => !group.showWhen || group.showWhen(values)).map((group) => (
            <div key={group.key} style={{ display: "grid", gap: "5px", fontSize: "11px", fontWeight: "800", color: "#555", fontFamily: FONT }}>
              <span aria-hidden="true">{group.label}</span>
              {group.type === "date" ? (
                <input
                  type="date"
                  aria-label={group.label}
                  value={values[group.key] || ""}
                  onChange={(e) => onChange({ ...values, [group.key]: e.target.value })}
                  style={{ width: "100%", boxSizing: "border-box", padding: "9px 12px", border: "1px solid #ddd", borderRadius: "8px", background: "white", color: "#111", fontSize: "13px", fontWeight: "600", fontFamily: FONT }}
                />
              ) : (
                <Dropdown
                  ariaLabel={group.label}
                  value={values[group.key]}
                  options={countFor ? group.options.map((o) => ({ ...o, count: countFor(group.key, o.value) })) : group.options}
                  onChange={(next) => onChange({ ...values, [group.key]: next })}
                  style={{ width: "100%" }}
                />
              )}
            </div>
          ))}
          <button
            type="button"
            disabled={!active}
            onClick={() => onChange(defaultFilters(groups))}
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
