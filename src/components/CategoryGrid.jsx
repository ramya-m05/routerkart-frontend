"use client";

import Link from "next/link";
import { Cable, Cctv, Router, Tv, Waypoints, Wrench } from "lucide-react";
import Reveal from "./Reveal";
import { categoryHref } from "../utils/seo";

const CATEGORIES = [
  { name: "GPON / ONT", label: "GPON & XPON ONT", icon: Waypoints, desc: "FTTH fiber routers", tint: "#5EEAD4" },
  { name: "Router", label: "Wi-Fi Routers", icon: Router, desc: "Wi-Fi 6, mesh & more", tint: "#FEE12B" },
  { name: "Fiber Cable", label: "Fiber Cables", icon: Cable, desc: "Patch cords & drop cables", tint: "#93C5FD" },
  { name: "Fiber Tools", label: "Fiber Tools", icon: Wrench, desc: "Splicers, cleavers, meters", tint: "#86EFAC" },
  { name: "Security", label: "Security & CCTV", icon: Cctv, desc: "Cameras & NVRs", tint: "#FCA5A5" },
  { name: "Streaming Device", label: "Streaming Devices", icon: Tv, desc: "Boxes & dongles", tint: "#C4B5FD" },
];

export default function CategoryGrid() {
  return (
    <ul className="rk-cats">
      <style>{css}</style>
      {CATEGORIES.map((cat, i) => (
        <Reveal as="li" key={cat.name} delay={i * 70} from="zoom">
          <Link
            href={categoryHref(cat.name)}
            className="rk-cat"
            style={{ "--tint": cat.tint }}
          >
            <span className="rk-cat-icon">
              <cat.icon size={24} aria-hidden="true" />
            </span>
            <span className="rk-cat-text">
              <span className="rk-cat-name">{cat.label}</span>
              <span className="rk-cat-desc">{cat.desc}</span>
            </span>
            <span className="rk-cat-arrow" aria-hidden="true">→</span>
          </Link>
        </Reveal>
      ))}
    </ul>
  );
}

const css = `
.rk-cats {
  list-style: none; margin: 0; padding: 0;
  display: grid; gap: 14px;
  grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
}
@media (max-width: 767px) { .rk-cats { grid-template-columns: 1fr 1fr; gap: 10px; } }
.rk-cat {
  position: relative; overflow: hidden;
  display: flex; align-items: center; gap: 14px;
  padding: 16px 18px; border-radius: 16px;
  background: #fff; border: 1px solid #ececec;
  text-decoration: none; color: #111;
  box-shadow: 0 2px 10px rgba(0,0,0,0.04);
  transition: transform .25s ease, box-shadow .25s ease, border-color .25s ease;
}
.rk-cat::before {
  content: ""; position: absolute; right: -40px; bottom: -70px; width: 140px; height: 140px;
  border-radius: 50%; background: var(--tint); opacity: .18; transition: transform .45s ease, opacity .3s ease;
}
.rk-cat:hover { transform: translateY(-4px); box-shadow: 0 14px 30px -12px rgba(0,0,0,0.25); border-color: var(--tint); }
.rk-cat:hover::before { transform: scale(1.6); opacity: .28; }
.rk-cat-icon {
  position: relative; flex-shrink: 0; width: 46px; height: 46px; border-radius: 12px;
  display: grid; place-items: center; background: #111; color: var(--tint);
  transition: transform .3s cubic-bezier(.3,1.6,.5,1);
}
.rk-cat:hover .rk-cat-icon { transform: rotate(-8deg) scale(1.08); }
.rk-cat-text { position: relative; display: flex; flex-direction: column; min-width: 0; }
.rk-cat-name { font-weight: 800; font-size: 14px; letter-spacing: -0.2px; }
.rk-cat-desc { font-size: 11px; color: #777; margin-top: 2px; }
.rk-cat-arrow { position: relative; margin-left: auto; font-weight: 800; opacity: 0; transform: translateX(-6px); transition: all .25s ease; }
.rk-cat:hover .rk-cat-arrow { opacity: 1; transform: none; }
@media (max-width: 767px) {
  .rk-cat { flex-direction: column; align-items: flex-start; gap: 10px; padding: 14px; }
  .rk-cat-icon { width: 40px; height: 40px; }
  .rk-cat-name { font-size: 13px; }
  .rk-cat-arrow { display: none; }
}
@media (prefers-reduced-motion: reduce) {
  .rk-cat, .rk-cat::before, .rk-cat-icon, .rk-cat-arrow { transition: none; }
}
`;
