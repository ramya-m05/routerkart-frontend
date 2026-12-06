"use client";

import { useState, useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import API from "../../services/api";
import toast from "react-hot-toast";
import { useIsMobile } from "../../hooks/useIsMobile";
import { sortProductsNewestFirst } from "../../utils/productOrder";
import AdminLeadsPanel from "../../components/AdminLeadsPanel";
import SourceBadge from "../../components/SourceBadge";
import { Camera, ChartColumn, Cloud, IndianRupee, Layers, Package, Pencil, Search, Smartphone, Trash2, TriangleAlert, UserPlus, Users } from "lucide-react";

const DEFAULT_CATS = [
  "Router",
  "Fiber Cable",
  "Fiber Tools",
  "Security",
  "Streaming Device",
];
const STORAGE_KEY = "rk_categories";
const loadCats = () => {
  if (typeof window === "undefined") return DEFAULT_CATS;
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) || DEFAULT_CATS;
  } catch {
    return DEFAULT_CATS;
  }
};
const saveCats = (arr) => {
  if (typeof window !== "undefined") {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(arr));
  }
};
const Req = () => <span style={{ color: "#e53e3e" }}>*</span>;
const CAT_COLORS = [
  "#FEE12B",
  "#bfdbfe",
  "#bbf7d0",
  "#fde68a",
  "#e9d5ff",
  "#fed7aa",
  "#fecdd3",
  "#d1fae5",
];

