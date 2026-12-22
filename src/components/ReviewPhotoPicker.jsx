"use client";

// Optional photos for a review: up to 3, shown as thumbnails that can be removed before posting.
import { useRef, useState } from "react";
import { Camera, X } from "lucide-react";
import toast from "react-hot-toast";
import { MAX_PHOTO_BYTES, MAX_REVIEW_PHOTOS, photoProblem, shrinkPhoto } from "../utils/reviewPhotos";

export default function ReviewPhotoPicker({ photos, onChange, disabled }) {
  const input = useRef(null);
  const [busy, setBusy] = useState(false);
  const room = MAX_REVIEW_PHOTOS - photos.length;

  const add = async (files) => {
    const chosen = [...files].slice(0, room);
    if (files.length > room) toast.error(`You can add up to ${MAX_REVIEW_PHOTOS} photos.`);
    setBusy(true);
    const added = [];
    for (const file of chosen) {
      const problem = photoProblem(file);
      if (problem) {
        toast.error(problem);
        continue;
      }
      const small = await shrinkPhoto(file);
      if (small.size > MAX_PHOTO_BYTES) {
        toast.error("That photo is too large. Please choose a smaller one.");
        continue;
      }
      added.push({ file: small, url: URL.createObjectURL(small) });
    }
    setBusy(false);
    if (added.length) onChange([...photos, ...added]);
  };

  const remove = (i) => {
    URL.revokeObjectURL(photos[i].url);
    onChange(photos.filter((_, j) => j !== i));
  };

  return (
    <div style={{ marginBottom: "14px" }}>
      <p style={{ fontSize: "11px", fontWeight: 800, color: "#555", letterSpacing: "0.5px", textTransform: "uppercase", margin: "0 0 7px" }}>
        Photos <span style={{ fontWeight: 600, textTransform: "none", color: "#888" }}>(optional, up to {MAX_REVIEW_PHOTOS})</span>
      </p>
      <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
        {photos.map((p, i) => (
          <div key={p.url} style={{ position: "relative", width: "76px", height: "76px" }}>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview, not a page image */}
            <img src={p.url} alt={`Photo ${i + 1}`} style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "8px", border: "1px solid #e5e5e5" }} />
            <button
              type="button"
              onClick={() => remove(i)}
              disabled={disabled}
              aria-label={`Remove photo ${i + 1}`}
              style={{ position: "absolute", top: "-8px", right: "-8px", width: "26px", height: "26px", borderRadius: "50%", border: "2px solid white", background: "#111", color: "white", display: "flex", alignItems: "center", justifyContent: "center", cursor: "pointer", padding: 0 }}
            >
              <X size={14} aria-hidden="true" />
            </button>
          </div>
        ))}
        {room > 0 && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={disabled || busy}
            style={{ width: "76px", height: "76px", borderRadius: "8px", border: "2px dashed #d4d4d4", background: "#fafafa", color: "#555", display: "grid", placeItems: "center", alignContent: "center", gap: "2px", fontSize: "11px", fontWeight: 700, cursor: "pointer", fontFamily: "inherit" }}
          >
            <Camera size={20} aria-hidden="true" />
            {busy ? "Adding…" : "Add photo"}
          </button>
        )}
      </div>
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        multiple
        hidden
        onChange={(e) => {
          add(e.target.files || []);
          e.target.value = "";
        }}
      />
    </div>
  );
}
