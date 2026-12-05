"use client";

import { useEffect } from "react";
import { usePathname } from "next/navigation";
import { trackEvent } from "../utils/visitTracking";

const WHATSAPP_LINK = /(^|\.)(wa\.me|whatsapp\.com)$/i;

/** Sends one page view per route change and records clicks on any WhatsApp link. */
export default function VisitTracker() {
  const pathname = usePathname();

  useEffect(() => {
    // Wait a tick so document.title reflects the new page.
    const timer = setTimeout(() => trackEvent("pageview"), 300);
    return () => clearTimeout(timer);
  }, [pathname]);

  useEffect(() => {
    const onClick = (e) => {
      const link = e.target?.closest?.("a[href]");
      if (!link) return;
      try {
        if (WHATSAPP_LINK.test(new URL(link.href).hostname)) trackEvent("whatsapp_click");
      } catch {
        /* ignore malformed links */
      }
    };
    document.addEventListener("click", onClick, true);
    return () => document.removeEventListener("click", onClick, true);
  }, []);

  return null;
}
