import React, { useState } from "react";
import { FileText, Image as ImageIcon, Upload } from "lucide-react";
import { supabase } from "./supabaseClient";
import { t } from "./translations";

const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  bad: "#E36658",
};

function fileToBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result.split(",")[1]);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function DocumentUpload({ profileId, language = "en", onRecordsAdded }) {
  const [mode, setMode] = useState("text"); // "text" | "photo"
  const [text, setText] = useState("");
  const [imageFile, setImageFile] = useState(null);
  const [imagePreview, setImagePreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [review, setReview] = useState(null); // { rows: [...], narrative }
  const [saving, setSaving] = useState(false);

  function updateRow(i, patch) {
    setReview(rv => ({ ...rv, rows: rv.rows.map((r, idx) => (idx === i ? { ...r, ...patch } : r)) }));
  }
  function removeRow(i) {
    setReview(rv => ({ ...rv, rows: rv.rows.filter((_, idx) => idx !== i) }));
  }

  async function saveReviewed() {
    setError(null);
    const rows = review.rows;
    for (const r of rows) {
      if (!String(r.label || "").trim() || !(parseFloat(r.amount) > 0)) {
        setError("Each record needs a description and an amount above zero. Fix it or remove the record.");
        return;
      }
    }
    setSaving(true);
    let created = 0;
    for (const r of rows) {
      const qty = parseFloat(r.quantity) > 0 ? parseFloat(r.quantity) : null;
      const { error: insErr } = await supabase.from("records").insert({
        profile_id: profileId,
        vertical: r.vertical,
        direction: r.record_type === "input_purchase" ? "out" : "in",
        record_type: r.record_type,
        input_category: r.record_type === "input_purchase" ? (r.input_category || "other") : null,
        label: String(r.label).trim(),
        amount: parseFloat(r.amount),
        record_date: r.record_date,
        counterparty_name: (r.counterparty || "").trim() || null,
        counterparty_phone: (r.counterparty_phone || "").trim() || null,
        quantity: qty,
        unit: qty ? (r.unit || "other") : null,
        unit_price: parseFloat(r.unit_price) > 0 ? parseFloat(r.unit_price) : null,
        payment_method: r.payment_method || null,
        trusted: false,
      });
      if (!insErr) created += 1;
    }
    setSaving(false);
    if (created === 0) {
      setError("Could not save these records. Please try again.");
      return;
    }
    setResult({ records_created: created, duplicates_skipped: 0, narrative: review.narrative });
    setReview(null);
    if (onRecordsAdded) onRecordsAdded(created);
  }

  function handleFileSelect(e) {
    const file = e.target.files[0];
    if (!file) return;
    setImageFile(file);
    setImagePreview(URL.createObjectURL(file));
  }

  async function handleSubmit() {
    setError(null);
    setResult(null);
    setReview(null);

    if (mode === "text" && !text.trim()) {
      setError("Paste some text from a receipt, invoice, or bank statement first.");
      return;
    }
    if (mode === "photo" && !imageFile) {
      setError("Choose a photo first.");
      return;
    }

    setBusy(true);
    try {
      const body = { profile_id: profileId, preview: true };
      if (mode === "text") {
        body.text = text;
      } else {
        body.image_base64 = await fileToBase64(imageFile);
        body.image_media_type = imageFile.type || "image/jpeg";
      }

      const res = await fetch("/.netlify/functions/parse-trade-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data = await res.json();

      if (data.error) {
        setError(data.error);
      } else if (data.preview) {
        setReview({
          narrative: data.narrative || "",
          rows: (data.proposed || []).map(p => ({ ...p, counterparty_phone: "" })),
        });
        setText("");
        setImageFile(null);
        setImagePreview(null);
      } else {
        setResult(data);
        setText("");
        setImageFile(null);
        setImagePreview(null);
        if (onRecordsAdded) onRecordsAdded(data.records_created);
      }
    } catch (e) {
      setError("Could not reach the server. Please try again.");
    }
    setBusy(false);
  }

  return (
    <div>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>
        {t("add_a_document", language)}
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 16 }}>
        {t("add_a_document_sub", language)}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 16 }}>
        <button onClick={() => setMode("text")} style={{
          flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          padding: "10px 0", borderRadius: 10, border: `1px solid ${mode === "text" ? C.good : C.border}`,
          background: mode === "text" ? C.good : "transparent", color: mode === "text" ? "#0e271f" : C.muted,
          fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 13, cursor: "pointer"
        }}>
          <FileText size={16} /> Paste text
        </button>
        <button onClick={() => setMode("photo")} style={{
          flex: 1, display: "flex", alignItems: "center", justifyContent: "center", gap: 6,
          padding: "10px 0", borderRadius: 10, border: `1px solid ${mode === "photo" ? C.good : C.border}`,
          background: mode === "photo" ? C.good : "transparent", color: mode === "photo" ? "#0e271f" : C.muted,
          fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 13, cursor: "pointer"
        }}>
          <ImageIcon size={16} /> Take a photo
        </button>
      </div>

      {mode === "text" ? (
        <textarea
          value={text}
          onChange={e => setText(e.target.value)}
          placeholder="Paste receipt, invoice, or bank statement text here..."
          rows={6}
          style={{
            width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
            background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14,
            resize: "vertical", marginBottom: 14
          }}
        />
      ) : (
        <div style={{ marginBottom: 14 }}>
          <label style={{
            display: "flex", flexDirection: "column", alignItems: "center", gap: 8,
            padding: "24px 12px", borderRadius: 10, border: `1px dashed ${C.border}`,
            background: C.panel, cursor: "pointer"
          }}>
            <Upload size={22} color={C.muted} />
            <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted }}>
              {imageFile ? imageFile.name : "Tap to choose or take a photo"}
            </span>
            <input type="file" accept="image/*" capture="environment" onChange={handleFileSelect} style={{ display: "none" }} />
          </label>
          {imagePreview && (
            <img src={imagePreview} alt="Preview" style={{ width: "100%", borderRadius: 10, marginTop: 10, maxHeight: 200, objectFit: "contain" }} />
          )}
        </div>
      )}

      {error && <div style={{ color: C.bad, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 10 }}>{error}</div>}

      <button onClick={handleSubmit} disabled={busy} style={{
        width: "100%", padding: "14px", borderRadius: 12, border: "none",
        background: busy ? C.border : C.good, color: busy ? C.muted : "#0e271f",
        fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700,
        cursor: busy ? "not-allowed" : "pointer"
      }}>
        {busy ? "Reading document..." : "Read this document"}
      </button>

      {review && (
        <div style={{ marginTop: 18 }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>
            Check what we read
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 12 }}>
            Fix anything that is wrong, then save. Nothing is saved until you tap Save.
          </div>
          {review.rows.length === 0 && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginBottom: 12 }}>
              {review.narrative || "No trade activity could be identified in this document."}
            </div>
          )}
          {review.rows.map((r, i) => {
            const inp = {
              width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`,
              background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, marginBottom: 8
            };
            return (
              <div key={i} style={{ padding: "12px 14px", borderRadius: 12, border: `1px solid ${r.duplicate ? "#E3B341" : C.border}`, background: C.panel, marginBottom: 10 }}>
                {r.duplicate && (
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: "#E3B341", marginBottom: 8 }}>
                    You already have a record with the same type, amount and date. Remove this one if it is the same trade.
                  </div>
                )}
                <div style={{ display: "flex", gap: 6, marginBottom: 8 }}>
                  {[["sale", "Sale"], ["input_purchase", "Purchase"]].map(([k, lab]) => (
                    <button key={k} onClick={() => updateRow(i, { record_type: k })} style={{
                      flex: 1, padding: "7px 6px", borderRadius: 8, fontSize: 12.5,
                      border: `1px solid ${r.record_type === k ? C.good : C.border}`,
                      background: r.record_type === k ? C.good : "transparent",
                      color: r.record_type === k ? "#0e271f" : C.muted,
                      fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
                    }}>{lab}</button>
                  ))}
                </div>
                <input style={inp} value={r.label} onChange={e => updateRow(i, { label: e.target.value })} placeholder="What was traded" />
                <div style={{ display: "flex", gap: 8 }}>
                  <input style={{ ...inp, flex: 1 }} type="number" value={r.amount} onChange={e => updateRow(i, { amount: e.target.value })} placeholder="Amount (₦)" />
                  <input style={{ ...inp, flex: 1 }} type="date" value={r.record_date} onChange={e => updateRow(i, { record_date: e.target.value })} />
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                  <input style={{ ...inp, flex: 1 }} value={r.counterparty || ""} onChange={e => updateRow(i, { counterparty: e.target.value })} placeholder="Other person's name" />
                  <input style={{ ...inp, flex: 1 }} type="tel" value={r.counterparty_phone || ""} onChange={e => updateRow(i, { counterparty_phone: e.target.value })} placeholder="Their phone (optional)" />
                </div>
                <button onClick={() => removeRow(i)} style={{
                  padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.bad,
                  fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, fontWeight: 600, cursor: "pointer"
                }}>Remove this record</button>
              </div>
            );
          })}
          <div style={{ display: "flex", gap: 8 }}>
            {review.rows.length > 0 && (
              <button onClick={saveReviewed} disabled={saving} style={{
                flex: 2, padding: "13px", borderRadius: 12, border: "none",
                background: saving ? C.border : C.good, color: saving ? C.muted : "#0e271f",
                fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, cursor: saving ? "not-allowed" : "pointer"
              }}>
                {saving ? "Saving..." : `Save ${review.rows.length} record${review.rows.length !== 1 ? "s" : ""}`}
              </button>
            )}
            <button onClick={() => { setReview(null); setError(null); }} style={{
              flex: 1, padding: "13px", borderRadius: 12, border: `1px solid ${C.border}`, background: "transparent", color: C.muted,
              fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 600, cursor: "pointer"
            }}>Cancel</button>
          </div>
        </div>
      )}

      {result && (
        <div style={{ marginTop: 18, padding: "14px 16px", borderRadius: 12, border: `1px solid ${C.border}`, background: C.panel }}>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 600, color: C.good, marginBottom: 6 }}>
            {result.records_created} record{result.records_created !== 1 ? "s" : ""} added
          </div>
          {result.duplicates_skipped > 0 && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: "#E3B341", marginBottom: 6 }}>
              {result.duplicates_skipped} duplicate{result.duplicates_skipped !== 1 ? "s" : ""} skipped. You already have {result.duplicates_skipped !== 1 ? "records" : "a record"} with the same type, amount and date.
            </div>
          )}
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.text, lineHeight: 1.5 }}>
            {result.narrative}
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: C.muted, marginTop: 8 }}>
            New records are unverified until confirmed, they'll count toward your score once reviewed.
          </div>
        </div>
      )}
    </div>
  );
}
