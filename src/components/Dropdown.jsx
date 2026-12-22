"use client";

// The site's dropdown. Replaces the browser's own <select> so the open list matches the design.
//   <Dropdown ariaLabel="Status" value={v} options={[{ value, label, color? }]} onChange={setV} />
// onChange gets the new value, and only when it changed. `style` sizes the closed button.
// The list is drawn on <body>, so cards and tables with clipped edges can't cut it off.
import { useCallback, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Check, ChevronDown } from "lucide-react";

const FONT = "'DM Sans', sans-serif";
const MAX_HEIGHT = 360;
const GAP = 6;
const EDGE = 8;

/* One full border value: mixing `border` with a changing `borderColor` leaves the old colour behind. */
const splitStyle = ({ border = "1px solid #ddd", borderColor, outline, ...rest } = {}) => {
  const [width, line, color] = border.split(" ");
  return { rest, borderWith: (override) => `${width} ${line} ${override || borderColor || color}` };
};

const Dot = ({ color }) => (
  <span aria-hidden="true" style={{ width: "8px", height: "8px", borderRadius: "50%", background: color, flexShrink: 0 }} />
);

export default function Dropdown({ value, options, onChange, ariaLabel, placeholder = "Select", disabled = false, style }) {
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const [place, setPlace] = useState(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const typed = useRef({ text: "", at: 0 });
  const id = useId();

  const { rest, borderWith } = splitStyle(style);

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  const measure = useCallback(() => {
    const box = buttonRef.current?.getBoundingClientRect();
    if (!box) return;
    const below = window.innerHeight - box.bottom - GAP - EDGE;
    const above = box.top - GAP - EDGE;
    const up = below < 200 && above > below;
    const maxWidth = Math.min(Math.max(box.width, 320), window.innerWidth - EDGE * 2);
    setPlace({
      ...(up ? { bottom: window.innerHeight - box.top + GAP } : { top: box.bottom + GAP }),
      // Opens from the right edge when the button sits in the right half of the screen
      ...(box.left + box.width / 2 > window.innerWidth / 2
        ? { right: Math.max(EDGE, document.documentElement.clientWidth - box.right) }
        : { left: Math.max(EDGE, box.left) }),
      minWidth: Math.min(box.width, maxWidth),
      maxWidth,
      maxHeight: Math.min(MAX_HEIGHT, Math.max(120, up ? above : below)),
    });
  }, []);

  const openList = () => {
    if (disabled) return;
    measure();
    setActive(Math.max(0, selectedIndex));
    setOpen(true);
  };

  const choose = (index) => {
    const option = options[index];
    setOpen(false);
    buttonRef.current?.focus();
    if (option && option.value !== value) onChange(option.value);
  };

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (e) => {
      if (!buttonRef.current?.contains(e.target) && !listRef.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", onPointerDown);
    window.addEventListener("scroll", measure, true);
    window.addEventListener("resize", measure);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      window.removeEventListener("scroll", measure, true);
      window.removeEventListener("resize", measure);
    };
  }, [open, measure]);

  useEffect(() => {
    if (open) listRef.current?.children[active]?.scrollIntoView({ block: "nearest" });
  }, [open, active]);

  const findTyped = (key) => {
    const now = Date.now();
    typed.current = { text: (now - typed.current.at < 700 ? typed.current.text : "") + key.toLowerCase(), at: now };
    return options.findIndex((o) => o.label.toLowerCase().startsWith(typed.current.text));
  };

  const onKeyDown = (e) => {
    const last = options.length - 1;
    if (e.key === "Tab") return setOpen(false);
    if (e.key === "Escape") {
      if (!open) return;
      e.preventDefault(); // tells a surrounding filter panel that this Escape is used up
      return setOpen(false);
    }
    if (["ArrowDown", "ArrowUp", "Home", "End", "Enter", " "].includes(e.key)) {
      e.preventDefault();
      if (!open) return openList();
      if (e.key === "ArrowDown") setActive((i) => Math.min(last, i + 1));
      else if (e.key === "ArrowUp") setActive((i) => Math.max(0, i - 1));
      else if (e.key === "Home") setActive(0);
      else if (e.key === "End") setActive(last);
      else choose(active);
      return;
    }
    if (e.key.length === 1 && !e.ctrlKey && !e.metaKey && !e.altKey) {
      const match = findTyped(e.key);
      if (!open) openList();
      if (match >= 0) setActive(match);
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        role="combobox"
        className="rk-dropdown"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={`${id}-list`}
        aria-activedescendant={open ? `${id}-${active}` : undefined}
        disabled={disabled}
        onClick={() => (open ? setOpen(false) : openList())}
        onKeyDown={onKeyDown}
        style={{
          padding: "10px 12px",
          borderRadius: "8px",
          background: "white",
          color: "#111",
          fontSize: "13px",
          fontWeight: "600",
          fontFamily: FONT,
          ...rest,
          border: borderWith(open && "#111"),
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "10px",
          minWidth: 0,
          textAlign: "left",
          cursor: disabled ? "not-allowed" : "pointer",
          opacity: disabled ? 0.6 : 1,
        }}
      >
        <span style={{ display: "flex", alignItems: "center", gap: "8px", minWidth: 0 }}>
          {selected?.color && <Dot color={selected.color} />}
          <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", color: selected ? "inherit" : "#777" }}>
            {selected?.label ?? placeholder}
            {typeof selected?.count === "number" && ` (${selected.count.toLocaleString("en-IN")})`}
          </span>
        </span>
        <ChevronDown
          size={16}
          aria-hidden="true"
          style={{ flexShrink: 0, color: "#666", transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none" }}
        />
      </button>

      {open && place && createPortal(
        <div
          ref={listRef}
          id={`${id}-list`}
          role="listbox"
          aria-label={ariaLabel}
          data-dropdown-list=""
          style={{
            position: "fixed",
            zIndex: 10000,
            ...place,
            boxSizing: "border-box",
            overflowY: "auto",
            overscrollBehavior: "contain",
            padding: "6px",
            background: "white",
            border: "1px solid #e5e5e5",
            borderRadius: "10px",
            boxShadow: "0 12px 32px rgba(0,0,0,0.16)",
            fontFamily: FONT,
          }}
        >
          {options.map((o, i) => {
            const isSelected = i === selectedIndex;
            return (
              <div
                key={o.value}
                id={`${id}-${i}`}
                role="option"
                aria-selected={isSelected}
                onPointerMove={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => choose(i)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "9px",
                  padding: "10px",
                  borderRadius: "6px",
                  background: isSelected ? "#FEE12B" : i === active ? "#F3F3F0" : "transparent",
                  outline: isSelected && i === active ? "2px solid #111" : "none",
                  outlineOffset: "-2px",
                  color: "#111",
                  fontSize: "13px",
                  fontWeight: isSelected ? "800" : "600",
                  lineHeight: 1.35,
                  cursor: "pointer",
                }}
              >
                {o.color && <Dot color={o.color} />}
                <span style={{ flex: 1, minWidth: 0, overflowWrap: "anywhere" }}>{o.label}</span>
                {typeof o.count === "number" && (
                  <span style={{ flexShrink: 0, color: isSelected ? "#111" : "#666", fontWeight: 700, fontVariantNumeric: "tabular-nums" }}>
                    {o.count.toLocaleString("en-IN")}
                  </span>
                )}
                {isSelected && <Check size={15} aria-hidden="true" style={{ flexShrink: 0 }} />}
              </div>
            );
          })}
        </div>,
        document.body
      )}
    </>
  );
}
