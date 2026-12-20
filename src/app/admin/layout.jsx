"use client";

// Two-column admin shell: a fixed sidebar on the left, the page on the right.
// On phones the sidebar becomes a slide-in menu opened from a top bar.
// The login page and non-admin sessions render without it (each page keeps its own guard).
import { useCallback, useEffect, useRef, useState } from "react";
import { Menu, X } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import API from "../../services/api";
import { getToken, getUser, clearStorageKeepDevice } from "../../utils/auth";

// Items marked `panel` open a section of the dashboard page (/admin?panel=...).
const NAV = [
  { href: "/admin", label: "Dashboard", icon: "▦" },
  { href: "/admin/orders", label: "Orders", icon: "📦", badge: "orders" },
  { href: "/admin?panel=leads", panel: "leads", label: "Enquiries & Leads", icon: "✉", badge: "leads" },
  { href: "/admin?panel=categories", panel: "categories", label: "Categories", icon: "🏷" },
  { href: "/admin?panel=customers", panel: "customers", label: "Customers", icon: "👥" },
  { href: "/admin/visitors", label: "Site Visitors", icon: "🌐" },
  { href: "/admin/settings", label: "Delivery Settings", icon: "⚙" },
];

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [isAdmin, setIsAdmin] = useState(false);
  const [panel, setPanel] = useState("");
  const [counts, setCounts] = useState({ orders: 0, leads: 0 });
  const [menuOpen, setMenuOpen] = useState(false);
  const menuButtonRef = useRef(null);
  const sideRef = useRef(null);

  const closeMenu = useCallback((returnFocus = false) => {
    setMenuOpen(false);
    if (returnFocus) menuButtonRef.current?.focus();
  }, []);

  // While the phone menu is open: Escape closes it, and the page behind does not scroll
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (e) => e.key === "Escape" && closeMenu(true);
    const { overflow } = document.body.style;
    document.body.style.overflow = "hidden";
    document.addEventListener("keydown", onKeyDown);
    sideRef.current?.querySelector("a, button")?.focus();
    return () => {
      document.body.style.overflow = overflow;
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [menuOpen, closeMenu]);

  useEffect(() => {
    const user = getUser();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- auth is only readable in the browser
    setIsAdmin(Boolean(getToken() && user?.role === "admin"));
    setPanel(new URLSearchParams(window.location.search).get("panel") || "");
  }, [pathname]);

  const loadCounts = useCallback(async () => {
    const [orders, leads] = await Promise.allSettled([
      API.get("/orders/admin/unseen-count"),
      API.get("/enquiries/admin"),
    ]);
    setCounts({
      orders: orders.status === "fulfilled" ? Number(orders.value.data?.unseenCount || 0) : 0,
      leads: leads.status === "fulfilled" ? Number(leads.value.data?.counts?.new || 0) : 0,
    });
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    const first = setTimeout(loadCounts, 0);
    const timer = setInterval(loadCounts, 60_000);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [isAdmin, loadCounts]);

  if (pathname === "/admin/login" || !isAdmin) return children;

  const isActive = (item) => {
    if (item.panel) return pathname === "/admin" && panel === item.panel;
    if (item.href === "/admin") return pathname === "/admin" && !panel;
    return pathname.startsWith(item.href);
  };

  const go = (item) => (e) => {
    closeMenu();
    // Already on the dashboard: switch section without a reload.
    if (pathname === "/admin" && (item.panel || item.href === "/admin")) {
      e.preventDefault();
      window.history.replaceState(null, "", item.href);
      setPanel(item.panel || "");
      window.dispatchEvent(new CustomEvent("rk-admin-panel", { detail: item.panel || "" }));
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const logout = () => {
    closeMenu();
    clearStorageKeepDevice();
    router.push("/admin/login");
  };

  return (
    <div className="rk-admin">
      <style>{css}</style>
      <div className="rk-topbar">
        <Link href="/admin" className="rk-side-brand" onClick={go(NAV[0])}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ROUTERKART_logo2.png" alt="RouterKart" width="132" height="32" />
          <span>Admin</span>
        </Link>
        <button
          ref={menuButtonRef}
          type="button"
          className="rk-menu-button"
          aria-label={counts.orders + counts.leads > 0 ? `Menu, ${counts.orders + counts.leads} new` : "Menu"}
          aria-expanded={menuOpen}
          aria-controls="rk-admin-menu"
          onClick={() => setMenuOpen(true)}
        >
          <Menu size={22} aria-hidden="true" />
          {counts.orders + counts.leads > 0 && <span className="rk-side-badge">{counts.orders + counts.leads}</span>}
        </button>
      </div>
      <div className={menuOpen ? "rk-scrim rk-scrim-on" : "rk-scrim"} onClick={() => closeMenu(true)} aria-hidden="true" />
      <aside
        ref={sideRef}
        id="rk-admin-menu"
        className={menuOpen ? "rk-side rk-side-open" : "rk-side"}
        aria-label="Admin navigation"
      >
        <button type="button" className="rk-menu-close" aria-label="Close menu" onClick={() => closeMenu(true)}>
          <X size={22} aria-hidden="true" />
        </button>
        <Link href="/admin" className="rk-side-brand" onClick={go(NAV[0])}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/ROUTERKART_logo2.png" alt="RouterKart" width="132" height="32" />
          <span>Admin</span>
        </Link>
        <nav className="rk-side-nav">
          {NAV.map((item) => {
            const count = item.badge ? counts[item.badge] : 0;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={go(item)}
                className={isActive(item) ? "rk-side-link rk-on" : "rk-side-link"}
                aria-current={isActive(item) ? "page" : undefined}
              >
                <span className="rk-side-icon" aria-hidden="true">{item.icon}</span>
                <span className="rk-side-label">{item.label}</span>
                {count > 0 && <span className="rk-side-badge">{count}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="rk-side-foot">
          <Link href="/" className="rk-side-link" target="_blank" onClick={() => closeMenu()}>
            <span className="rk-side-icon" aria-hidden="true">↗</span>
            <span className="rk-side-label">View store</span>
          </Link>
          <button type="button" onClick={logout} className="rk-side-link rk-side-logout">
            <span className="rk-side-icon" aria-hidden="true">⏻</span>
            <span className="rk-side-label">Logout</span>
          </button>
        </div>
      </aside>
      <div className="rk-main">{children}</div>
    </div>
  );
}

const css = `
.rk-admin { display: flex; align-items: flex-start; min-height: 100vh; background: #F7F7F5; font-family: 'DM Sans', sans-serif; }
.rk-side { position: sticky; top: 0; flex: 0 0 248px; height: 100vh; box-sizing: border-box; padding: 18px 14px; display: flex; flex-direction: column; gap: 14px; background: #fff; border-right: 1px solid #ececec; overflow-y: auto; }
.rk-side-brand { display: flex; align-items: center; gap: 8px; padding: 4px 10px 12px; border-bottom: 1px solid #f0f0f0; text-decoration: none; }
.rk-side-brand img { height: 30px; width: auto; }
.rk-side-brand span { font-size: 11px; font-weight: 900; letter-spacing: 2px; text-transform: uppercase; color: #111; background: #FEE12B; padding: 2px 7px; border-radius: 5px; }
.rk-side-nav { display: flex; flex-direction: column; gap: 4px; flex: 1; }
.rk-side-link { display: flex; align-items: center; gap: 12px; width: 100%; padding: 11px 12px; border-radius: 12px; border: 1px solid transparent; background: none; color: #222; font: 700 15px 'DM Sans', sans-serif; text-decoration: none; cursor: pointer; text-align: left; box-sizing: border-box; transition: background .15s ease; }
.rk-side-link:hover { background: #F6F6F3; }
.rk-side-link.rk-on { background: #111; color: #FEE12B; box-shadow: 0 6px 16px -8px rgba(0,0,0,.45); }
.rk-side-icon { width: 22px; text-align: center; font-size: 17px; line-height: 1; }
.rk-side-label { flex: 1; }
.rk-side-badge { background: #ef4444; color: #fff; font-size: 11px; font-weight: 900; padding: 2px 8px; border-radius: 999px; }
.rk-side-foot { display: flex; flex-direction: column; gap: 4px; padding-top: 12px; border-top: 1px solid #f0f0f0; }
.rk-side-logout { color: #dc2626; }
.rk-main { flex: 1; min-width: 0; }
.rk-topbar, .rk-scrim, .rk-menu-close { display: none; }
@media (max-width: 900px) {
  .rk-admin { flex-direction: column; align-items: stretch; }
  .rk-topbar { position: sticky; top: 0; z-index: 60; display: flex; align-items: center; justify-content: space-between; gap: 12px; padding: 10px 12px 10px 16px; background: #fff; border-bottom: 1px solid #ececec; }
  .rk-topbar .rk-side-brand { border: 0; padding: 0; }
  .rk-topbar .rk-side-brand img { height: 28px; }
  .rk-menu-button { position: relative; display: inline-flex; align-items: center; justify-content: center; width: 44px; height: 44px; border: 1px solid #e5e5e5; border-radius: 12px; background: #fff; color: #111; cursor: pointer; }
  .rk-menu-button .rk-side-badge { position: absolute; top: -6px; right: -6px; padding: 1px 6px; }
  .rk-scrim { display: block; position: fixed; inset: 0; z-index: 70; background: rgba(0,0,0,.45); opacity: 0; pointer-events: none; transition: opacity .2s ease; }
  .rk-scrim-on { opacity: 1; pointer-events: auto; }
  .rk-side { position: fixed; top: 0; left: 0; bottom: 0; z-index: 80; width: min(300px, 86vw); height: 100%; padding-top: 14px; border-right: 1px solid #ececec; box-shadow: 0 0 40px rgba(0,0,0,.25); transform: translateX(-105%); visibility: hidden; transition: transform .22s ease, visibility 0s linear .22s; }
  .rk-side-open { transform: none; visibility: visible; transition: transform .22s ease; }
  .rk-menu-close { display: inline-flex; align-self: flex-end; align-items: center; justify-content: center; width: 40px; height: 40px; margin: -4px -2px -8px 0; border: 0; border-radius: 10px; background: none; color: #111; cursor: pointer; }
}
@media (max-width: 900px) and (prefers-reduced-motion: reduce) {
  .rk-side, .rk-side-open, .rk-scrim { transition: none; }
}
`;
