"use client";

import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { useEffect, useMemo, useState, useContext, useRef } from "react";
import API from "../../../services/api";
import Navbar from "../../../components/Navbar";
import { CartContext } from "../../../context/CartContext";
import { WishlistContext } from "../../../context/WishlistContext";
import NotifyMeButton, { isOutOfStock } from "../../../components/NotifyMeButton";
import toast from "react-hot-toast";
import { useIsMobile } from "../../../hooks/useIsMobile";
import ProductFaq from "../../../components/ProductFaq";
import ProductDescription from "../../../components/ProductDescription";
import ReviewPhotoPicker from "../../../components/ReviewPhotoPicker";
import { Frown, MessageCircle, Package, TriangleAlert } from "lucide-react";
import { categoryHrefForProduct, productIdFromParam, productPath } from "../../../utils/seo";

const getDeliveryDate = (days = 5) => {
  // Count in India time (UTC+5:30) so the server render (UTC) and the shopper's browser
  // agree on "today"; otherwise the date differs between midnight and 5:30 AM IST.
  const ist = new Date(Date.now() + 330 * 60 * 1000);
  const d = new Date(Date.UTC(ist.getUTCFullYear(), ist.getUTCMonth(), ist.getUTCDate()));
  let remaining = Math.max(1, Number(days) || 5);
  while (remaining > 0) {
    d.setUTCDate(d.getUTCDate() + 1);
    if (d.getUTCDay() !== 0) {
      remaining--;
    }
  }
  return d.toLocaleDateString("en-IN", {
    timeZone: "UTC",
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
};
const discountPct = (orig, sell) =>
  orig > sell ? Math.round(((orig - sell) / orig) * 100) : 0;

/* ─── Star Rating ─────────────────────────── */
function Stars({ value, onChange, size = 18, readonly = false }) {
  const [hover, setHover] = useState(0);
  return (
    <div style={{ display: "flex", gap: "2px" }}>
      {[1, 2, 3, 4, 5].map((s) => (
        <span
          key={s}
          onClick={() => !readonly && onChange?.(s)}
          onMouseEnter={() => !readonly && setHover(s)}
          onMouseLeave={() => !readonly && setHover(0)}
          style={{
            fontSize: `${size}px`,
            cursor: readonly ? "default" : "pointer",
            color: s <= (hover || value) ? "#FEE12B" : "#e0e0e0",
            transition: "color 0.1s",
            lineHeight: 1,
          }}
        >
          ★
        </span>
      ))}
    </div>
  );
}

/* ─── Lightbox with pinch-to-zoom style ───── */
function Lightbox({ images, startIdx, onClose, label = "Product" }) {
  const [idx, setIdx] = useState(startIdx);
  const [scale, setScale] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const isDragging = useRef(false);
  const [isDraggingState, setIsDraggingState] = useState(false);
  const dragOrigin = useRef({ x: 0, y: 0 });

  const go = (n) => {
    setIdx(n);
    setScale(1);
    setPos({ x: 0, y: 0 });
  };
  const prev = () => go((idx - 1 + images.length) % images.length);
  const next = () => go((idx + 1) % images.length);
  const zoomIn = () => setScale((s) => Math.min(s + 0.5, 5));
  const zoomOut = () => {
    setScale((s) => {
      const n = Math.max(s - 0.5, 1);
      if (n === 1) setPos({ x: 0, y: 0 });
      return n;
    });
  };
  const reset = () => {
    setScale(1);
    setPos({ x: 0, y: 0 });
  };

  // Keyboard
  useEffect(() => {
    const h = (e) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") next();
      if (e.key === "ArrowLeft") prev();
      if (e.key === "+" || e.key === "=") zoomIn();
      if (e.key === "-") zoomOut();
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- handlers use idx via closure; adding next/prev/onClose would require useCallback
  }, [idx]);

  // Lock scroll
  useEffect(() => {
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const handleMouseDown = (e) => {
    if (scale <= 1) return;
    isDragging.current = true;
    setIsDraggingState(true);
    dragOrigin.current = { x: e.clientX - pos.x, y: e.clientY - pos.y };
  };
  const handleMouseMove = (e) => {
    if (!isDragging.current) return;
    setPos({
      x: e.clientX - dragOrigin.current.x,
      y: e.clientY - dragOrigin.current.y,
    });
  };
  const handleMouseUp = () => {
    isDragging.current = false;
    setIsDraggingState(false);
  };

  // Touch support
  const touchOrigin = useRef(null);
  const handleTouchStart = (e) => {
    if (scale <= 1) return;
    const t = e.touches[0];
    touchOrigin.current = { x: t.clientX - pos.x, y: t.clientY - pos.y };
  };
  const handleTouchMove = (e) => {
    if (!touchOrigin.current) return;
    const t = e.touches[0];
    setPos({
      x: t.clientX - touchOrigin.current.x,
      y: t.clientY - touchOrigin.current.y,
    });
  };
  const handleTouchEnd = () => {
    touchOrigin.current = null;
  };

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.95)",
        zIndex: 99999,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      {/* TOP BAR */}
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "12px 16px",
          background: "rgba(0,0,0,0.6)",
          zIndex: 2,
          backdropFilter: "blur(8px)",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
          <span
            style={{
              color: "rgba(255,255,255,0.6)",
              fontSize: "13px",
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            {idx + 1} / {images.length}
          </span>
        </div>
        <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
          {/* Zoom controls */}
          <button
            onClick={zoomOut}
            disabled={scale <= 1}
            style={{
              width: "34px",
              height: "34px",
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "white",
              borderRadius: "8px",
              fontSize: "18px",
              fontWeight: "700",
              cursor: scale <= 1 ? "not-allowed" : "pointer",
              opacity: scale <= 1 ? 0.35 : 1,
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            −
          </button>
          <span
            style={{
              color: "white",
              fontSize: "12px",
              fontWeight: "700",
              minWidth: "38px",
              textAlign: "center",
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            {Math.round(scale * 100)}%
          </span>
          <button
            onClick={zoomIn}
            disabled={scale >= 5}
            style={{
              width: "34px",
              height: "34px",
              background: "rgba(255,255,255,0.1)",
              border: "1px solid rgba(255,255,255,0.15)",
              color: "white",
              borderRadius: "8px",
              fontSize: "18px",
              fontWeight: "700",
              cursor: scale >= 5 ? "not-allowed" : "pointer",
              opacity: scale >= 5 ? 0.35 : 1,
            }}
          >
            +
          </button>
          {scale > 1 && (
            <button
              onClick={reset}
              style={{
                padding: "0 12px",
                height: "34px",
                background: "rgba(255,255,255,0.1)",
                border: "1px solid rgba(255,255,255,0.15)",
                color: "white",
                borderRadius: "8px",
                fontSize: "12px",
                fontWeight: "700",
                cursor: "pointer",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Reset
            </button>
          )}
          {/* Close */}
          <button
            onClick={onClose}
            style={{
              width: "34px",
              height: "34px",
              background: "#e53e3e",
              border: "none",
              color: "white",
              borderRadius: "8px",
              fontSize: "16px",
              cursor: "pointer",
              marginLeft: "4px",
            }}
          >
            ✕
          </button>
        </div>
      </div>

      {/* MAIN IMAGE */}
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          overflow: "hidden",
        }}
      >
        <img
          src={images[idx]}
          alt={`${label} – photo ${idx + 1}`}
          draggable={false}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
          onTouchStart={handleTouchStart}
          onTouchMove={handleTouchMove}
          onTouchEnd={handleTouchEnd}
          onDoubleClick={() => (scale === 1 ? zoomIn() : reset())}
          style={{
            maxWidth: "90vw",
            maxHeight: "80vh",
            objectFit: "contain",
            transform: `scale(${scale}) translate(${pos.x / scale}px, ${pos.y / scale}px)`,
            transition: isDraggingState ? "none" : "transform 0.2s",
            cursor: scale > 1 ? "grab" : "zoom-in",
            userSelect: "none",
            WebkitUserSelect: "none",
            borderRadius: "6px",
          }}
        />
      </div>

      {/* PREV / NEXT ARROWS */}
      {images.length > 1 && (
        <>
          <button
            onClick={prev}
            style={{
              position: "absolute",
              left: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              background: "rgba(255,255,255,0.12)",
              border: "1px solid rgba(255,255,255,0.2)",
              color: "white",
              width: "46px",
              height: "46px",
              borderRadius: "50%",
              fontSize: "22px",
              cursor: "pointer",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ‹
          </button>
          <button
            onClick={next}
            style={{
              position: "absolute",
              right: "12px",
              top: "50%",
              transform: "translateY(-50%)",
              background: "rgba(255,255,255,0.12)",
              border: "1px solid rgba(255,255,255,0.2)",
              color: "white",
              width: "46px",
              height: "46px",
              borderRadius: "50%",
              fontSize: "22px",
              cursor: "pointer",
              backdropFilter: "blur(4px)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            ›
          </button>
        </>
      )}

      {/* THUMBNAIL STRIP */}
      {images.length > 1 && (
        <div
          style={{
            position: "absolute",
            bottom: "16px",
            left: "50%",
            transform: "translateX(-50%)",
            display: "flex",
            gap: "8px",
            padding: "8px 14px",
            background: "rgba(0,0,0,0.65)",
            borderRadius: "12px",
            maxWidth: "92vw",
            overflowX: "auto",
          }}
        >
          {images.map((img, i) => (
            <img
              key={i}
              src={img}
              alt=""
              onClick={() => go(i)}
              style={{
                width: "50px",
                height: "50px",
                objectFit: "cover",
                borderRadius: "6px",
                cursor: "pointer",
                border:
                  i === idx
                    ? "2px solid #FEE12B"
                    : "2px solid rgba(255,255,255,0.15)",
                opacity: i === idx ? 1 : 0.55,
                transition: "all 0.15s",
                flexShrink: 0,
              }}
            />
          ))}
        </div>
      )}

      {/* HINT */}
      <p
        style={{
          position: "absolute",
          bottom: images.length > 1 ? "82px" : "16px",
          left: "50%",
          transform: "translateX(-50%)",
          color: "rgba(255,255,255,0.3)",
          fontSize: "11px",
          whiteSpace: "nowrap",
          fontFamily: "'DM Sans', sans-serif",
          pointerEvents: "none",
        }}
      >
        Double-tap or +/− to zoom · ← → arrows to navigate · Esc to close
      </p>
    </div>
  );
}

/* ─── Main Component ──────────────────────── */
export default function ProductDetails({
  initialProduct = null,
  initialAllProducts = [],
}) {
  const params = useParams();
  // The product's link name or ID, as typed in the address bar
  const routeKey = productIdFromParam(params?.id);
  const router = useRouter();
  const isMobile = useIsMobile();

  const { cart, addToCart, buyNowAdd, increaseQty, decreaseQty } =
    useContext(CartContext);
  const { wishlist, addToWishlist, removeFromWishlist } =
    useContext(WishlistContext);

  const [product, setProduct] = useState(initialProduct);
  // The real product ID, for reviews and purchase checks
  const id = product?._id ? String(product._id) : "";
  const [allProducts, setAllProducts] = useState(initialAllProducts);
  const [loading, setLoading] = useState(!initialProduct);
  const [error, setError] = useState(null);
  const [notFound, setNotFound] = useState(false);
  const [qty, setQty] = useState(1);
  const [activeImg, setActiveImg] = useState(0);
  const [lightboxIdx, setLightboxIdx] = useState(null);

  const [allReviews, setReviews] = useState([]);
  // What shoppers see and count; the admin's list also shows hidden ones
  const reviews = useMemo(() => allReviews.filter((r) => !r.hidden), [allReviews]);
  const [hasBought, setHasBought] = useState(false);
  const [checkingBought, setCheckingBought] = useState(false);
  const [reviewRating, setReviewRating] = useState(5);
  const [reviewComment, setReviewComment] = useState("");
  const [reviewPhotos, setReviewPhotos] = useState([]);
  // A review's photos opened large: { images, idx }
  const [reviewViewer, setReviewViewer] = useState(null);
  const [isAdmin, setIsAdmin] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [userReviewDone, setUserReviewDone] = useState(false);

  const thumbStripRef = useRef(null);

  const cartItem = product ? cart.find((i) => i._id === product._id) : null;
  const wishItem = product ? wishlist.find((i) => i._id === product._id) : null;

  // All images for this product
  const images = product
    ? (product.images?.length
        ? product.images
        : product.image
        ? [product.image]
        : []
      ).filter(Boolean)
    : [];

  const avgRating = reviews.length
    ? (
        reviews.reduce((s, r) => s + Number(r.rating), 0) / reviews.length
      ).toFixed(1)
    : 0;

  /* ── fetch ── */
  useEffect(() => {
    if (!routeKey) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- guard clause: returning early when product id is missing
      setLoading(false);
      setNotFound(true);
      return;
    }

    let cancelled = false;

    if (initialProduct && [initialProduct._id, initialProduct.slug].includes(routeKey)) {
      setLoading(false);
      setNotFound(false);
      setError(null);
    } else {
      setLoading(true);
      setError(null);
      setNotFound(false);
      setProduct(null);
      setActiveImg(0);
      setQty(1);

      API.get(`/products/${routeKey}`)
        .then((res) => {
          if (cancelled) return;

          if (!res.data) {
            setNotFound(true);
            return;
          }

          setProduct(res.data);
        })
        .catch((err) => {
          if (cancelled) return;

          if (err.response?.status === 404) {
            setNotFound(true);
            setError("This product does not exist.");
          } else {
            setError(
              `Failed to load product. (${err.response?.status || err.message})`
            );
          }
        })
        .finally(() => {
          if (!cancelled) {
            setLoading(false);
          }
        });
    }

    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }

    if (!initialAllProducts || initialAllProducts.length === 0) {
      API.get("/products")
        .then((res) => {
          if (cancelled) return;

          setAllProducts(Array.isArray(res.data) ? res.data : []);
        })
        .catch(() => {
          if (!cancelled) {
            setAllProducts([]);
          }
        });
    }

    return () => {
      cancelled = true;
    };
  }, [routeKey, initialProduct, initialAllProducts]);

  /* ── reviews ── */
  useEffect(() => {
    if (!id) return;
    API.get(`/products/${id}/reviews`)
      .then((r) => setReviews(Array.isArray(r.data) ? r.data : []))
      .catch(() => setReviews([]));
  }, [id]);

  /* ── buyer check ── */
  useEffect(() => {
    if (typeof window === "undefined") return;
    const token = localStorage.getItem("token");
    if (!token || !id) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- setting loading flag before async fetch
    setCheckingBought(true);
    API.get("/orders")
      .then((res) => {
        const bought = res.data.some(
          (o) =>
            o.status?.toLowerCase() === "delivered" &&
            o.items?.some(
              (i) =>
                i.productId?.toString() === id ||
                i.product?.toString() === id ||
                i.product?._id === id
            )
        );
        setHasBought(bought);
        const uName = localStorage.getItem("userName") || "";
        if (bought && uName)
          setUserReviewDone(reviews.some((r) => r.name === uName));
      })
      .catch(() => setHasBought(false))
      .finally(() => setCheckingBought(false));
  }, [id, reviews]);

  /* ── admin: can hide reviews; ?review=true (from emails) opens the review form ── */
  useEffect(() => {
    try {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the login lives in the browser only
      setIsAdmin(JSON.parse(localStorage.getItem("user") || "null")?.role === "admin");
    } catch {
      setIsAdmin(false);
    }
  }, []);
  useEffect(() => {
    if (!product || new URLSearchParams(window.location.search).get("review") !== "true") return undefined;
    const t = setTimeout(() => document.getElementById("write-review")?.scrollIntoView({ behavior: "smooth", block: "start" }), 400);
    return () => clearTimeout(t);
  }, [product]);

  const setReviewHidden = async (review, hidden) => {
    try {
      await API.patch(`/products/${id}/reviews/${review._id}`, { hidden });
      setReviews((list) => list.map((r) => (r._id === review._id ? { ...r, hidden } : r)));
      toast.success(hidden ? "Review hidden from shoppers" : "Review shown again");
    } catch (err) {
      toast.error(err.response?.data?.message || "Could not update the review");
    }
  };

  /* ── submit review ── */
  const handleSubmitReview = async () => {
    if (!reviewComment.trim()) {
      toast.error("Write your review first");
      return;
    }
    setSubmitting(true);
    try {
      const body = new FormData();
      body.append("rating", String(reviewRating));
      body.append("comment", reviewComment.trim());
      reviewPhotos.forEach((p) => body.append("images", p.file));
      await API.post(`/products/${id}/review`, body, { timeout: 120000 });
      toast.success("Review submitted. Thank you!");
      setReviewComment("");
      setReviewRating(5);
      reviewPhotos.forEach((p) => URL.revokeObjectURL(p.url));
      setReviewPhotos([]);
      setUserReviewDone(true);
      API.get(`/products/${id}/reviews`)
        .then((r) => setReviews(Array.isArray(r.data) ? r.data : []))
        .catch(() => {});
    } catch (err) {
      toast.error(err.response?.data?.message || "Failed to submit review");
    } finally {
      setSubmitting(false);
    }
  };

  /* ── share ── */
  const handleShare = async () => {
    if (typeof window === "undefined") return;
    const url = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({ title: product?.name, url });
        return;
      } catch {}
    }
    navigator.clipboard
      ?.writeText(url)
      .then(() => toast.success("Link copied"))
      .catch(() => toast.error("Copy failed"));
  };

  /* ── sync thumb strip when image changes ── */
  const selectImage = (i) => {
    setActiveImg(i);
    if (!thumbStripRef.current) return;
    const thumbs = thumbStripRef.current.querySelectorAll("[data-thumb]");
    thumbs[i]?.scrollIntoView({ inline: "center", behavior: "smooth" });
  };

  /* ── keyboard nav (when lightbox closed) ── */
  useEffect(() => {
    if (lightboxIdx !== null || images.length <= 1) return;
    const h = (e) => {
      if (e.key === "ArrowRight")
        selectImage((activeImg + 1) % images.length);
      if (e.key === "ArrowLeft")
        selectImage((activeImg - 1 + images.length) % images.length);
    };
    window.addEventListener("keydown", h);
    return () => window.removeEventListener("keydown", h);
  }, [activeImg, images.length, lightboxIdx]);

  const similar = allProducts
    .filter((p) => p._id !== id && p.category === product?.category)
    .slice(0, 8);

  /* ── LOADING ── */
  if (loading)
    return (
      <div
        style={{
          background: "#F7F7F5",
          minHeight: "100vh",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <Navbar setSearch={() => {}} />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            minHeight: "60vh",
            flexDirection: "column",
            gap: "16px",
          }}
        >
          <div
            style={{
              width: "40px",
              height: "40px",
              border: "4px solid #eee",
              borderTop: "4px solid #FEE12B",
              borderRadius: "50%",
              animation: "spin 0.8s linear infinite",
            }}
          />

          <p
            style={{
              color: "#aaa",
              fontSize: "14px",
              fontFamily: "'DM Sans', sans-serif",
            }}
          >
            Loading product...
          </p>
        </div>
      </div>
    );

  /* ── REAL 404 ── */
  if (notFound)
    return (
      <div
        style={{
          background: "#F7F7F5",
          minHeight: "100vh",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <Navbar setSearch={() => {}} />

        <div
          style={{
            textAlign: "center",
            padding: "100px 20px",
          }}
        >
          <div
            style={{
              fontSize: "56px",
              marginBottom: "16px",
            }}
          >
            <Frown size={52} aria-hidden="true" color="#bbb" />
          </div>

          <h1
            style={{
              fontWeight: "900",
              fontSize: "22px",
              color: "#111",
              margin: "0 0 8px",
            }}
          >
            Product not found
          </h1>

          <p
            style={{
              color: "#999",
              marginBottom: "24px",
              fontSize: "14px",
            }}
          >
            {error || "This product does not exist."}
          </p>

          <Link
            href="/store"
            style={{
              display: "inline-block",
              padding: "13px 28px",
              background: "#FEE12B",
              color: "#111",
              textDecoration: "none",
              fontWeight: "800",
              borderRadius: "8px",
            }}
          >
            ← Back to Store
          </Link>
        </div>
      </div>
    );

  /* ── OTHER API ERROR ── */
  if (error || !product)
    return (
      <div
        style={{
          background: "#F7F7F5",
          minHeight: "100vh",
          fontFamily: "'DM Sans', sans-serif",
        }}
      >
        <Navbar setSearch={() => {}} />

        <div
          style={{
            textAlign: "center",
            padding: "100px 20px",
          }}
        >
          <div
            style={{
              fontSize: "56px",
              marginBottom: "16px",
            }}
          >
            <TriangleAlert size={52} aria-hidden="true" color="#b45309" />
          </div>

          <h1
            style={{
              fontWeight: "900",
              fontSize: "22px",
              color: "#111",
              margin: "0 0 8px",
            }}
          >
            Unable to load product
          </h1>

          <p
            style={{
              color: "#999",
              marginBottom: "24px",
              fontSize: "14px",
            }}
          >
            {error || "Something went wrong while loading this product."}
          </p>

          <Link
            href="/store"
            style={{
              display: "inline-block",
              padding: "13px 28px",
              background: "#FEE12B",
              color: "#111",
              textDecoration: "none",
              fontWeight: "800",
              borderRadius: "8px",
            }}
          >
            ← Back to Store
          </Link>
        </div>
      </div>
    );

  const inStock = product.stock > 0;
  const hasDisc =
    product.originalPrice && Number(product.originalPrice) > Number(product.price);
  const disc = hasDisc
    ? discountPct(Number(product.originalPrice), Number(product.price))
    : 0;

  return (
    <div
      style={{
        background: "#F7F7F5",
        minHeight: "100vh",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      <Navbar setSearch={() => {}} />

      {/* REVIEW PHOTOS, LARGE */}
      {reviewViewer && (
        <Lightbox images={reviewViewer.images} startIdx={reviewViewer.idx} onClose={() => setReviewViewer(null)} label="Customer photo" />
      )}

      {/* LIGHTBOX */}
      {lightboxIdx !== null && (
        <Lightbox
          images={images}
          startIdx={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          label={product?.name || "Product"}
        />
      )}

      <div
        style={{
          maxWidth: "1100px",
          margin: "0 auto",
          padding: isMobile ? "14px 14px 40px" : "28px 40px 60px",
        }}
      >
        {/* BREADCRUMB */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "6px",
            marginBottom: "18px",
            fontSize: "13px",
            flexWrap: "wrap",
          }}
        >
          <Link
            href="/"
            style={{
              color: "#FEE12B",
              textDecoration: "none",
              fontWeight: "700",
            }}
          >
            Home
          </Link>
          <span style={{ color: "#ccc" }}>/</span>
          <Link
            href="/store"
            style={{
              color: "#FEE12B",
              textDecoration: "none",
              fontWeight: "700",
            }}
          >
            Store
          </Link>
          <span style={{ color: "#ccc" }}>/</span>
          <Link
            href={categoryHrefForProduct(product)}
            style={{
              color: "#FEE12B",
              textDecoration: "none",
              fontWeight: "700",
            }}
          >
            {product.category}
          </Link>
          <span style={{ color: "#ccc" }}>/</span>
          <span
            style={{
              color: "#999",
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              maxWidth: "220px",
            }}
          >
            {product.name}
          </span>
        </div>

        {/* ══ PRODUCT ══════════════════════════════════════════ */}
        <div
          style={{
            display: "flex",
            flexDirection: isMobile ? "column" : "row",
            gap: isMobile ? "20px" : "44px",
            background: "white",
            borderRadius: "16px",
            padding: isMobile ? "14px" : "28px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
            border: "1px solid #ececec",
            marginBottom: "22px",
          }}
        >
          {/* ── IMAGE GALLERY ── */}
          <div
            style={{
              width: isMobile ? "100%" : "400px",
              flexShrink: 0,
            }}
          >
            {/* BIG IMAGE */}
            <div
              style={{
                position: "relative",
                background: "#f5f5f0",
                borderRadius: "12px",
                overflow: "hidden",
                border: "1px solid #eee",
                marginBottom: "10px",
              }}
            >
              {images.length > 0 ? (
                <img
                  src={images[activeImg]}
                  alt={product.name}
                  onClick={() => setLightboxIdx(activeImg)}
                  style={{
                    width: "100%",
                    height: isMobile ? "270px" : "390px",
                    objectFit: "cover",
                    display: "block",
                    cursor: "zoom-in",
                  }}
                />
              ) : (
                <div
                  style={{
                    width: "100%",
                    height: isMobile ? "270px" : "390px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    background: "#f0f0f0",
                  }}
                >
                  <Package size={60} aria-hidden="true" color="#ccc" />
                </div>
              )}

              {/* Overlays */}
              {hasDisc && (
                <div
                  style={{
                    position: "absolute",
                    top: "12px",
                    left: "12px",
                    background: "#e53e3e",
                    color: "white",
                    padding: "4px 10px",
                    borderRadius: "5px",
                    fontWeight: "900",
                    fontSize: "13px",
                  }}
                >
                  -{disc}% OFF
                </div>
              )}
              {product.stock > 0 && product.stock <= 3 && (
                <div
                  style={{
                    position: "absolute",
                    bottom: "12px",
                    left: "12px",
                    background: "rgba(254,225,43,0.95)",
                    color: "#111",
                    padding: "4px 12px",
                    borderRadius: "5px",
                    fontWeight: "800",
                    fontSize: "12px",
                  }}
                >
                  Only {product.stock} left!
                </div>
              )}
              {!inStock && (
                <div
                  style={{
                    position: "absolute",
                    inset: 0,
                    background: "rgba(0,0,0,0.45)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <span
                    style={{
                      background: "#e53e3e",
                      color: "white",
                      padding: "10px 24px",
                      borderRadius: "8px",
                      fontWeight: "900",
                      fontSize: "16px",
                    }}
                  >
                    Out of Stock
                  </span>
                </div>
              )}

              {/* Zoom hint badge */}
              {images.length > 0 && (
                <div
                  style={{
                    position: "absolute",
                    top: "10px",
                    right: "10px",
                    background: "rgba(0,0,0,0.5)",
                    color: "white",
                    padding: "4px 10px",
                    borderRadius: "20px",
                    fontSize: "11px",
                    fontWeight: "600",
                    backdropFilter: "blur(4px)",
                    display: "flex",
                    alignItems: "center",
                    gap: "4px",
                  }}
                >
                  Tap to zoom
                </div>
              )}

              {/* Desktop L/R arrows */}
              {!isMobile && images.length > 1 && (
                <>
                  <button
                    onClick={() =>
                      selectImage(
                        (activeImg - 1 + images.length) % images.length
                      )
                    }
                    style={{
                      position: "absolute",
                      left: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "rgba(255,255,255,0.88)",
                      border: "none",
                      borderRadius: "50%",
                      width: "36px",
                      height: "36px",
                      fontSize: "18px",
                      cursor: "pointer",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    ‹
                  </button>
                  <button
                    onClick={() =>
                      selectImage((activeImg + 1) % images.length)
                    }
                    style={{
                      position: "absolute",
                      right: "10px",
                      top: "50%",
                      transform: "translateY(-50%)",
                      background: "rgba(255,255,255,0.88)",
                      border: "none",
                      borderRadius: "50%",
                      width: "36px",
                      height: "36px",
                      fontSize: "18px",
                      cursor: "pointer",
                      boxShadow: "0 2px 8px rgba(0,0,0,0.2)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                    }}
                  >
                    ›
                  </button>
                </>
              )}
            </div>

            {/* ── THUMBNAIL STRIP — horizontal scroll ── */}
            {images.length > 1 && (
              <div
                ref={thumbStripRef}
                style={{
                  display: "flex",
                  gap: "8px",
                  overflowX: "auto",
                  paddingBottom: "4px",
                  scrollbarWidth: "none",
                  msOverflowStyle: "none",
                }}
              >
                {images.map((img, i) => (
                  <button
                    key={i}
                    data-thumb
                    onClick={() => selectImage(i)}
                    style={{
                      flexShrink: 0,
                      width: isMobile ? "62px" : "72px",
                      height: isMobile ? "62px" : "72px",
                      border:
                        i === activeImg
                          ? "3px solid #FEE12B"
                          : "2px solid #eee",
                      borderRadius: "8px",
                      overflow: "hidden",
                      cursor: "pointer",
                      padding: 0,
                      background: "#f5f5f0",
                      opacity: i === activeImg ? 1 : 0.65,
                      transition: "all 0.15s",
                    }}
                  >
                    <img
                      src={img}
                      alt=""
                      style={{
                        width: "100%",
                        height: "100%",
                        objectFit: "cover",
                        display: "block",
                      }}
                    />
                  </button>
                ))}
              </div>
            )}

            {/* Mobile dot indicators */}
            {isMobile && images.length > 1 && (
              <div
                style={{
                  display: "flex",
                  justifyContent: "center",
                  gap: "6px",
                  marginTop: "10px",
                }}
              >
                {images.map((_, i) => (
                  <button
                    key={i}
                    onClick={() => selectImage(i)}
                    style={{
                      width: i === activeImg ? "20px" : "8px",
                      height: "8px",
                      borderRadius: "4px",
                      border: "none",
                      cursor: "pointer",
                      padding: 0,
                      background: i === activeImg ? "#111" : "#ddd",
                      transition: "all 0.3s",
                    }}
                  />
                ))}
              </div>
            )}

            {/* Photo count label */}
            {images.length > 1 && (
              <p
                style={{
                  textAlign: "center",
                  fontSize: "11px",
                  color: "#aaa",
                  fontWeight: "600",
                  margin: "8px 0 0",
                }}
              >
                {images.length} photos · scroll to see all · click to zoom
              </p>
            )}

            {/* Wishlist + Share */}
            <div
              style={{
                display: "flex",
                gap: "10px",
                marginTop: "12px",
              }}
            >
              <button
                onClick={() =>
                  wishItem
                    ? removeFromWishlist(product._id)
                    : addToWishlist(product)
                }
                style={{
                  flex: 1,
                  padding: "11px",
                  border: `2px solid ${wishItem ? "#e53e3e" : "#e5e5e5"}`,
                  background: wishItem ? "#FEF2F2" : "white",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "700",
                  fontSize: "13px",
                  color: wishItem ? "#e53e3e" : "#555",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                {wishItem ? "Wishlisted" : "Wishlist"}
              </button>
              <button
                onClick={handleShare}
                style={{
                  flex: 1,
                  padding: "11px",
                  border: "2px solid #e5e5e5",
                  background: "white",
                  borderRadius: "10px",
                  cursor: "pointer",
                  fontWeight: "700",
                  fontSize: "13px",
                  color: "#555",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Share
              </button>
            </div>
          </div>

          {/* ── PRODUCT INFO ── */}
          <div
            style={{
              flex: 1,
              minWidth: 0,
              paddingTop: isMobile ? 0 : "6px",
            }}
          >
            <span
              style={{
                display: "inline-block",
                background: "#FEE12B",
                color: "#111",
                fontSize: "10px",
                fontWeight: "800",
                letterSpacing: "1.5px",
                textTransform: "uppercase",
                padding: "4px 12px",
                borderRadius: "4px",
                marginBottom: "12px",
              }}
            >
              {product.category}
            </span>
            <h1
              style={{
                fontSize: isMobile ? "22px" : "clamp(22px,3vw,34px)",
                fontWeight: "900",
                color: "#111",
                margin: "0 0 12px",
                lineHeight: 1.2,
                letterSpacing: "-0.5px",
              }}
            >
              {product.name}
            </h1>

            {reviews.length > 0 && (
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  marginBottom: "14px",
                }}
              >
                <Stars value={Math.round(+avgRating)} readonly size={15} />
                <span style={{ fontWeight: "800", fontSize: "14px" }}>
                  {avgRating}
                </span>
                <span style={{ color: "#aaa", fontSize: "13px" }}>
                  ({reviews.length} review{reviews.length !== 1 ? "s" : ""})
                </span>
              </div>
            )}

            {/* Price */}
            <div
              style={{
                display: "flex",
                alignItems: "baseline",
                gap: "10px",
                flexWrap: "wrap",
                marginBottom: "14px",
              }}
            >
              <span
                style={{
                  fontSize: isMobile ? "28px" : "36px",
                  fontWeight: "900",
                  color: "#111",
                  letterSpacing: "-1px",
                }}
              >
                ₹{Number(product.price).toLocaleString()}
              </span>
              {hasDisc && (
                <>
                  <span
                    style={{
                      fontSize: isMobile ? "16px" : "18px",
                      fontWeight: "600",
                      color: "#bbb",
                      textDecoration: "line-through",
                    }}
                  >
                    ₹{Number(product.originalPrice).toLocaleString()}
                  </span>
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: "900",
                      color: "#fff",
                      background: "#e53e3e",
                      padding: "3px 10px",
                      borderRadius: "5px",
                    }}
                  >
                    {disc}% OFF
                  </span>
                </>
              )}
            </div>

            {/* Stock */}
            <div style={{ marginBottom: "14px" }}>
              <span
                style={{
                  fontSize: "13px",
                  fontWeight: "700",
                  padding: "5px 12px",
                  borderRadius: "20px",
                  background: inStock ? "#F0FDF4" : "#FEF2F2",
                  color: inStock ? "#16a34a" : "#e53e3e",
                  border: `1px solid ${inStock ? "#bbf7d0" : "#fecaca"}`,
                }}
              >
                {inStock
                  ? `In Stock — ${product.stock} units`
                  : "Out of Stock"}
              </span>
            </div>

            {/* Delivery */}
            <div
              style={{
                background: "#EFF6FF",
                border: "1px solid #BFDBFE",
                borderRadius: "10px",
                padding: "12px 16px",
                marginBottom: "16px",
              }}
            >
              <p
                style={{
                  fontWeight: "800",
                  fontSize: "13px",
                  color: "#1d4ed8",
                  margin: "0 0 2px",
                }}
              >
                Estimated delivery by {getDeliveryDate(product.deliveryDays || 5)}
              </p>
              <p style={{ fontSize: "12px", color: "#60a5fa", margin: 0 }}>
                {product.deliveryDays ? `approximately ${product.deliveryDays} working days` : "approximately 3–7 working days"} · Shipping charges are displayed at checkout
              </p>
            </div>

            {product.description && <ProductDescription text={product.description} />}

            <div
              style={{
                height: "1px",
                background: "#f0f0f0",
                margin: "14px 0",
              }}
            />

            {/* QTY + CTA */}
            {inStock ? (
              <>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "14px",
                    marginBottom: "14px",
                  }}
                >
                  <span
                    style={{
                      fontSize: "13px",
                      fontWeight: "700",
                      color: "#555",
                    }}
                  >
                    Qty:
                  </span>
                  {cartItem ? (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        background: "#FEE12B",
                        borderRadius: "8px",
                        overflow: "hidden",
                      }}
                    >
                      <button
                        onClick={() => decreaseQty(product._id)}
                        style={{
                          width: "40px",
                          height: "40px",
                          background: "transparent",
                          border: "none",
                          fontSize: "20px",
                          fontWeight: "900",
                          cursor: "pointer",
                        }}
                      >
                        −
                      </button>
                      <span
                        style={{
                          width: "40px",
                          textAlign: "center",
                          fontWeight: "900",
                          fontSize: "16px",
                        }}
                      >
                        {cartItem.qty}
                      </span>
                      <button
                        onClick={() => {
                          if (Number(cartItem.qty) >= Number(product.stock)) {
                            toast.error(
                              `Only ${product.stock} unit(s) available in stock`
                            );
                            return;
                          }
                          increaseQty(product._id);
                        }}
                        style={{
                          width: "40px",
                          height: "40px",
                          background: "transparent",
                          border: "none",
                          fontSize: "20px",
                          fontWeight: "900",
                          cursor:
                            Number(cartItem.qty) >= Number(product.stock)
                              ? "not-allowed"
                              : "pointer",
                          opacity:
                            Number(cartItem.qty) >= Number(product.stock)
                              ? 0.45
                              : 1,
                        }}
                      >
                        +
                      </button>
                    </div>
                  ) : (
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        border: "2px solid #111",
                        borderRadius: "8px",
                        overflow: "hidden",
                      }}
                    >
                      <button
                        onClick={() => setQty((q) => Math.max(1, q - 1))}
                        style={{
                          width: "40px",
                          height: "40px",
                          background: "white",
                          border: "none",
                          fontSize: "20px",
                          fontWeight: "900",
                          cursor: "pointer",
                          color: "#111",
                        }}
                      >
                        −
                      </button>
                      <span
                        style={{
                          width: "40px",
                          textAlign: "center",
                          fontWeight: "800",
                          fontSize: "16px",
                          borderLeft: "1px solid #eee",
                          borderRight: "1px solid #eee",
                        }}
                      >
                        {qty}
                      </span>
                      <button
                        onClick={() =>
                          setQty((q) => Math.min(product.stock, q + 1))
                        }
                        style={{
                          width: "40px",
                          height: "40px",
                          background: "white",
                          border: "none",
                          fontSize: "20px",
                          fontWeight: "900",
                          cursor: "pointer",
                          color: "#111",
                        }}
                      >
                        +
                      </button>
                    </div>
                  )}
                  {cartItem && (
                    <span
                      style={{
                        fontSize: "12px",
                        color: "#22863a",
                        fontWeight: "700",
                      }}
                    >
                      In cart
                    </span>
                  )}
                  {!cartItem && (
                    <span style={{ fontSize: "12px", color: "#aaa" }}>
                      Max {product.stock}
                    </span>
                  )}
                </div>
                <div
                  style={{
                    display: "flex",
                    gap: "12px",
                    marginBottom: "18px",
                    flexDirection: isMobile ? "column" : "row",
                  }}
                >
                  {!cartItem && (
                    <button
                      onClick={() => {
                        const chosenQty = Math.min(
                          Math.max(1, Number(qty) || 1),
                          Number(product.stock || 0)
                        );
                        if (chosenQty <= 0) {
                          toast.error("This product is out of stock");
                          return;
                        }
                        addToCart(product, chosenQty);
                        toast.success("Added to cart");
                      }}
                      style={{
                        flex: 1,
                        padding: "14px",
                        background: "#FEE12B",
                        color: "#111",
                        border: "none",
                        borderRadius: "10px",
                        fontWeight: "900",
                        fontSize: "15px",
                        cursor: "pointer",
                        fontFamily: "'DM Sans', sans-serif",
                      }}
                    >
                      Add to Cart
                    </button>
                  )}
                  <button
                    onClick={() => {
                      const maxStock = Number(product.stock || 0);
                      if (maxStock <= 0) {
                        toast.error("This product is out of stock");
                        return;
                      }
                      // Already in the cart: keep the quantity the shopper chose there.
                      if (!cartItem) {
                        buyNowAdd(product, Math.max(1, Number(qty) || 1));
                      }
                      router.push("/checkout");
                    }}
                    style={{
                      flex: 1,
                      padding: "14px",
                      background: "#111",
                      color: "white",
                      border: "none",
                      borderRadius: "10px",
                      fontWeight: "900",
                      fontSize: "15px",
                      cursor: "pointer",
                      fontFamily: "'DM Sans', sans-serif",
                    }}
                  >
                    Buy Now →
                  </button>
                </div>
              </>
            ) : (
              <button
                onClick={() => !wishItem && addToWishlist(product)}
                style={{
                  width: "100%",
                  padding: "14px",
                  background: "#f0f0f0",
                  border: "2px solid #ddd",
                  borderRadius: "10px",
                  fontWeight: "800",
                  fontSize: "14px",
                  cursor: "pointer",
                  marginBottom: "18px",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                {wishItem ? "Saved" : "Notify Me"}
              </button>
            )}

            {/* Trust + Specs */}
            <div
              style={{
                display: "flex",
                gap: "8px",
                flexWrap: "wrap",
                marginBottom: "14px",
              }}
            >
              {(() => {
                const badges = [
                  "Shipping charges displayed at checkout",
                  "Secure Payment",
                ];
                if (product.returnEligible) {
                  if (Number.isInteger(product.returnWindowDays) && product.returnWindowDays > 0) {
                    badges.push(`${product.returnWindowDays}-Day Returns`);
                  } else {
                    badges.push("Returns Available");
                  }
                }
                if (product.replacementEligible) {
                  badges.push("Replacement Available");
                }
                badges.push("Genuine");
                return badges;
              })().map((t, i) => (
                <span
                  key={i}
                  style={{
                    fontSize: "11px",
                    fontWeight: "600",
                    color: "#666",
                    padding: "5px 10px",
                    background: "#f7f7f5",
                    borderRadius: "20px",
                    border: "1px solid #eee",
                  }}
                >
                  {t}
                </span>
              ))}
            </div>

            {/* Return & Replacement policy details */}
            <div
              style={{
                background: product.returnEligible || product.replacementEligible ? "#F0FDF4" : "#F7F7F5",
                border: `1px solid ${product.returnEligible || product.replacementEligible ? "#bbf7d0" : "#e5e5e5"}`,
                borderRadius: "10px",
                padding: "12px 16px",
                marginBottom: "14px",
                fontSize: "13px",
                lineHeight: 1.6,
              }}
            >
              {product.returnEligible && (
                <p style={{ margin: "0 0 4px", color: "#15803d", fontWeight: "700" }}>
                  {Number.isInteger(product.returnWindowDays) && product.returnWindowDays > 0 ? `${product.returnWindowDays}-day return window` : "Return eligible"}
                </p>
              )}
              {product.replacementEligible && (
                <p style={{ margin: "0 0 4px", color: "#15803d", fontWeight: "700" }}>
                  Replacement eligible
                </p>
              )}
              {!product.returnEligible && !product.replacementEligible && (
                <p style={{ margin: "0 0 4px", color: "#555", fontWeight: "600" }}>
                  This product is not eligible for ordinary returns or replacements.
                </p>
              )}
              {product.policyNotes && (
                <p style={{ margin: "0 0 4px", color: "#555", fontSize: "12px" }}>
                  {product.policyNotes}
                </p>
              )}
              <p style={{ margin: 0, color: "#999", fontSize: "11px" }}>
                Your statutory rights for damaged, defective, or misdescribed items are not affected.
              </p>
            </div>
            {(product.brand || product.sku) && (
              <div
                style={{
                  padding: "12px 14px",
                  background: "#F7F7F5",
                  borderRadius: "8px",
                }}
              >
                {product.brand && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                      marginBottom: "5px",
                    }}
                  >
                    <span style={{ color: "#888", fontWeight: "600" }}>
                      Brand
                    </span>
                    <span style={{ color: "#111", fontWeight: "700" }}>
                      {product.brand}
                    </span>
                  </div>
                )}
                {product.sku && (
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      fontSize: "13px",
                    }}
                  >
                    <span style={{ color: "#888", fontWeight: "600" }}>
                      SKU
                    </span>
                    <span
                      style={{
                        color: "#111",
                        fontWeight: "700",
                        fontFamily: "monospace",
                      }}
                    >
                      {product.sku}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* ══ REVIEWS ════════════════════════════════════════ */}
        <div
          style={{
            background: "white",
            borderRadius: "16px",
            padding: isMobile ? "18px 14px" : "28px",
            boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
            border: "1px solid #ececec",
            marginBottom: "22px",
          }}
        >
          <h2
            style={{
              fontWeight: "900",
              fontSize: isMobile ? "18px" : "22px",
              color: "#111",
              margin: "0 0 20px",
              letterSpacing: "-0.5px",
            }}
          >
            Customer Reviews
          </h2>

          {reviews.length > 0 && (
            <div
              style={{
                display: "flex",
                gap: "20px",
                alignItems: "center",
                padding: "16px",
                background: "#F7F7F5",
                borderRadius: "12px",
                marginBottom: "20px",
                flexWrap: "wrap",
              }}
            >
              <div style={{ textAlign: "center" }}>
                <p
                  style={{
                    fontSize: "46px",
                    fontWeight: "900",
                    color: "#111",
                    margin: 0,
                    lineHeight: 1,
                    letterSpacing: "-2px",
                  }}
                >
                  {avgRating}
                </p>
                <Stars value={Math.round(+avgRating)} readonly size={16} />
                <p
                  style={{
                    fontSize: "11px",
                    color: "#aaa",
                    margin: "6px 0 0",
                  }}
                >
                  {reviews.length} review{reviews.length !== 1 ? "s" : ""}
                </p>
              </div>
              <div style={{ flex: 1, minWidth: "160px" }}>
                {[5, 4, 3, 2, 1].map((star) => {
                  const cnt = reviews.filter((r) => +r.rating === star).length;
                  return (
                    <div
                      key={star}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        marginBottom: "4px",
                      }}
                    >
                      <span
                        style={{
                          fontSize: "11px",
                          fontWeight: "700",
                          color: "#555",
                          width: "8px",
                        }}
                      >
                        {star}
                      </span>
                      <span style={{ color: "#FEE12B", fontSize: "11px" }}>
                        ★
                      </span>
                      <div
                        style={{
                          flex: 1,
                          height: "5px",
                          background: "#e55e5e5",
                          borderRadius: "3px",
                          overflow: "hidden",
                        }}
                      >
                        <div
                          style={{
                            height: "100%",
                            width: reviews.length
                              ? `${Math.round((cnt / reviews.length) * 100)}%`
                              : "0%",
                            background: "#FEE12B",
                            borderRadius: "3px",
                            transition: "width 0.6s",
                          }}
                        />
                      </div>
                      <span
                        style={{
                          fontSize: "10px",
                          color: "#aaa",
                          width: "22px",
                        }}
                      >
                        {cnt}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {reviews.length === 0 && !hasBought && (
            <div
              style={{
                textAlign: "center",
                padding: "28px 20px",
                marginBottom: "18px",
              }}
            >
              <div style={{ marginBottom: "10px", color: "#bbb" }}><MessageCircle size={34} aria-hidden="true" /></div>
              <p
                style={{
                  fontWeight: "700",
                  color: "#111",
                  margin: "0 0 4px",
                }}
              >
                No reviews yet
              </p>
              <p style={{ color: "#aaa", fontSize: "13px", margin: 0 }}>
                Be the first to share your experience
              </p>
            </div>
          )}

          {(isAdmin ? allReviews : reviews).length > 0 && (
            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "12px",
                marginBottom: "24px",
              }}
            >
              {(isAdmin ? allReviews : reviews).map((r, i) => (
                <div
                  key={r._id || i}
                  style={{
                    padding: "14px",
                    background: "#F9F9F7",
                    borderRadius: "10px",
                    border: "1px solid #eee",
                    opacity: r.hidden ? 0.55 : 1,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      marginBottom: "8px",
                      flexWrap: "wrap",
                      gap: "8px",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "10px",
                      }}
                    >
                      <div
                        style={{
                          width: "32px",
                          height: "32px",
                          borderRadius: "50%",
                          background: "#FEE12B",
                          color: "#111",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          fontWeight: "900",
                          fontSize: "13px",
                        }}
                      >
                        {(r.name || "?")[0].toUpperCase()}
                      </div>
                      <div>
                        <p
                          style={{
                            fontWeight: "800",
                            fontSize: "14px",
                            color: "#111",
                            margin: "0 0 3px",
                          }}
                        >
                          {r.name || "Customer"}
                        </p>
                        <Stars value={+r.rating} readonly size={13} />
                      </div>
                      <span
                        style={{
                          background: "#F0FDF4",
                          color: "#16a34a",
                          fontSize: "10px",
                          fontWeight: "700",
                          padding: "2px 7px",
                          borderRadius: "10px",
                          border: "1px solid #bbf7d0",
                        }}
                      >
                        Verified
                      </span>
                    </div>
                    <span style={{ fontSize: "12px", color: "#aaa" }}>
                      {r.createdAt
                        ? new Date(r.createdAt).toLocaleDateString("en-IN", {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })
                        : ""}
                    </span>
                  </div>
                  <p
                    style={{
                      color: "#444",
                      fontSize: "14px",
                      margin: 0,
                      lineHeight: 1.6,
                    }}
                  >
                    {r.comment}
                  </p>
                  {Array.isArray(r.images) && r.images.length > 0 && (
                    <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "10px" }}>
                      {r.images.map((src, j) => (
                        <button
                          key={src}
                          type="button"
                          onClick={() => setReviewViewer({ images: r.images, idx: j })}
                          aria-label={`Open photo ${j + 1} from ${r.name || "this customer"}`}
                          style={{ padding: 0, border: "1px solid #e5e5e5", borderRadius: "8px", overflow: "hidden", width: "84px", height: "84px", cursor: "zoom-in", background: "#fff" }}
                        >
                          {/* eslint-disable-next-line @next/next/no-img-element -- customer photo hosted on Cloudinary */}
                          <img src={src} alt="" loading="lazy" style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                        </button>
                      ))}
                    </div>
                  )}
                  {isAdmin && r._id && (
                    <div style={{ display: "flex", alignItems: "center", gap: "10px", marginTop: "10px", fontSize: "12px" }}>
                      {r.hidden && <span style={{ fontWeight: 800, color: "#b91c1c" }}>Hidden from shoppers</span>}
                      <button
                        type="button"
                        onClick={() => setReviewHidden(r, !r.hidden)}
                        style={{ padding: "5px 10px", border: "1px solid #d4d4d4", borderRadius: "6px", background: "white", fontSize: "12px", fontWeight: 700, cursor: "pointer" }}
                      >
                        {r.hidden ? "Show again" : "Hide review"}
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Write review */}
          <div
            id="write-review"
            style={{
              scrollMarginTop: "90px",
              borderTop: "2px solid #f0f0f0",
              paddingTop: "20px",
            }}
          >
            {typeof window !== "undefined" && !localStorage.getItem("token") ? (
              <div
                style={{
                  background: "#F7F7F5",
                  borderRadius: "10px",
                  padding: "16px",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    fontWeight: "700",
                    color: "#111",
                    margin: "0 0 10px",
                  }}
                >
                  Login to write a review
                </p>
                <button
                  onClick={() => router.push("/login")}
                  style={{
                    padding: "10px 22px",
                    background: "#FEE12B",
                    color: "#111",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "800",
                    cursor: "pointer",
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                >
                  Login
                </button>
              </div>
            ) : checkingBought ? (
              <p
                style={{
                  color: "#aaa",
                  textAlign: "center",
                  fontSize: "13px",
                }}
              >
                Checking purchase history...
              </p>
            ) : !hasBought ? (
              <div
                style={{
                  background: "#FFF9E6",
                  border: "2px solid #FEE12B",
                  borderRadius: "10px",
                  padding: "16px",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    fontWeight: "700",
                    color: "#111",
                    margin: "0 0 5px",
                  }}
                >
                  Purchase Required
                </p>
                <p style={{ color: "#888", fontSize: "13px", margin: 0 }}>
                  Only verified buyers can write a review.
                </p>
              </div>
            ) : userReviewDone ? (
              <div
                style={{
                  background: "#F0FDF4",
                  border: "2px solid #bbf7d0",
                  borderRadius: "10px",
                  padding: "14px",
                  textAlign: "center",
                }}
              >
                <p
                  style={{
                    fontWeight: "700",
                    color: "#16a34a",
                    margin: 0,
                  }}
                >
                  You&apos;ve already reviewed this product. Thank you!
                </p>
              </div>
            ) : (
              <div>
                <h3
                  style={{
                    fontWeight: "900",
                    fontSize: "16px",
                    color: "#111",
                    margin: "0 0 14px",
                  }}
                >
                  Write Your Review
                </h3>
                <p
                  style={{
                    background: "#F0FDF4",
                    border: "1px solid #bbf7d0",
                    borderRadius: "8px",
                    padding: "9px 13px",
                    fontSize: "12px",
                    color: "#16a34a",
                    fontWeight: "600",
                    margin: "0 0 14px",
                  }}
                >
                  Verified Buyer — your review will show a Verified badge.
                </p>
                <div style={{ marginBottom: "14px" }}>
                  <label
                    style={{
                      display: "block",
                      fontSize: "11px",
                      fontWeight: "800",
                      color: "#555",
                      letterSpacing: "0.5px",
                      textTransform: "uppercase",
                      marginBottom: "7px",
                    }}
                  >
                    Rating
                  </label>
                  <Stars
                    value={reviewRating}
                    onChange={setReviewRating}
                    size={26}
                  />
                  <p
                    style={{
                      fontSize: "12px",
                      color: "#aaa",
                      margin: "5px 0 0",
                    }}
                  >
                    {
                      [
                        "",
                        "Very Bad",
                        "Bad",
                        "Average",
                        "Good",
                        "Excellent!",
                      ][reviewRating]
                    }
                  </p>
                </div>
                <textarea
                  value={reviewComment}
                  onChange={(e) => setReviewComment(e.target.value)}
                  placeholder="Share your honest experience..."
                  rows={4}
                  style={{
                    width: "100%",
                    padding: "12px 14px",
                    border: "2px solid #e5e5e5",
                    borderRadius: "8px",
                    fontSize: "14px",
                    color: "#111",
                    background: "white",
                    outline: "none",
                    boxSizing: "border-box",
                    fontFamily: "'DM Sans', sans-serif",
                    resize: "vertical",
                    marginBottom: "12px",
                  }}
                  onFocus={(e) => (e.target.style.borderColor = "#FEE12B")}
                  onBlur={(e) => (e.target.style.borderColor = "#e5e5e5")}
                />
                <ReviewPhotoPicker photos={reviewPhotos} onChange={setReviewPhotos} disabled={submitting} />
                <button
                  onClick={handleSubmitReview}
                  disabled={submitting || reviewComment.length < 10}
                  style={{
                    padding: "11px 26px",
                    background: "#FEE12B",
                    color: "#111",
                    border: "none",
                    borderRadius: "8px",
                    fontWeight: "900",
                    fontSize: "14px",
                    cursor:
                      submitting || reviewComment.length < 10
                        ? "not-allowed"
                        : "pointer",
                    opacity:
                      submitting || reviewComment.length < 10 ? 0.6 : 1,
                    fontFamily: "'DM Sans', sans-serif",
                  }}
                >
                  {submitting ? "Submitting..." : "Submit Review →"}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ══ PRODUCT FAQS ════════════════════════════════════ */}
        <ProductFaq product={product} />

        {/* ══ SIMILAR PRODUCTS ═══════════════════════════════ */}
        {similar.length > 0 && (
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: isMobile ? "18px 14px" : "28px",
              boxShadow: "0 4px 24px rgba(0,0,0,0.06)",
              border: "1px solid #ececec",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "18px",
              }}
            >
              <div>
                <p
                  style={{
                    fontSize: "10px",
                    fontWeight: "700",
                    letterSpacing: "2px",
                    textTransform: "uppercase",
                    color: "#aaa",
                    margin: "0 0 4px",
                  }}
                >
                  You might also like
                </p>
                <h2
                  style={{
                    fontWeight: "900",
                    fontSize: isMobile ? "18px" : "22px",
                    color: "#111",
                    margin: 0,
                    letterSpacing: "-0.5px",
                  }}
                >
                  Similar Products
                </h2>
              </div>
              <Link
                href={categoryHrefForProduct(product)}
                style={{
                  fontSize: "13px",
                  fontWeight: "700",
                  color: "#FEE12B",
                  textDecoration: "none",
                }}
              >
                View all →
              </Link>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "repeat(2, minmax(0, 1fr))"
                  : "repeat(auto-fill, minmax(185px, 1fr))",
                gap: isMobile ? "12px" : "14px",
              }}
            >
              {similar.map((p) => {
                const sThumb = p.images?.[0] || p.image || undefined;
                const sDisc = p.originalPrice && +p.originalPrice > +p.price;
                const sCart = cart.find((i) => i._id === p._id);
                return (
                  <div
                    key={p._id}
                    onClick={() => router.push(productPath(p))}
                    style={{
                      background: "#F9F9F7",
                      borderRadius: "10px",
                      overflow: "hidden",
                      border: "1px solid #eee",
                      cursor: "pointer",
                      transition: "all 0.2s",
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.transform = "translateY(-3px)";
                      e.currentTarget.style.boxShadow =
                        "0 10px 28px rgba(0,0,0,0.1)";
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.transform = "translateY(0)";
                      e.currentTarget.style.boxShadow = "none";
                    }}
                  >
                    <div style={{ position: "relative" }}>
                      {sThumb ? (
                        <img
                          src={sThumb}
                          alt={p.name}
                          style={{
                            width: "100%",
                            height: isMobile ? "108px" : "140px",
                            objectFit: "cover",
                            display: "block",
                          }}
                        />
                      ) : (
                        <div
                          style={{
                            width: "100%",
                            height: isMobile ? "108px" : "140px",
                            background: "#f0f0f0",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Package size={30} aria-hidden="true" color="#ccc" />
                        </div>
                      )}
                      {sDisc && (
                        <span
                          style={{
                            position: "absolute",
                            top: "7px",
                            left: "7px",
                            background: "#e53e3e",
                            color: "white",
                            fontSize: "10px",
                            fontWeight: "900",
                            padding: "2px 6px",
                            borderRadius: "4px",
                          }}
                        >
                          -{discountPct(+p.originalPrice, +p.price)}%
                        </span>
                      )}
                    </div>
                    <div
                      style={{
                        padding: isMobile ? "9px 10px" : "12px",
                      }}
                    >
                      <p
                        style={{
                          fontSize: "9px",
                          fontWeight: "700",
                          letterSpacing: "1px",
                          textTransform: "uppercase",
                          color: "#aaa",
                          margin: "0 0 3px",
                        }}
                      >
                        {p.category}
                      </p>
                      <p
                        style={{
                          fontWeight: "700",
                          fontSize: "13px",
                          color: "#111",
                          margin: "0 0 7px",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          whiteSpace: "nowrap",
                        }}
                      >
                        {p.name}
                      </p>
                      <div
                        style={{
                          display: "flex",
                          alignItems: "baseline",
                          gap: "5px",
                          marginBottom: "8px",
                        }}
                      >
                        <span
                          style={{
                            fontWeight: "900",
                            fontSize: "15px",
                            color: "#111",
                          }}
                        >
                          ₹{Number(p.price).toLocaleString()}
                        </span>
                        {sDisc && (
                          <span
                            style={{
                              fontSize: "11px",
                              color: "#bbb",
                              textDecoration: "line-through",
                            }}
                          >
                            ₹{Number(p.originalPrice).toLocaleString()}
                          </span>
                        )}
                      </div>
                      {isOutOfStock(p) ? (<NotifyMeButton product={p} style={{ padding: "7px", borderRadius: "5px" }} />) : sCart ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            alignItems: "center",
                            background: "#FEE12B",
                            borderRadius: "5px",
                            padding: "5px 8px",
                          }}
                        >
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              decreaseQty(p._id);
                            }}
                            style={{
                              background: "none",
                              border: "none",
                              fontWeight: "900",
                              fontSize: "16px",
                              cursor: "pointer",
                            }}
                          >
                            −
                          </button>
                          <span
                            style={{
                              fontWeight: "900",
                              fontSize: "13px",
                            }}
                          >
                            {sCart.qty}
                          </span>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              increaseQty(p._id);
                            }}
                            style={{
                              background: "none",
                              border: "none",
                              fontWeight: "900",
                              fontSize: "16px",
                              cursor: "pointer",
                            }}
                          >
                            +
                          </button>
                        </div>
                      ) : (
                        <button
                          onClick={(e) => {
                            e.stopPropagation();
                            addToCart(p);
                            toast.success("Added");
                          }}
                          style={{
                            width: "100%",
                            padding: "7px",
                            border: "2px solid #111",
                            background: "transparent",
                            color: "#111",
                            fontWeight: "800",
                            fontSize: "11px",
                            letterSpacing: "0.8px",
                            textTransform: "uppercase",
                            cursor: "pointer",
                            borderRadius: "5px",
                            fontFamily: "'DM Sans', sans-serif",
                          }}
                          onMouseEnter={(e) => {
                            e.currentTarget.style.background = "#FEE12B";
                            e.currentTarget.style.borderColor = "#FEE12B";
                          }}
                          onMouseLeave={(e) => {
                            e.currentTarget.style.background = "transparent";
                            e.currentTarget.style.borderColor = "#111";
                          }}
                        >
                          + Cart
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
