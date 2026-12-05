"use client";

import { useEffect, useRef, useState } from "react";

/**
 * Fades/slides its children in when scrolled into view.
 * Server HTML is always visible (crawlers and no-JS users see everything); only content that
 * starts below the fold is hidden on mount and revealed on scroll. Honours reduced motion.
 */
export default function Reveal({ as: Tag = "div", delay = 0, from = "up", className = "", style, children, ...rest }) {
  const ref = useRef(null);
  const [state, setState] = useState("shown");

  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === "undefined") return undefined;
    if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return undefined;
    if (el.getBoundingClientRect().top < window.innerHeight * 0.92) return undefined;

    setState("armed");
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setState("revealed");
          observer.disconnect();
        }
      },
      { rootMargin: "0px 0px -8% 0px", threshold: 0.12 }
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <Tag
      ref={ref}
      className={`rk-reveal rk-from-${from} is-${state} ${className}`.trim()}
      style={{ ...style, transitionDelay: state === "revealed" ? `${delay}ms` : undefined }}
      {...rest}
    >
      {children}
    </Tag>
  );
}