export default function AdminDashboard() {
  const router = useRouter();
  const isMobile = useIsMobile();
  const now = new Date();

  /* ── product fields ── */
  const [products, setProducts] = useState([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [price, setPrice] = useState("");
  const [originalPrice, setOriginalPrice] = useState("");
  const [stock, setStock] = useState("");
  const [category, setCategory] = useState("");
  const [brand, setBrand] = useState("");
  const [sku, setSku] = useState("");
  const [weight, setWeight] = useState("");
  const [packageLength, setPackageLength] = useState("");
  const [packageWidth, setPackageWidth] = useState("");
  const [packageHeight, setPackageHeight] = useState("");
  const [deliveryDays, setDeliveryDays] = useState("5");
  const [deliveryCharge, setDeliveryCharge] = useState("0"); // ₹ per unit, 0 = free
  const [advancePayment, setAdvancePayment] = useState(false);
  const [advanceAmount, setAdvanceAmount] = useState("");
  const [returnEligible, setReturnEligible] = useState(false);
  const [replacementEligible, setReplacementEligible] = useState(false);
  const [returnWindowDays, setReturnWindowDays] = useState("7");
  const [policyNotes, setPolicyNotes] = useState("");
  const [editingId, setEditingId] = useState(null);

  /* ── categories ── */
  const [categories, setCategories] = useState(DEFAULT_CATS);
  const [newCatName, setNewCatName] = useState("");
  const [showCatPanel, setShowCatPanel] = useState(false);
  const [editCatIdx, setEditCatIdx] = useState(null);
  const [editCatVal, setEditCatVal] = useState("");
  const [deleteCatIdx, setDeleteCatIdx] = useState(null);

  /* ── images ── */
  const [imageSlots, setImageSlots] = useState([]);
  const MAX_IMAGES = 6;
  const fileInputRef = useRef(null);

  /* ── customers ── */
  const [customers, setCustomers] = useState([]);
  const [showCustomers, setShowCustomers] = useState(false);
  const [customerSearch, setCustomerSearch] = useState("");

  /* ── leads & unseen orders ── */
  const [unseenOrderCount, setUnseenOrderCount] = useState(0);
  const [showLeads, setShowLeads] = useState(false);
  const [enquiries, setEnquiries] = useState([]);
  const [enquiryCounts, setEnquiryCounts] = useState({
    total: 0,
    new: 0,
    contacted: 0,
    closed: 0,
  });
  const [leadsLoading, setLeadsLoading] = useState(false);

  /* ── ui ── */
  const [loading, setLoading] = useState(true);
  const [formLoading, setFormLoading] = useState(false);
  const [deleteId, setDeleteId] = useState(null);
  const [searchProd, setSearchProd] = useState("");
  const [stats, setStats] = useState({ totalProducts: 0, lowStock: 0 });
  const [sales, setSales] = useState({ revenue: 0, avgPrice: 0 });

  /* ── auth check (backend-verified role) ── */
  useEffect(() => {
    if (typeof window === "undefined") return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- hydrating categories from localStorage (external store) on mount
    setCategories(loadCats());
    const token = localStorage.getItem("token");
    if (!token) {
      router.replace("/admin/login");
      return;
    }
    let cancelled = false;
    API.get("/users/profile")
      .then((res) => {
        if (cancelled) return;
        const user = res.data || {};
        if (user.role !== "admin" && user.isAdmin !== true) {
          toast.error("Admin access required");
          router.replace("/store");
        }
      })
      .catch((err) => {
        if (cancelled) return;
        if ([401, 403].includes(err?.response?.status)) {
          router.replace("/admin/login");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [router]);

  /* ── save categories on change ── */
  useEffect(() => {
    saveCats(categories);
  }, [categories]);

  /* ── FETCH PRODUCTS ── */
  const fetchProducts = async () => {
    try {
      setLoading(true);
      const res = await API.get("/products");
      const arr = Array.isArray(res.data)
        ? sortProductsNewestFirst(res.data)
        : [];
      setProducts(arr);

      // stats
      setStats({
        totalProducts: arr.length,
        lowStock: arr.filter((p) => Number(p.stock) <= 3).length,
      });

      // sales
      const revenue = arr.reduce(
        (s, p) => s + Number(p.price) * Number(p.stock || 0),
        0
      );
      const avgPrice = arr.length
        ? Math.round(
            arr.reduce((s, p) => s + Number(p.price), 0) / arr.length
          )
        : 0;
      setSales({ revenue, avgPrice });

      // merge categories
      const dbCats = [...new Set(arr.map((p) => p.category).filter(Boolean))];
      setCategories((prev) => {
        const merged = [...new Set([...prev, ...dbCats])];
        saveCats(merged);
        return merged;
      });
    } catch (err) {
      console.error("FETCH ERROR:", err.response?.data || err.message);
      toast.error("Failed to fetch products");
    } finally {
      setLoading(false);
    }
  };
  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching on mount; setState in async API callback
    fetchProducts();
  }, []);

  /* ── FETCH CUSTOMERS ── */
  const fetchCustomers = async () => {
    try {
      const res = await API.get("/users");
      setCustomers(Array.isArray(res.data) ? res.data : []);
    } catch (err) {
      console.error(
        "FETCH CUSTOMERS ERROR:",
        err.response?.data || err.message
      );
      toast.error("Failed to fetch customers");
    }
  };

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- data fetching on toggle; setState in async API callback
    if (showCustomers && customers.length === 0) fetchCustomers();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- customers.length guard is intentional (only fetch once)
  }, [showCustomers]);

  /* ── FETCH UNSEEN ORDER COUNT ── */
  const fetchUnseenOrderCount = async () => {
    try {
      const res = await API.get("/orders/admin/unseen-count");
      setUnseenOrderCount(Number(res.data?.unseenCount || 0));
    } catch (err) {
      console.error("UNSEEN ORDERS COUNT ERROR:", err?.response?.data || err?.message);
    }
  };

  /* ── FETCH LEADS & ENQUIRIES ── */
  const fetchEnquiries = async () => {
    setLeadsLoading(true);
    try {
      const res = await API.get("/enquiries/admin");
      const list = Array.isArray(res.data?.enquiries) ? res.data.enquiries : [];
      setEnquiries(list);
      if (res.data?.counts) {
        setEnquiryCounts(res.data.counts);
      } else {
        setEnquiryCounts({
          total: list.length,
          new: list.filter((e) => (e.status || "new") === "new").length,
          contacted: list.filter((e) => e.status === "contacted").length,
          closed: list.filter((e) => e.status === "closed").length,
        });
      }
    } catch (err) {
      console.error("FETCH ENQUIRIES ERROR:", err?.response?.data || err?.message);
      if (showLeads) toast.error("Failed to fetch enquiries");
    } finally {
      setLeadsLoading(false);
    }
  };

  useEffect(() => {
    if (typeof window === "undefined" || !localStorage.getItem("token")) return;
    let cancelled = false;
    API.get("/orders/admin/unseen-count")
      .then((res) => {
        if (!cancelled) setUnseenOrderCount(Number(res.data?.unseenCount || 0));
      })
      .catch((err) => {
        console.error("UNSEEN ORDERS COUNT ERROR:", err?.response?.data || err?.message);
      });
    API.get("/enquiries/admin")
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res.data?.enquiries) ? res.data.enquiries : [];
        setEnquiries(list);
        if (res.data?.counts) {
          setEnquiryCounts(res.data.counts);
        }
      })
      .catch((err) => {
        console.error("FETCH ENQUIRIES ERROR:", err?.response?.data || err?.message);
      });
    const timer = setInterval(fetchUnseenOrderCount, 30_000);
    const onFocus = () => fetchUnseenOrderCount();
    window.addEventListener("focus", onFocus);
    return () => {
      cancelled = true;
      clearInterval(timer);
      window.removeEventListener("focus", onFocus);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleEnquiryUpdated = (updated) => {
    setEnquiries((prev) => {
      const next = prev.map((e) => (e._id === updated._id ? updated : e));
      setEnquiryCounts({
        total: next.length,
        new: next.filter((e) => (e.status || "new") === "new").length,
        contacted: next.filter((e) => e.status === "contacted").length,
        closed: next.filter((e) => e.status === "closed").length,
      });
      return next;
    });
  };

  /* ── CATEGORY MANAGEMENT ── */
  const handleAddCat = () => {
    const val = newCatName.trim();
    if (!val) {
      toast.error("Enter a category name");
      return;
    }
    if (
      categories
        .map((c) => c.toLowerCase())
        .includes(val.toLowerCase())
    ) {
      toast.error("Category already exists");
      return;
    }
    setCategories((prev) => [...prev, val]);
    setNewCatName("");
    toast.success(`"${val}" added`);
  };

  const handleSaveEditCat = () => {
    const val = editCatVal.trim();
    const oldName = categories[editCatIdx];
    if (!val) {
      toast.error("Name cannot be empty");
      return;
    }
    if (
      val.toLowerCase() !== oldName.toLowerCase() &&
      categories
        .map((c) => c.toLowerCase())
        .includes(val.toLowerCase())
    ) {
      toast.error("That name already exists");
      return;
    }
    setCategories((prev) =>
      prev.map((c, i) => (i === editCatIdx ? val : c))
    );
    if (category === oldName) setCategory(val);
    setEditCatIdx(null);
    setEditCatVal("");
    toast.success("Category renamed");
  };

  const handleDeleteCat = (idx) => {
    if (products.some((p) => p.category === categories[idx])) {
      toast.error(
        `"${categories[idx]}" is used by products — remove them first`
      );
      setDeleteCatIdx(null);
      return;
    }
    setCategories((prev) => prev.filter((_, i) => i !== idx));
    setDeleteCatIdx(null);
    toast.success("Category deleted");
  };

  /* ── IMAGE HANDLING ── */
  const handleAddImages = (files) => {
    const arr = Array.from(files);
    const remaining = MAX_IMAGES - imageSlots.length;
    if (remaining <= 0) {
      toast.error(`Max ${MAX_IMAGES} images allowed`);
      return;
    }
    const toAdd = arr.slice(0, remaining);
    setImageSlots((prev) => [
      ...prev,
      ...toAdd.map((file) => ({
        file,
        preview: URL.createObjectURL(file),
        existing: false,
      })),
    ]);
    if (arr.length > remaining)
      toast(`Only first ${remaining} added — max ${MAX_IMAGES}`);
  };

  const removeImage = (idx) => {
    setImageSlots((prev) => {
      const copy = [...prev];
      if (
        !copy[idx].existing &&
        copy[idx].preview?.startsWith("blob:")
      ) {
        URL.revokeObjectURL(copy[idx].preview);
      }
      copy.splice(idx, 1);
      return copy;
    });
  };

  const moveImage = (from, to) => {
    if (to < 0 || to >= imageSlots.length) return;
    setImageSlots((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(from, 1);
      copy.splice(to, 0, item);
      return copy;
    });
  };

  /* ── VALIDATION ── */
  const validate = () => {
    if (!name.trim()) {
      toast.error("Product name is required");
      return false;
    }
    if (!category) {
      toast.error("Please select a category");
      return false;
    }
    if (!price || isNaN(price) || +price <= 0) {
      toast.error("Enter a valid selling price");
      return false;
    }
    if (originalPrice && +originalPrice < +price) {
      toast.error("MRP must be ≥ selling price");
      return false;
    }
    if (!stock || isNaN(stock) || +stock < 0) {
      toast.error("Enter valid stock quantity");
      return false;
    }
    if (!deliveryDays || +deliveryDays < 1) {
      toast.error("Enter valid delivery days (min 1)");
      return false;
    }
    if (deliveryCharge === "" || isNaN(deliveryCharge) || +deliveryCharge < 0) {
      toast.error("Enter a delivery charge of 0 (free) or more");
      return false;
    }
    if (!weight || isNaN(weight) || +weight <= 0) {
      toast.error("Product weight is compulsory (must be > 0 grams)");
      return false;
    }
    if (!packageLength || isNaN(packageLength) || +packageLength <= 0) {
      toast.error("Package length is compulsory (must be > 0 cm)");
      return false;
    }
    if (!packageWidth || isNaN(packageWidth) || +packageWidth <= 0) {
      toast.error("Package width is compulsory (must be > 0 cm)");
      return false;
    }
    if (!packageHeight || isNaN(packageHeight) || +packageHeight <= 0) {
      toast.error("Package height is compulsory (must be > 0 cm)");
      return false;
    }
    if (advancePayment) {
      if (!advanceAmount || isNaN(advanceAmount) || +advanceAmount <= 0) {
        toast.error("Enter a valid advance amount greater than ₹0");
        return false;
      }
      if (price && +advanceAmount >= +price) {
        toast.error("Advance amount must be less than selling price");
        return false;
      }
    }
    if (returnEligible && (!returnWindowDays || +returnWindowDays < 1 || +returnWindowDays > 365)) {
      toast.error("Return window must be between 1 and 365 days");
      return false;
    }
    return true;
  };

  /* ── BUILD FORM DATA ── */
  const buildForm = () => {
    const fd = new FormData();
    fd.append("name", name.trim());
    fd.append("description", description || "");
    fd.append("price", Number(price));
    fd.append("stock", Number(stock));
    fd.append("category", category);
    fd.append("deliveryDays", Number(deliveryDays) || 5);
    fd.append("deliveryCharge", Number(deliveryCharge) || 0);
    fd.append("advancePayment", advancePayment ? "true" : "false");
    fd.append(
      "advanceAmount",
      advancePayment ? Number(advanceAmount) || 0 : 0
    );
    if (originalPrice) fd.append("originalPrice", Number(originalPrice));
    if (brand) fd.append("brand", brand.trim());
    if (sku) fd.append("sku", sku.trim());
    if (weight) fd.append("weight", Number(weight));
    if (packageLength) fd.append("packageLength", Number(packageLength));
    if (packageWidth) fd.append("packageWidth", Number(packageWidth));
    if (packageHeight) fd.append("packageHeight", Number(packageHeight));

    // Return & Replacement Policy
    fd.append("returnEligible", returnEligible ? "true" : "false");
    fd.append("replacementEligible", replacementEligible ? "true" : "false");
    fd.append("returnWindowDays", Number(returnWindowDays) || 7);
    fd.append("policyNotes", policyNotes || "");

    // existing Cloudinary URLs
    const existing = imageSlots
      .filter((s) => s.existing && s.preview)
      .map((s) => s.preview);
    if (existing.length > 0)
      fd.append("existingImages", JSON.stringify(existing));

    // new files to upload
    imageSlots
      .filter((s) => !s.existing && s.file)
      .forEach((s) => fd.append("images", s.file));

    return fd;
  };

  /* ── ADD PRODUCT ── */
  const addProduct = async () => {
    if (!validate()) return;
    setFormLoading(true);
    try {
      await API.post("/products", buildForm());
      toast.success("Product added");
      resetForm();
      fetchProducts();
    } catch (err) {
      console.error("ADD ERROR:", err.response?.data || err.message);
      toast.error(err.response?.data?.message || "Failed to add product");
    } finally {
      setFormLoading(false);
    }
  };

  /* ── UPDATE PRODUCT ── */
  const updateProduct = async (id) => {
    if (!validate()) return;
    setFormLoading(true);
    try {
      await API.put(`/products/${id}`, buildForm());
      toast.success("Product updated");
      resetForm();
      fetchProducts();
    } catch (err) {
      console.error("UPDATE ERROR:", err.response?.data || err.message);
      toast.error(err.response?.data?.message || "Failed to update product");
    } finally {
      setFormLoading(false);
    }
  };

  /* ── DELETE PRODUCT ── */
  const deleteProduct = async (id) => {
    try {
      await API.delete(`/products/${id}`);
      toast.success("Product deleted");
      setDeleteId(null);
      fetchProducts();
    } catch (err) {
      console.error("DELETE ERROR:", err.response?.data || err.message);
      toast.error("Failed to delete product");
    }
  };

  /* ── EDIT / RESET ── */
  const startEdit = (p) => {
    setEditingId(p._id);
    setName(p.name || "");
    setDescription(p.description || "");
    setPrice(p.price || "");
    setOriginalPrice(p.originalPrice || "");
    setStock(p.stock || "");
    setCategory(p.category || "");
    setBrand(p.brand || "");
    setSku(p.sku || "");
    setWeight(p.weight ? String(p.weight) : "");
    setPackageLength(p.packageLength ? String(p.packageLength) : "");
    setPackageWidth(p.packageWidth ? String(p.packageWidth) : "");
    setPackageHeight(p.packageHeight ? String(p.packageHeight) : "");
    setDeliveryDays(p.deliveryDays || "5");
    setDeliveryCharge(Number(p.deliveryCharge) > 0 ? String(p.deliveryCharge) : "0");
    setAdvancePayment(Boolean(p.advancePayment));
    setAdvanceAmount(p.advanceAmount ? String(p.advanceAmount) : "");
    setReturnEligible(Boolean(p.returnEligible));
    setReplacementEligible(Boolean(p.replacementEligible));
    setReturnWindowDays(p.returnWindowDays ? String(p.returnWindowDays) : "7");
    setPolicyNotes(p.policyNotes || "");

    const fromArray = Array.isArray(p.images) ? p.images : [];
    const fromSingle =
      p.image && !fromArray.includes(p.image) ? [p.image] : [];
    const imgs = [...fromArray, ...fromSingle].filter(Boolean);
    setImageSlots(
      imgs.map((url) => ({ file: null, preview: url, existing: true }))
    );

    if (typeof window !== "undefined") {
      window.scrollTo({
        top: document.body.scrollHeight,
        behavior: "smooth",
      });
    }
  };

  const resetForm = () => {
    setEditingId(null);
    setName("");
    setDescription("");
    setPrice("");
    setOriginalPrice("");
    setStock("");
    setCategory("");
    setBrand("");
    setSku("");
    setWeight("");
    setPackageLength("");
    setPackageWidth("");
    setPackageHeight("");
    setDeliveryDays("5");
    setDeliveryCharge("0");
    setAdvancePayment(false);
    setAdvanceAmount("");
    setReturnEligible(false);
    setReplacementEligible(false);
    setReturnWindowDays("7");
    setPolicyNotes("");
    imageSlots.forEach((s) => {
      if (!s.existing && s.preview?.startsWith("blob:"))
        URL.revokeObjectURL(s.preview);
    });
    setImageSlots([]);
  };

  /* ── filtered lists ── */
  const filteredProducts = products.filter(
    (p) =>
      p.name?.toLowerCase().includes(searchProd.toLowerCase()) ||
      p.category?.toLowerCase().includes(searchProd.toLowerCase()) ||
      p.brand?.toLowerCase().includes(searchProd.toLowerCase())
  );

  const filteredCustomers = customers.filter(
    (c) =>
      c.name?.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.email?.toLowerCase().includes(customerSearch.toLowerCase()) ||
      c.phone?.toString().includes(customerSearch.trim())
  );

  const catColor = (cat) =>
    CAT_COLORS[categories.indexOf(cat) % CAT_COLORS.length] || "#f0f0f0";
  const discP = (orig, sell) =>
    orig > sell ? Math.round(((orig - sell) / orig) * 100) : 0;
  const formatDate = (d) =>
    d
      ? new Date(d).toLocaleDateString("en-IN", {
          day: "2-digit",
          month: "short",
          year: "numeric",
        })
      : "—";
  const initials = (n) =>
    n
      ?.trim()
      .split(" ")
      .map((x) => x[0])
      .join("")
      .toUpperCase()
      .slice(0, 2) || "?";

  const inp = {
    width: "100%",
    padding: "11px 14px",
    border: "2px solid #e5e5e5",
    borderRadius: "8px",
    fontSize: "14px",
    color: "#111",
    background: "white",
    outline: "none",
    transition: "border-color 0.15s",
    boxSizing: "border-box",
    fontFamily: "'DM Sans', sans-serif",
  };
  const lbl = {
    display: "block",
    fontSize: "11px",
    fontWeight: "800",
    color: "#555",
    letterSpacing: "1px",
    textTransform: "uppercase",
    marginBottom: "7px",
  };
  const fo = (e) => (e.target.style.borderColor = "#FEE12B");
  const bl = (e) => (e.target.style.borderColor = "#e5e5e5");
  // Req component is defined at module scope (above) to avoid re-creation during render

  return (
    <div
      style={{
        background: "#F7F7F5",
        minHeight: "100vh",
        fontFamily: "'DM Sans', sans-serif",
      }}
    >
      {/* HEADER */}
      <div
        style={{
          background: "#111",
          padding: isMobile ? "24px 16px 20px" : "40px 40px 28px",
          borderBottom: "4px solid #FEE12B",
        }}
      >
        <div
          style={{
            maxWidth: "1400px",
            margin: "0 auto",
            display: "flex",
            justifyContent: "space-between",
            alignItems: isMobile ? "flex-start" : "flex-end",
            flexDirection: isMobile ? "column" : "row",
            gap: "12px",
          }}
        >
          <div>
            <p
              style={{
                fontSize: "10px",
                fontWeight: "700",
                letterSpacing: "3px",
                textTransform: "uppercase",
                color: "#FEE12B",
                marginBottom: "6px",
              }}
            >
              RouterKart · Admin
            </p>
            <h1
              style={{
                color: "white",
                fontSize: isMobile ? "26px" : "clamp(26px,4vw,44px)",
                fontWeight: "900",
                letterSpacing: "-1px",
                margin: 0,
              }}
            >
              Dashboard
            </h1>
          </div>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button
              onClick={() => setShowCatPanel((v) => !v)}
              style={{
                padding: "10px 16px",
                background: showCatPanel
                  ? "#FEE12B"
                  : "rgba(255,255,255,0.08)",
                color: showCatPanel ? "#111" : "white",
                border: `1px solid ${
                  showCatPanel ? "#FEE12B" : "rgba(255,255,255,0.15)"
                }`,
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Categories {showCatPanel ? "▲" : "▼"}
            </button>
            <button
              onClick={() => setShowCustomers((v) => !v)}
              style={{
                padding: "10px 16px",
                background: showCustomers
                  ? "#FEE12B"
                  : "rgba(255,255,255,0.08)",
                color: showCustomers ? "#111" : "white",
                border: `1px solid ${
                  showCustomers ? "#FEE12B" : "rgba(255,255,255,0.15)"
                }`,
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Customers {showCustomers ? "▲" : "▼"}
            </button>
            <button
              onClick={() => router.push("/admin/settings")}
              style={{
                padding: "10px 16px",
                background: "#FEE12B",
                color: "#111",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "800",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Delivery Settings
            </button>
            <button
              onClick={() => {
                setShowLeads((v) => {
                  const next = !v;
                  if (next) fetchEnquiries();
                  return next;
                });
              }}
              style={{
                padding: "10px 16px",
                background: showLeads
                  ? "#FEE12B"
                  : "rgba(255,255,255,0.08)",
                color: showLeads ? "#111" : "white",
                border: `1px solid ${
                  showLeads ? "#FEE12B" : "rgba(255,255,255,0.15)"
                }`,
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>Leads {showLeads ? "▲" : "▼"}</span>
              {enquiryCounts.new > 0 && (
                <span
                  style={{
                    background: "#ef4444",
                    color: "#fff",
                    fontSize: "11px",
                    fontWeight: "900",
                    padding: "1px 7px",
                    borderRadius: "999px",
                  }}
                >
                  {enquiryCounts.new}
                </span>
              )}
            </button>
            <button
              onClick={() => router.push("/admin/visitors")}
              style={{
                padding: "10px 16px",
                background: "rgba(255,255,255,0.08)",
                color: "white",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Site Visitors
            </button>
            <button
              onClick={() => router.push("/admin/orders")}
              style={{
                padding: "10px 16px",
                background: "rgba(255,255,255,0.08)",
                color: "white",
                border: "1px solid rgba(255,255,255,0.15)",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <span>Orders</span>
              {unseenOrderCount > 0 && (
                <span
                  aria-label={`${unseenOrderCount} new unseen orders`}
                  style={{
                    background: "#ef4444",
                    color: "#fff",
                    fontSize: "11px",
                    fontWeight: "900",
                    padding: "1px 7px",
                    borderRadius: "999px",
                  }}
                >
                  {unseenOrderCount}
                </span>
              )}
            </button>
            <button
              onClick={() => {
                if (typeof window !== "undefined") localStorage.clear();
                router.push("/admin/login");
              }}
              style={{
                padding: "10px 16px",
                background: "#dc2626",
                color: "white",
                border: "none",
                borderRadius: "8px",
                cursor: "pointer",
                fontSize: "13px",
                fontWeight: "700",
                fontFamily: "'DM Sans', sans-serif",
              }}
            >
              Logout
            </button>
          </div>
        </div>
      </div>

      <div
        style={{
          maxWidth: "1400px",
          margin: "0 auto",
          padding: isMobile ? "16px" : "28px 40px",
        }}
      >
        {/* LEADS & ENQUIRIES PANEL */}
        {showLeads && (
          <AdminLeadsPanel
            enquiries={enquiries}
            counts={enquiryCounts}
            loading={leadsLoading}
            onRefresh={fetchEnquiries}
            onEnquiryUpdated={handleEnquiryUpdated}
          />
        )}

        {/* CATEGORY PANEL */}
        {showCatPanel && (
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "18px 14px" : "24px",
              border: "2px solid #FEE12B",
              marginBottom: "20px",
              boxShadow: "0 4px 20px rgba(254,225,43,0.15)",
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
              <h3
                style={{
                  fontWeight: "900",
                  fontSize: "16px",
                  color: "#111",
                  margin: 0,
                }}
              >
                Manage Categories
              </h3>
              <span
                style={{
                  fontSize: "12px",
                  color: "#aaa",
                  fontWeight: "600",
                }}
              >
                {categories.length} categories
              </span>
            </div>
            <div
              style={{
                display: "flex",
                gap: "10px",
                marginBottom: "20px",
                flexWrap: "wrap",
              }}
            >
              <input
                placeholder="New category name"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleAddCat()}
                style={{ ...inp, flex: 1, minWidth: "220px" }}
                onFocus={fo}
                onBlur={bl}
              />
              <button
                onClick={handleAddCat}
                style={{
                  padding: "11px 20px",
                  background: "#FEE12B",
                  color: "#111",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "800",
                  fontSize: "14px",
                  cursor: "pointer",
                  whiteSpace: "nowrap",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                + Add
              </button>
            </div>
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "1fr 1fr"
                  : "repeat(auto-fill, minmax(200px, 1fr))",
                gap: "10px",
              }}
            >
              {categories.map((cat, idx) => {
                const inUse = products.filter(
                  (p) => p.category === cat
                ).length;
                return (
                  <div
                    key={idx}
                    style={{
                      background: "#F7F7F5",
                      borderRadius: "10px",
                      padding: "12px 14px",
                      border: "1px solid #eee",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      gap: "8px",
                    }}
                  >
                    {editCatIdx === idx ? (
                      <input
                        value={editCatVal}
                        onChange={(e) => setEditCatVal(e.target.value)}
                        autoFocus
                        onKeyDown={(e) => {
                          if (e.key === "Enter") handleSaveEditCat();
                          if (e.key === "Escape") {
                            setEditCatIdx(null);
                            setEditCatVal("");
                          }
                        }}
                        style={{
                          ...inp,
                          padding: "6px 10px",
                          fontSize: "13px",
                          flex: 1,
                        }}
                        onFocus={fo}
                        onBlur={bl}
                      />
                    ) : (
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                          }}
                        >
                          <span
                            style={{
                              width: "10px",
                              height: "10px",
                              borderRadius: "50%",
                              background: catColor(cat),
                              flexShrink: 0,
                            }}
                          />
                          <span
                            style={{
                              fontWeight: "700",
                              fontSize: "13px",
                              color: "#111",
                              overflow: "hidden",
                              textOverflow: "ellipsis",
                              whiteSpace: "nowrap",
                            }}
                          >
                            {cat}
                          </span>
                        </div>
                        <span
                          style={{
                            fontSize: "11px",
                            color: "#aaa",
                            marginLeft: "18px",
                          }}
                        >
                          {inUse} product{inUse !== 1 ? "s" : ""}
                        </span>
                      </div>
                    )}
                    {editCatIdx === idx ? (
                      <div style={{ display: "flex", gap: "5px" }}>
                        <button
                          onClick={handleSaveEditCat}
                          style={{
                            padding: "4px 10px",
                            background: "#FEE12B",
                            border: "none",
                            borderRadius: "5px",
                            fontWeight: "800",
                            fontSize: "12px",
                            cursor: "pointer",
                          }}
                        >
                          ✓
                        </button>
                        <button
                          onClick={() => {
                            setEditCatIdx(null);
                            setEditCatVal("");
                          }}
                          style={{
                            padding: "4px 8px",
                            background: "#eee",
                            border: "none",
                            borderRadius: "5px",
                            fontSize: "12px",
                            cursor: "pointer",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "flex", gap: "5px" }}>
                        <button
                          onClick={() => {
                            setEditCatIdx(idx);
                            setEditCatVal(cat);
                          }}
                          style={{
                            padding: "4px 8px",
                            background: "#f0f0f0",
                            border: "none",
                            borderRadius: "5px",
                            fontSize: "12px",
                            cursor: "pointer",
                          }}
                        >
                          <Pencil size={13} aria-hidden="true" />
                        </button>
                        <button
                          onClick={() => setDeleteCatIdx(idx)}
                          disabled={inUse > 0}
                          style={{
                            padding: "4px 8px",
                            background: inUse > 0 ? "#fafafa" : "#fff0f0",
                            border: "none",
                            borderRadius: "5px",
                            fontSize: "12px",
                            cursor:
                              inUse > 0 ? "not-allowed" : "pointer",
                            opacity: inUse > 0 ? 0.4 : 1,
                          }}
                        >
                          <Trash2 size={13} aria-hidden="true" color="#dc2626" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* CUSTOMERS PANEL */}
        {showCustomers && (
          <div
            style={{
              background: "white",
              borderRadius: "12px",
              padding: isMobile ? "18px 14px" : "24px",
              border: "2px solid #FEE12B",
              marginBottom: "20px",
              boxShadow: "0 4px 20px rgba(254,225,43,0.15)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "18px",
                flexWrap: "wrap",
                gap: "10px",
              }}
            >
              <div>
                <h3
                  style={{
                    fontWeight: "900",
                    fontSize: "16px",
                    color: "#111",
                    margin: "0 0 2px",
                  }}
                >
                  Customer Accounts
                </h3>
                <p
                  style={{
                    fontSize: "12px",
                    color: "#aaa",
                    margin: 0,
                    fontWeight: "600",
                  }}
                >
                  {customers.length} registered customer
                  {customers.length !== 1 ? "s" : ""}
                </p>
              </div>
              <button
                onClick={fetchCustomers}
                style={{
                  padding: "8px 14px",
                  background: "#f7f7f5",
                  border: "1px solid #eee",
                  borderRadius: "8px",
                  fontSize: "12px",
                  fontWeight: "700",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Refresh
              </button>
            </div>

            {/* Customer stats */}
            <div
              style={{
                display: "grid",
                gridTemplateColumns: isMobile
                  ? "1fr 1fr"
                  : "repeat(3, 1fr)",
                gap: "12px",
                marginBottom: "18px",
              }}
            >
              {[
                {
                  label: "Total Customers",
                  value: customers.length,
                  icon: Users,
                  color: "#2563eb",
                },
                {
                  label: "With Phone",
                  value: customers.filter((c) => c.phone).length,
                  icon: Smartphone,
                  color: "#16a34a",
                },
                {
                  label: "This Month",
                  value: customers.filter((c) => {
                    const d = new Date(c.createdAt);
                    return (
                      d.getMonth() === now.getMonth() &&
                      d.getFullYear() === now.getFullYear()
                    );
                  }).length,
                  icon: UserPlus,
                  color: "#7c3aed",
                },
              ].map((s, i) => (
                <div
                  key={i}
                  style={{
                    background: "#F7F7F5",
                    borderRadius: "10px",
                    padding: "14px 16px",
                    display: "flex",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <s.icon size={22} aria-hidden="true" />
                  <div>
                    <p
                      style={{
                        fontWeight: "900",
                        fontSize: "20px",
                        margin: "0 0 1px",
                        color: s.color,
                      }}
                    >
                      {s.value}
                    </p>
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#aaa",
                        margin: 0,
                        fontWeight: "600",
                      }}
                    >
                      {s.label}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            {/* Search */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                border: "1px solid #eee",
                borderRadius: "8px",
                padding: "0 14px",
                background: "#f9f9f9",
                marginBottom: "14px",
              }}
            >
              <Search size={15} aria-hidden="true" color="#888" />
              <input
                placeholder="Search by name, email or phone..."
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                style={{
                  border: "none",
                  outline: "none",
                  padding: "10px 0",
                  fontSize: "13px",
                  background: "transparent",
                  flex: 1,
                  fontFamily: "'DM Sans', sans-serif",
                }}
              />
            </div>

            {/* Table */}
            <div style={{ overflowX: "auto" }}>
              <table
                style={{
                  width: "100%",
                  borderCollapse: "collapse",
                  minWidth: "560px",
                }}
              >
                <thead>
                  <tr
                    style={{
                      background: "#F7F7F5",
                      borderBottom: "1px solid #eee",
                    }}
                  >
                    {["Customer", "Email", "Phone", "Came from", "Joined", "Orders"].map(
                      (col) => (
                        <th
                          key={col}
                          style={{
                            padding: "10px 14px",
                            textAlign: "left",
                            fontSize: "10px",
                            fontWeight: "800",
                            letterSpacing: "1.2px",
                            textTransform: "uppercase",
                            color: "#aaa",
                          }}
                        >
                          {col}
                        </th>
                      )
                    )}
                  </tr>
                </thead>
                <tbody>
                  {filteredCustomers.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        style={{
                          textAlign: "center",
                          padding: "32px",
                          color: "#aaa",
                          fontSize: "14px",
                        }}
                      >
                        {customers.length === 0
                          ? "Loading customers..."
                          : "No customers found"}
                      </td>
                    </tr>
                  ) : (
                    filteredCustomers.map((c) => (
                      <tr
                        key={c._id}
                        style={{ borderBottom: "1px solid #f5f5f5" }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#FAFAF8")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "white")
                        }
                      >
                        <td style={{ padding: "12px 14px" }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            }}
                          >
                            <div
                              style={{
                                width: "34px",
                                height: "34px",
                                borderRadius: "50%",
                                background: "#FEE12B",
                                display: "flex",
                                alignItems: "center",
                                justifyContent: "center",
                                fontWeight: "900",
                                fontSize: "12px",
                                color: "#111",
                                flexShrink: 0,
                              }}
                            >
                              {initials(c.name)}
                            </div>
                            <span
                              style={{
                                fontWeight: "700",
                                fontSize: "13px",
                                color: "#111",
                              }}
                            >
                              {c.name}
                            </span>
                          </div>
                        </td>
                        <td
                          style={{
                            padding: "12px 14px",
                            fontSize: "13px",
                            color: "#555",
                          }}
                        >
                          {c.email}
                        </td>
                        <td
                          style={{
                            padding: "12px 14px",
                            fontSize: "13px",
                            color: c.phone ? "#111" : "#ccc",
                            fontWeight: c.phone ? "600" : "400",
                          }}
                        >
                          {c.phone ? `+91 ${c.phone}` : "—"}
                        </td>
                        <td style={{ padding: "12px 14px", fontSize: "12px", color: "#555" }}>
                          {c.attribution ? (
                            <>
                              <SourceBadge source={c.attribution.source} />
                              {(c.attribution.city || c.attribution.state) && (
                                <div style={{ marginTop: "3px", color: "#888" }}>
                                  {[c.attribution.city, c.attribution.state].filter(Boolean).join(", ")}
                                </div>
                              )}
                            </>
                          ) : (
                            <span style={{ color: "#ccc" }}>—</span>
                          )}
                        </td>
                        <td
                          style={{
                            padding: "12px 14px",
                            fontSize: "12px",
                            color: "#888",
                          }}
                        >
                          {formatDate(c.createdAt)}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span
                            style={{
                              fontWeight: "800",
                              fontSize: "13px",
                              color: "#2563eb",
                            }}
                          >
                            {c.orderCount || 0}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* STATS */}
        {stats.lowStock > 0 && (
          <div
            style={{
              background: "#FFFCEB",
              border: "2px solid #FEE12B",
              borderRadius: "10px",
              padding: "12px 18px",
              marginBottom: "18px",
              fontSize: "14px",
              color: "#555",
              fontWeight: "600",
            }}
          >
            <strong>
              {stats.lowStock} product{stats.lowStock > 1 ? "s are" : " is"}{" "}
              running low on stock
            </strong>
          </div>
        )}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: isMobile
              ? "1fr 1fr"
              : "repeat(5, 1fr)",
            gap: "12px",
            marginBottom: "20px",
          }}
        >
          {[
            {
              label: "Products",
              value: stats.totalProducts,
              icon: Package,
            },
            {
              label: "Low Stock",
              value: stats.lowStock,
              icon: TriangleAlert,
              danger: true,
            },
            {
              label: "Categories",
              value: categories.length,
              icon: Layers,
            },
            {
              label: "Inventory Value",
              value: `₹${sales.revenue?.toLocaleString()}`,
              icon: IndianRupee,
            },
            {
              label: "Avg. Price",
              value: `₹${sales.avgPrice}`,
              icon: ChartColumn,
            },
          ].map((s, i) => (
            <div
              key={i}
              style={{
                background: "white",
                borderRadius: "10px",
                padding: "14px",
                display: "flex",
                alignItems: "center",
                gap: "12px",
                border: "1px solid #ececec",
                boxShadow: "0 2px 8px rgba(0,0,0,0.04)",
              }}
            >
              <s.icon size={20} aria-hidden="true" />
              <div style={{ minWidth: 0 }}>
                <p
                  style={{
                    fontWeight: "900",
                    fontSize: "17px",
                    margin: "0 0 1px",
                    color:
                      s.danger && s.value > 0 ? "#dc2626" : "#111",
                  }}
                >
                  {s.value}
                </p>
                <p
                  style={{
                    fontSize: "10px",
                    color: "#aaa",
                    margin: 0,
                    fontWeight: "600",
                  }}
                >
                  {s.label}
                </p>
              </div>
            </div>
          ))}
        </div>

        {/* PRODUCT TABLE */}
        <div
          style={{
            background: "white",
            borderRadius: "12px",
            border: "1px solid #ececec",
            overflow: "hidden",
            marginBottom: "20px",
            boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "16px 20px",
              borderBottom: "1px solid #f0f0f0",
              flexWrap: "wrap",
              gap: "10px",
            }}
          >
            <h3
              style={{
                fontWeight: "900",
                fontSize: "15px",
                color: "#111",
                margin: 0,
              }}
            >
              All Products
            </h3>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                border: "1px solid #eee",
                borderRadius: "6px",
                padding: "0 12px",
                background: "#f9f9f9",
              }}
            >
              <Search size={15} aria-hidden="true" color="#888" />
              <input
                placeholder="Search..."
                value={searchProd}
                onChange={(e) => setSearchProd(e.target.value)}
                style={{
                  border: "none",
                  outline: "none",
                  padding: "8px 0",
                  fontSize: "13px",
                  background: "transparent",
                  fontFamily: "'DM Sans', sans-serif",
                  width: isMobile ? "100px" : "160px",
                }}
              />
            </div>
          </div>
          <div style={{ overflowX: "auto" }}>
            <table
              style={{
                width: "100%",
                borderCollapse: "collapse",
                minWidth: "680px",
              }}
            >
              <thead>
                <tr
                  style={{
                    background: "#F7F7F5",
                    borderBottom: "1px solid #eee",
                  }}
                >
                  {[
                    "Product",
                    "Category",
                    "Price",
                    "Stock",
                    "Delivery",
                    "Actions",
                  ].map((col) => (
                    <th
                      key={col}
                      style={{
                        padding: "10px 14px",
                        textAlign: "left",
                        fontSize: "10px",
                        fontWeight: "800",
                        letterSpacing: "1.2px",
                        textTransform: "uppercase",
                        color: "#aaa",
                      }}
                    >
                      {col}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{ textAlign: "center", padding: "40px" }}
                    >
                      <div
                        style={{
                          width: "28px",
                          height: "28px",
                          border: "3px solid #eee",
                          borderTop: "3px solid #FEE12B",
                          borderRadius: "50%",
                          animation: "spin 0.8s linear infinite",
                          margin: "0 auto",
                        }}
                      />
                    </td>
                  </tr>
                ) : filteredProducts.length === 0 ? (
                  <tr>
                    <td
                      colSpan={6}
                      style={{
                        textAlign: "center",
                        padding: "32px",
                        color: "#aaa",
                        fontSize: "14px",
                      }}
                    >
                      No products found
                    </td>
                  </tr>
                ) : (
                  filteredProducts.map((p) => {
                    const thumb =
                      (Array.isArray(p.images) && p.images[0]) ||
                      p.image ||
                      undefined;
                    const imgCount =
                      p.images?.length || (p.image ? 1 : 0);
                    return (
                      <tr
                        key={p._id}
                        style={{ borderBottom: "1px solid #f5f5f5" }}
                        onMouseEnter={(e) =>
                          (e.currentTarget.style.background = "#FAFAF8")
                        }
                        onMouseLeave={(e) =>
                          (e.currentTarget.style.background = "white")
                        }
                      >
                        <td style={{ padding: "12px 14px" }}>
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "10px",
                            }}
                          >
                            <div
                              style={{
                                position: "relative",
                                flexShrink: 0,
                              }}
                            >
                              {thumb ? (
                                <img
                                  src={thumb}
                                  alt={p.name}
                                  style={{
                                    width: "42px",
                                    height: "42px",
                                    objectFit: "cover",
                                    borderRadius: "8px",
                                    border: "1px solid #f0f0f0",
                                  }}
                                />
                              ) : (
                                <div
                                  style={{
                                    width: "42px",
                                    height: "42px",
                                    background: "#f5f5f0",
                                    borderRadius: "8px",
                                    display: "flex",
                                    alignItems: "center",
                                    justifyContent: "center",
                                    fontSize: "18px",
                                  }}
                                >
                                  <Package size={18} aria-hidden="true" color="#bbb" />
                                </div>
                              )}
                              {imgCount > 1 && (
                                <span
                                  style={{
                                    position: "absolute",
                                    bottom: "-4px",
                                    right: "-4px",
                                    background: "#FEE12B",
                                    color: "#111",
                                    fontSize: "9px",
                                    fontWeight: "900",
                                    padding: "1px 5px",
                                    borderRadius: "8px",
                                    border: "1px solid white",
                                  }}
                                >
                                  +{imgCount - 1}
                                </span>
                              )}
                            </div>
                            <div style={{ minWidth: 0 }}>
                              <p
                                style={{
                                  fontWeight: "700",
                                  fontSize: "13px",
                                  color: "#111",
                                  margin: "0 0 2px",
                                  overflow: "hidden",
                                  textOverflow: "ellipsis",
                                  whiteSpace: "nowrap",
                                  maxWidth: "150px",
                                }}
                              >
                                {p.name}
                              </p>
                              {p.brand && (
                                <p
                                  style={{
                                    fontSize: "11px",
                                    color: "#aaa",
                                    margin: 0,
                                  }}
                                >
                                  {p.brand}
                                </p>
                              )}
                            </div>
                          </div>
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span
                            style={{
                              display: "inline-block",
                              padding: "3px 8px",
                              borderRadius: "4px",
                              fontSize: "11px",
                              fontWeight: "800",
                              color: "#111",
                              background: catColor(p.category),
                            }}
                          >
                            {p.category}
                          </span>
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span
                            style={{
                              fontWeight: "900",
                              fontSize: "14px",
                            }}
                          >
                            ₹{p.price?.toLocaleString()}
                          </span>
                          {p.originalPrice &&
                            +p.originalPrice > +p.price && (
                              <div
                                style={{
                                  display: "flex",
                                  alignItems: "center",
                                  gap: "4px",
                                  marginTop: "2px",
                                }}
                              >
                                <span
                                  style={{
                                    fontSize: "11px",
                                    color: "#bbb",
                                    textDecoration: "line-through",
                                  }}
                                >
                                  ₹{p.originalPrice?.toLocaleString()}
                                </span>
                                <span
                                  style={{
                                    fontSize: "10px",
                                    fontWeight: "800",
                                    color: "#fff",
                                    background: "#e53e3e",
                                    padding: "1px 5px",
                                    borderRadius: "3px",
                                  }}
                                >
                                  {discP(+p.originalPrice, +p.price)}%
                                </span>
                              </div>
                            )}
                          {p.advancePayment && (
                            <div style={{ marginTop: "4px" }}>
                              <span
                                style={{
                                  display: "inline-block",
                                  fontSize: "10px",
                                  fontWeight: "800",
                                  color: "#111",
                                  background: "#FEE12B",
                                  padding: "2px 6px",
                                  borderRadius: "4px",
                                }}
                              >
                                ₹{p.advanceAmount || 0} Adv
                              </span>
                            </div>
                          )}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span
                            style={{
                              fontWeight: "800",
                              fontSize: "14px",
                              color:
                                +p.stock === 0
                                  ? "#dc2626"
                                  : +p.stock <= 3
                                  ? "#cc8800"
                                  : "#16a34a",
                            }}
                          >
                            {p.stock}
                          </span>
                          {+p.stock > 0 && +p.stock <= 3 && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "9px",
                                color: "#cc8800",
                                fontWeight: "700",
                              }}
                            >
                              LOW
                            </span>
                          )}
                          {+p.stock === 0 && (
                            <span
                              style={{
                                display: "block",
                                fontSize: "9px",
                                color: "#dc2626",
                                fontWeight: "700",
                              }}
                            >
                              OUT
                            </span>
                          )}
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <span
                            style={{
                              fontSize: "13px",
                              fontWeight: "700",
                              color: "#2563eb",
                            }}
                          >
                            {p.deliveryDays || 5}d
                          </span>
                          <div
                            style={{
                              fontSize: "11px",
                              fontWeight: "700",
                              color: Number(p.deliveryCharge) > 0 ? "#555" : "#16a34a",
                              marginTop: "2px",
                            }}
                          >
                            {Number(p.deliveryCharge) > 0
                              ? `₹${Number(p.deliveryCharge).toLocaleString("en-IN")} ship`
                              : "Free ship"}
                          </div>
                        </td>
                        <td style={{ padding: "12px 14px" }}>
                          <div style={{ display: "flex", gap: "6px" }}>
                            <button
                              onClick={() => startEdit(p)}
                              style={{
                                padding: "6px 10px",
                                background: "#f7f7f5",
                                border: "1px solid #eee",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12px",
                                fontWeight: "700",
                                fontFamily: "'DM Sans', sans-serif",
                              }}
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => setDeleteId(p._id)}
                              style={{
                                padding: "6px 8px",
                                background: "#fff0f0",
                                border: "1px solid #fecaca",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12px",
                              }}
                            >
                              <Trash2 size={13} aria-hidden="true" color="#dc2626" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* ADD / EDIT FORM */}
        <div
          style={{
            background: "white",
            borderRadius: "12px",
            padding: isMobile ? "18px 14px" : "28px",
            border: "1px solid #ececec",
            boxShadow: "0 2px 10px rgba(0,0,0,0.04)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "20px",
              paddingBottom: "14px",
              borderBottom: "2px solid #111",
            }}
          >
            <h3
              style={{
                fontWeight: "900",
                fontSize: "16px",
                color: "#111",
                margin: 0,
              }}
            >
              {editingId ? "Edit Product" : "Add New Product"}
            </h3>
            {editingId && (
              <button
                onClick={resetForm}
                style={{
                  padding: "7px 14px",
                  background: "transparent",
                  border: "2px solid #eee",
                  borderRadius: "8px",
                  fontWeight: "700",
                  fontSize: "12px",
                  cursor: "pointer",
                  color: "#666",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                ✕ Cancel
              </button>
            )}
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: isMobile ? "column" : "row",
              gap: "24px",
            }}
          >
            <div style={{ flex: 1 }}>
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                  gap: "14px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <label style={lbl}>
                    Product Name <Req />
                  </label>
                  <input
                    style={inp}
                    placeholder="e.g. TP-Link Archer AX73"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                </div>
                <div>
                  <label style={lbl}>
                    Category <Req />
                  </label>
                  <select
                    style={inp}
                    value={category}
                    onChange={(e) => {
                      if (e.target.value === "__new__") {
                        const n = window.prompt(
                          "Enter new category name:"
                        );
                        if (n?.trim()) {
                          const val = n.trim();
                          if (
                            !categories
                              .map((c) => c.toLowerCase())
                              .includes(val.toLowerCase())
                          ) {
                            setCategories((prev) => {
                              const u = [...prev, val];
                              saveCats(u);
                              return u;
                            });
                            toast.success(`"${val}" added`);
                          }
                          setCategory(val);
                        }
                      } else {
                        setCategory(e.target.value);
                      }
                    }}
                  >
                    <option value="">Select category</option>
                    {categories.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                    <option value="__new__">
                      Add new category…
                    </option>
                  </select>
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                  gap: "14px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <label style={lbl}>
                    Selling Price (₹) <Req />
                  </label>
                  <input
                    style={inp}
                    placeholder="e.g. 999"
                    type="number"
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                  <p
                    style={{
                      fontSize: "11px",
                      color: "#aaa",
                      margin: "4px 0 0",
                    }}
                  >
                    Price customer pays
                  </p>
                </div>
                <div>
                  <label style={lbl}>Original / MRP (₹)</label>
                  <input
                    style={{
                      ...inp,
                      borderColor:
                        originalPrice && +originalPrice < +price
                          ? "#e53e3e"
                          : "#e5e5e5",
                    }}
                    placeholder="Leave blank if no discount"
                    type="number"
                    value={originalPrice}
                    onChange={(e) => setOriginalPrice(e.target.value)}
                    onFocus={(e) =>
                      (e.target.style.borderColor = "#FEE12B")
                    }
                    onBlur={(e) =>
                      (e.target.style.borderColor =
                        originalPrice && +originalPrice < +price
                          ? "#e53e3e"
                          : "#e5e5e5")
                    }
                  />
                  {originalPrice && price && +originalPrice > +price && (
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#16a34a",
                        fontWeight: "700",
                        margin: "4px 0 0",
                      }}
                    >
                      ₹<s>{(+originalPrice).toLocaleString()}</s> → ₹
                      {(+price).toLocaleString()} (
                      {discP(+originalPrice, +price)}% OFF)
                    </p>
                  )}
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                  gap: "14px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <label style={lbl}>
                    Stock <Req />
                  </label>
                  <input
                    style={inp}
                    placeholder="0"
                    type="number"
                    value={stock}
                    onChange={(e) => setStock(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                </div>
                <div>
                  <label style={lbl}>
                    Delivery Days <Req />
                  </label>
                  <div
                    style={{
                      display: "flex",
                      gap: "8px",
                      alignItems: "center",
                    }}
                  >
                    <input
                      style={{ ...inp, flex: 1 }}
                      placeholder="5"
                      type="number"
                      min="1"
                      max="30"
                      value={deliveryDays}
                      onChange={(e) => setDeliveryDays(e.target.value)}
                      onFocus={fo}
                      onBlur={bl}
                    />
                    <span
                      style={{
                        fontSize: "12px",
                        color: "#888",
                        fontWeight: "600",
                        whiteSpace: "nowrap",
                      }}
                    >
                      days
                    </span>
                  </div>
                  {deliveryDays && (
                    <p
                      style={{
                        fontSize: "11px",
                        color: "#2563eb",
                        fontWeight: "600",
                        margin: "4px 0 0",
                      }}
                    >
                      Delivers by{" "}
                      {(() => {
                        const d = new Date();
                        d.setDate(d.getDate() + +deliveryDays);
                        return d.toLocaleDateString("en-IN", {
                          day: "numeric",
                          month: "long",
                        });
                      })()}
                    </p>
                  )}
                </div>
              </div>

              {/* DELIVERY CHARGE */}
              <div style={{ marginBottom: "14px" }}>
                <label style={lbl}>
                  Delivery Charge (₹ per unit) <Req />
                </label>
                <div style={{ display: "flex", gap: "12px", alignItems: "center", flexWrap: "wrap" }}>
                  <input
                    style={{ ...inp, flex: "1 1 160px", opacity: Number(deliveryCharge) === 0 ? 0.6 : 1 }}
                    placeholder="e.g. 60"
                    type="number"
                    min="0"
                    step="1"
                    value={deliveryCharge}
                    onChange={(e) => setDeliveryCharge(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                  <label
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      fontSize: "13px",
                      fontWeight: "700",
                      color: "#166534",
                      cursor: "pointer",
                      whiteSpace: "nowrap",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={deliveryCharge !== "" && Number(deliveryCharge) === 0}
                      onChange={(e) => setDeliveryCharge(e.target.checked ? "0" : "")}
                      style={{ accentColor: "#16a34a", width: "16px", height: "16px" }}
                    />
                    Free delivery
                  </label>
                </div>
                <p style={{ fontSize: "11px", color: "#888", margin: "4px 0 0" }}>
                  Charged to the customer for each unit in the cart. The Delhivery shipment is booked
                  from the order page.
                </p>
              </div>

              {/* SHIPPING MEASUREMENTS */}
              <div
                style={{
                  background: "#f0fdf4",
                  border: "1.5px solid #86efac",
                  borderRadius: "10px",
                  padding: "16px 18px",
                  marginBottom: "14px",
                }}
              >
                <div style={{ marginBottom: "12px" }}>
                  <label style={{ ...lbl, color: "#166534", marginBottom: "2px" }}>
                    SHIPPING MEASUREMENTS (COMPULSORY) <Req />
                  </label>
                  <p style={{ fontSize: "11px", color: "#15803d", margin: 0 }}>
                    Mandatory product package weight and dimensions for courier delivery.
                  </p>
                </div>

                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: isMobile ? "1fr" : "repeat(4, 1fr)",
                    gap: "10px",
                  }}
                >
                  <div>
                    <label style={lbl}>Weight (Grams) <Req /></label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <input
                        style={inp}
                        placeholder="e.g. 450"
                        type="number"
                        min="1"
                        value={weight}
                        onChange={(e) => setWeight(e.target.value)}
                        onFocus={fo}
                        onBlur={bl}
                      />
                      <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>g</span>
                    </div>
                  </div>

                  <div>
                    <label style={lbl}>Length (cm) <Req /></label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <input
                        style={inp}
                        placeholder="e.g. 20"
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={packageLength}
                        onChange={(e) => setPackageLength(e.target.value)}
                        onFocus={fo}
                        onBlur={bl}
                      />
                      <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>cm</span>
                    </div>
                  </div>

                  <div>
                    <label style={lbl}>Width (cm) <Req /></label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <input
                        style={inp}
                        placeholder="e.g. 15"
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={packageWidth}
                        onChange={(e) => setPackageWidth(e.target.value)}
                        onFocus={fo}
                        onBlur={bl}
                      />
                      <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>cm</span>
                    </div>
                  </div>

                  <div>
                    <label style={lbl}>Height (cm) <Req /></label>
                    <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                      <input
                        style={inp}
                        placeholder="e.g. 5"
                        type="number"
                        min="0.1"
                        step="0.1"
                        value={packageHeight}
                        onChange={(e) => setPackageHeight(e.target.value)}
                        onFocus={fo}
                        onBlur={bl}
                      />
                      <span style={{ fontSize: "11px", color: "#666", fontWeight: "700" }}>cm</span>
                    </div>
                  </div>
                </div>

                {packageLength && packageWidth && packageHeight && (
                  <p style={{ fontSize: "11px", color: "#166534", margin: "8px 0 0", fontWeight: "600" }}>
                    Volumetric Weight: {(((+packageLength) * (+packageWidth) * (+packageHeight)) / 5000).toFixed(3)} kg ({Math.round((((+packageLength) * (+packageWidth) * (+packageHeight)) / 5000) * 1000)}g)
                  </p>
                )}
              </div>

              {/* ADVANCE PAYMENT TOGGLE & AMOUNT */}
              <div
                style={{
                  background: "#f9f9f8",
                  border: "1px solid #e8e8e5",
                  borderRadius: "10px",
                  padding: "16px 18px",
                  marginBottom: "14px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                  }}
                >
                  <div>
                    <label style={{ ...lbl, marginBottom: "2px" }}>
                      ADVANCE PAYMENT
                    </label>
                    <p
                      style={{
                        fontSize: "12px",
                        color: "#777",
                        margin: 0,
                        lineHeight: 1.4,
                      }}
                    >
                      Require customers to pay part of the price upfront to book
                      this item
                    </p>
                  </div>
                  <div
                    onClick={() => {
                      setAdvancePayment((prev) => {
                        const next = !prev;
                        if (!next) setAdvanceAmount("");
                        return next;
                      });
                    }}
                    role="switch"
                    aria-checked={advancePayment}
                    style={{
                      width: "48px",
                      height: "26px",
                      borderRadius: "13px",
                      background: advancePayment ? "#FEE12B" : "#E5E7EB",
                      cursor: "pointer",
                      position: "relative",
                      transition:
                        "background 0.25s ease, box-shadow 0.25s ease",
                      boxShadow: advancePayment
                        ? "0 2px 6px rgba(254, 225, 43, 0.4)"
                        : "inset 0 1px 2px rgba(0,0,0,0.08)",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "20px",
                        height: "20px",
                        borderRadius: "50%",
                        background: advancePayment ? "#111111" : "#FFFFFF",
                        position: "absolute",
                        top: "3px",
                        left: advancePayment ? "25px" : "3px",
                        transition:
                          "left 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s ease",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                      }}
                    />
                  </div>
                </div>

                {advancePayment && (
                  <div
                    style={{
                      marginTop: "14px",
                      paddingTop: "14px",
                      borderTop: "1px solid #ebebea",
                    }}
                  >
                    <label style={lbl}>
                      ADVANCE AMOUNT (₹) <Req />
                    </label>
                    <input
                      style={{
                        ...inp,
                        borderColor:
                          (advanceAmount &&
                            price &&
                            +advanceAmount >= +price) ||
                          (advanceAmount && +advanceAmount <= 0)
                            ? "#e53e3e"
                            : "#e5e5e5",
                      }}
                      placeholder="e.g. 200"
                      type="number"
                      min="1"
                      value={advanceAmount}
                      onChange={(e) => setAdvanceAmount(e.target.value)}
                      onFocus={fo}
                      onBlur={bl}
                    />
                    {advanceAmount !== "" &&
                      !isNaN(advanceAmount) &&
                      price &&
                      +price > 0 && (
                        <div
                          style={{ marginTop: "6px", fontSize: "11px" }}
                        >
                          {+advanceAmount >= +price ? (
                            <span
                              style={{
                                color: "#dc2626",
                                fontWeight: "700",
                              }}
                            >
                              Advance amount (₹{+advanceAmount}) must be
                              strictly less than selling price (₹
                              {(+price).toLocaleString()})
                            </span>
                          ) : +advanceAmount <= 0 ? (
                            <span
                              style={{
                                color: "#dc2626",
                                fontWeight: "700",
                              }}
                            >
                              Advance amount must be greater than ₹0
                            </span>
                          ) : (
                            <span
                              style={{
                                color: "#16a34a",
                                fontWeight: "700",
                              }}
                            >
                              Advance: ₹
                              {(+advanceAmount).toLocaleString()} · Due on
                              Delivery: ₹
                              {(
                                +price - +advanceAmount
                              ).toLocaleString()}{" "}
                              (
                              {Math.round(
                                (+advanceAmount / +price) * 100
                              )}
                              % of total)
                            </span>
                          )}
                        </div>
                      )}
                  </div>
                )}
              </div>

              {/* RETURN & REPLACEMENT POLICY */}
              <div
                style={{
                  background: "#f9f9f8",
                  border: "1px solid #e8e8e5",
                  borderRadius: "10px",
                  padding: "16px 18px",
                  marginBottom: "14px",
                }}
              >
                <label style={{ ...lbl, marginBottom: "12px" }}>
                  RETURN & REPLACEMENT POLICY
                </label>

                {/* Returns toggle */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    marginBottom: "12px",
                  }}
                >
                  <div>
                    <p
                      style={{
                        fontSize: "13px",
                        fontWeight: "700",
                        color: "#333",
                        margin: "0 0 2px",
                      }}
                    >
                      Returns Eligible
                    </p>
                    <p
                      style={{
                        fontSize: "12px",
                        color: "#777",
                        margin: 0,
                        lineHeight: 1.4,
                      }}
                    >
                      Allow customers to return this product within the
                      specified window
                    </p>
                  </div>
                  <div
                    onClick={() => setReturnEligible((prev) => !prev)}
                    role="switch"
                    aria-checked={returnEligible}
                    style={{
                      width: "48px",
                      height: "26px",
                      borderRadius: "13px",
                      background: returnEligible ? "#FEE12B" : "#E5E7EB",
                      cursor: "pointer",
                      position: "relative",
                      transition:
                        "background 0.25s ease, box-shadow 0.25s ease",
                      boxShadow: returnEligible
                        ? "0 2px 6px rgba(254, 225, 43, 0.4)"
                        : "inset 0 1px 2px rgba(0,0,0,0.08)",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "20px",
                        height: "20px",
                        borderRadius: "50%",
                        background: returnEligible ? "#111111" : "#FFFFFF",
                        position: "absolute",
                        top: "3px",
                        left: returnEligible ? "25px" : "3px",
                        transition:
                          "left 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s ease",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                      }}
                    />
                  </div>
                </div>

                {/* Return window (shown only when returns enabled) */}
                {returnEligible && (
                  <div
                    style={{
                      marginBottom: "12px",
                      paddingTop: "10px",
                      borderTop: "1px solid #ebebea",
                    }}
                  >
                    <label style={lbl}>RETURN WINDOW (DAYS)</label>
                    <input
                      style={inp}
                      placeholder="e.g. 7"
                      type="number"
                      min="1"
                      max="365"
                      value={returnWindowDays}
                      onChange={(e) => setReturnWindowDays(e.target.value)}
                      onFocus={fo}
                      onBlur={bl}
                    />
                  </div>
                )}

                {/* Replacement toggle */}
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: "12px",
                    paddingTop: "10px",
                    borderTop: "1px solid #ebebea",
                    marginBottom: "12px",
                  }}
                >
                  <div>
                    <p
                      style={{
                        fontSize: "13px",
                        fontWeight: "700",
                        color: "#333",
                        margin: "0 0 2px",
                      }}
                    >
                      Replacement Eligible
                    </p>
                    <p
                      style={{
                        fontSize: "12px",
                        color: "#777",
                        margin: 0,
                        lineHeight: 1.4,
                      }}
                    >
                      Allow customers to request a replacement for this product
                    </p>
                  </div>
                  <div
                    onClick={() =>
                      setReplacementEligible((prev) => !prev)
                    }
                    role="switch"
                    aria-checked={replacementEligible}
                    style={{
                      width: "48px",
                      height: "26px",
                      borderRadius: "13px",
                      background: replacementEligible
                        ? "#FEE12B"
                        : "#E5E7EB",
                      cursor: "pointer",
                      position: "relative",
                      transition:
                        "background 0.25s ease, box-shadow 0.25s ease",
                      boxShadow: replacementEligible
                        ? "0 2px 6px rgba(254, 225, 43, 0.4)"
                        : "inset 0 1px 2px rgba(0,0,0,0.08)",
                      flexShrink: 0,
                    }}
                  >
                    <div
                      style={{
                        width: "20px",
                        height: "20px",
                        borderRadius: "50%",
                        background: replacementEligible
                          ? "#111111"
                          : "#FFFFFF",
                        position: "absolute",
                        top: "3px",
                        left: replacementEligible ? "25px" : "3px",
                        transition:
                          "left 0.25s cubic-bezier(0.4, 0, 0.2, 1), background 0.25s ease",
                        boxShadow: "0 1px 3px rgba(0,0,0,0.25)",
                      }}
                    />
                  </div>
                </div>

                {/* Policy Notes */}
                <div
                  style={{
                    paddingTop: "10px",
                    borderTop: "1px solid #ebebea",
                  }}
                >
                  <label style={lbl}>POLICY NOTES (OPTIONAL)</label>
                  <textarea
                    style={{
                      ...inp,
                      height: "60px",
                      resize: "vertical",
                    }}
                    placeholder="e.g. Return only if sealed packaging is intact"
                    value={policyNotes}
                    onChange={(e) => setPolicyNotes(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                </div>

                {/* Summary */}
                <div
                  style={{
                    marginTop: "10px",
                    fontSize: "11px",
                    color: "#16a34a",
                    fontWeight: "700",
                  }}
                >
                  {returnEligible && replacementEligible
                    ? `${returnWindowDays || 7}-day returns & replacements`
                    : returnEligible
                    ? `${returnWindowDays || 7}-day returns only`
                    : replacementEligible
                    ? "Replacements only (no ordinary returns)"
                    : "No ordinary returns or replacements"}
                </div>
              </div>

              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
                  gap: "14px",
                  marginBottom: "14px",
                }}
              >
                <div>
                  <label style={lbl}>Brand</label>
                  <input
                    style={inp}
                    placeholder="e.g. TP-Link"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                </div>
                <div>
                  <label style={lbl}>SKU</label>
                  <input
                    style={inp}
                    placeholder="e.g. FKC-AC1200-IN"
                    value={sku}
                    onChange={(e) => setSku(e.target.value)}
                    onFocus={fo}
                    onBlur={bl}
                  />
                </div>
              </div>

              <div>
                <label style={lbl}>Description</label>
                <textarea
                  style={{ ...inp, height: "90px", resize: "vertical" }}
                  placeholder="Product description..."
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  onFocus={fo}
                  onBlur={bl}
                />
              </div>
            </div>

            {/* IMAGE UPLOAD */}
            <div
              style={{
                width: isMobile ? "100%" : "280px",
                flexShrink: 0,
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "baseline",
                  marginBottom: "8px",
                }}
              >
                <label style={lbl}>Product Photos</label>
                <span
                  style={{
                    fontSize: "11px",
                    color:
                      imageSlots.length >= MAX_IMAGES
                        ? "#e53e3e"
                        : "#aaa",
                    fontWeight: "600",
                  }}
                >
                  {imageSlots.length}/{MAX_IMAGES}
                </span>
              </div>
              <div
                style={{
                  background: "#F0FDF4",
                  border: "1px solid #bbf7d0",
                  borderRadius: "8px",
                  padding: "8px 12px",
                  marginBottom: "10px",
                  fontSize: "11px",
                  color: "#16a34a",
                  fontWeight: "600",
                }}
              >
                Images upload to Cloudinary automatically
              </div>
              {imageSlots.length < MAX_IMAGES && (
                <label
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    border: "2px dashed #FEE12B",
                    borderRadius: "10px",
                    padding: "18px 12px",
                    cursor: "pointer",
                    background: "#FFFDF0",
                    marginBottom: "12px",
                    transition: "background 0.15s",
                  }}
                  onMouseEnter={(e) =>
                    (e.currentTarget.style.background = "#FFF8D0")
                  }
                  onMouseLeave={(e) =>
                    (e.currentTarget.style.background = "#FFFDF0")
                  }
                >
                  <span style={{ fontSize: "28px", marginBottom: "6px" }}>
                    <Camera size={28} aria-hidden="true" />
                  </span>
                  <p
                    style={{
                      fontSize: "12px",
                      fontWeight: "700",
                      color: "#888",
                      margin: 0,
                    }}
                  >
                    Click to add photos
                  </p>
                  <p
                    style={{
                      fontSize: "10px",
                      color: "#ccc",
                      margin: "4px 0 0",
                    }}
                  >
                    Up to {MAX_IMAGES - imageSlots.length} more · JPG, PNG,
                    WEBP
                  </p>
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/*"
                    multiple
                    style={{ display: "none" }}
                    onChange={(e) => {
                      handleAddImages(e.target.files);
                      e.target.value = "";
                    }}
                  />
                </label>
              )}
              {imageSlots.length > 0 && (
                <div
                  style={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: "8px",
                  }}
                >
                  {imageSlots.map((slot, idx) => (
                    <div
                      key={idx}
                      style={{
                        position: "relative",
                        borderRadius: "8px",
                        overflow: "hidden",
                        border:
                          idx === 0
                            ? "3px solid #FEE12B"
                            : "2px solid #eee",
                        aspectRatio: "1",
                        background: "#f5f5f0",
                      }}
                    >
                      <img
                        src={slot.preview}
                        alt="product"
                        style={{
                          width: "100%",
                          height: "100%",
                          objectFit: "cover",
                          display: "block",
                        }}
                      />
                      {idx === 0 && (
                        <div
                          style={{
                            position: "absolute",
                            top: "5px",
                            left: "5px",
                            background: "#FEE12B",
                            color: "#111",
                            fontSize: "9px",
                            fontWeight: "900",
                            padding: "2px 6px",
                            borderRadius: "4px",
                          }}
                        >
                          COVER
                        </div>
                      )}
                      {slot.existing && (
                        <div
                          style={{
                            position: "absolute",
                            top: "5px",
                            right: "5px",
                            background: "#22c55e",
                            color: "white",
                            fontSize: "8px",
                            fontWeight: "900",
                            padding: "2px 5px",
                            borderRadius: "4px",
                          }}
                        >
                          <Cloud size={10} aria-hidden="true" />
                        </div>
                      )}
                      <div
                        style={{
                          position: "absolute",
                          bottom: 0,
                          left: 0,
                          right: 0,
                          background: "rgba(0,0,0,0.6)",
                          display: "flex",
                          justifyContent: "space-between",
                          alignItems: "center",
                          padding: "4px 6px",
                        }}
                      >
                        <div style={{ display: "flex", gap: "2px" }}>
                          <button
                            onClick={() => moveImage(idx, idx - 1)}
                            disabled={idx === 0}
                            style={{
                              background: "none",
                              border: "none",
                              color: idx === 0 ? "#666" : "white",
                              fontSize: "14px",
                              cursor: idx === 0 ? "default" : "pointer",
                              padding: "2px 4px",
                            }}
                          >
                            ←
                          </button>
                          <button
                            onClick={() => moveImage(idx, idx + 1)}
                            disabled={idx === imageSlots.length - 1}
                            style={{
                              background: "none",
                              border: "none",
                              color:
                                idx === imageSlots.length - 1
                                  ? "#666"
                                  : "white",
                              fontSize: "14px",
                              cursor:
                                idx === imageSlots.length - 1
                                  ? "default"
                                  : "pointer",
                              padding: "2px 4px",
                            }}
                          >
                            →
                          </button>
                        </div>
                        <button
                          onClick={() => removeImage(idx)}
                          style={{
                            background: "#e53e3e",
                            border: "none",
                            color: "white",
                            fontSize: "11px",
                            fontWeight: "900",
                            padding: "2px 7px",
                            borderRadius: "4px",
                            cursor: "pointer",
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {imageSlots.length > 0 && (
                <p
                  style={{
                    fontSize: "11px",
                    color: "#aaa",
                    margin: "10px 0 0",
                    lineHeight: 1.5,
                  }}
                >
                  First photo is the cover. The cloud badge means it is already on Cloudinary. Use ← →
                  to reorder.
                </p>
              )}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              gap: "12px",
              marginTop: "20px",
              paddingTop: "16px",
              borderTop: "1px solid #f0f0f0",
            }}
          >
            <button
              onClick={() =>
                editingId ? updateProduct(editingId) : addProduct()
              }
              disabled={formLoading}
              style={{
                padding: "13px 28px",
                background: "#FEE12B",
                color: "#111",
                border: "none",
                borderRadius: "8px",
                fontWeight: "900",
                fontSize: "14px",
                cursor: formLoading ? "not-allowed" : "pointer",
                opacity: formLoading ? 0.7 : 1,
                fontFamily: "'DM Sans', sans-serif",
              }}
              onMouseEnter={(e) => {
                if (!formLoading)
                  e.currentTarget.style.background = "#f5d400";
              }}
              onMouseLeave={(e) =>
                (e.currentTarget.style.background = "#FEE12B")
              }
            >
              {formLoading
                ? "Uploading & Saving..."
                : editingId
                ? "Update Product"
                : "Add Product"}
            </button>
            {editingId && (
              <button
                onClick={resetForm}
                style={{
                  padding: "11px 20px",
                  background: "transparent",
                  border: "2px solid #eee",
                  borderRadius: "8px",
                  fontWeight: "700",
                  fontSize: "13px",
                  cursor: "pointer",
                  color: "#666",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Cancel
              </button>
            )}
          </div>
        </div>
      </div>

      {/* DELETE PRODUCT MODAL */}
      {deleteId && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: "32px",
              width: "100%",
              maxWidth: "340px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "40px", marginBottom: "14px" }}>
              <Trash2 size={40} aria-hidden="true" color="#dc2626" />
            </div>
            <h3
              style={{
                fontWeight: "900",
                color: "#111",
                margin: "0 0 6px",
              }}
            >
              Delete Product?
            </h3>
            <p
              style={{
                color: "#aaa",
                fontSize: "14px",
                margin: "0 0 22px",
              }}
            >
              This cannot be undone.
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={() => setDeleteId(null)}
                style={{
                  flex: 1,
                  padding: "12px",
                  border: "2px solid #eee",
                  background: "white",
                  borderRadius: "8px",
                  fontWeight: "700",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => deleteProduct(deleteId)}
                style={{
                  flex: 1,
                  padding: "12px",
                  background: "#dc2626",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "800",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DELETE CATEGORY MODAL */}
      {deleteCatIdx !== null && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            background: "rgba(0,0,0,0.5)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            zIndex: 9999,
            padding: "20px",
          }}
        >
          <div
            style={{
              background: "white",
              borderRadius: "16px",
              padding: "28px",
              width: "100%",
              maxWidth: "340px",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "36px", marginBottom: "12px" }}>
              <Layers size={36} aria-hidden="true" />
            </div>
            <h3
              style={{
                fontWeight: "900",
                color: "#111",
                margin: "0 0 6px",
              }}
            >
              Delete Category?
            </h3>
            <p
              style={{
                color: "#555",
                fontSize: "14px",
                margin: "0 0 6px",
              }}
            >
              &quot;<strong>{categories[deleteCatIdx]}</strong>&quot;
            </p>
            <p
              style={{
                color: "#aaa",
                fontSize: "13px",
                margin: "0 0 22px",
              }}
            >
              Existing products are unaffected.
            </p>
            <div style={{ display: "flex", gap: "10px" }}>
              <button
                onClick={() => setDeleteCatIdx(null)}
                style={{
                  flex: 1,
                  padding: "11px",
                  border: "2px solid #eee",
                  background: "white",
                  borderRadius: "8px",
                  fontWeight: "700",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Cancel
              </button>
              <button
                onClick={() => handleDeleteCat(deleteCatIdx)}
                style={{
                  flex: 1,
                  padding: "11px",
                  background: "#dc2626",
                  color: "white",
                  border: "none",
                  borderRadius: "8px",
                  fontWeight: "800",
                  cursor: "pointer",
                  fontFamily: "'DM Sans', sans-serif",
                }}
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
