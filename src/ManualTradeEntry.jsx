import React, { useState } from "react";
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

function Field({ label, ...props }) {
  return (
    <div style={{ marginBottom: 14 }}>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>{label}</div>
      <input {...props} style={{
        width: "100%", padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
        background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15
      }} />
    </div>
  );
}

const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

export default function ManualTradeEntry({ profileId, ownPhone, language = "en", onSaved }) {
  const [recordType, setRecordType] = useState("sale"); // "sale" | "input_purchase"
  const [vertical, setVertical] = useState("grain");
  const [inputCategory, setInputCategory] = useState("seed");
  const [label, setLabel] = useState("");
  const [amount, setAmount] = useState("");
  const [date, setDate] = useState(new Date().toISOString().split("T")[0]);
  const [buyerName, setBuyerName] = useState("");
  const [buyerPhone, setBuyerPhone] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(false);
  const [duplicateWarning, setDuplicateWarning] = useState(false);
  const [quantity, setQuantity] = useState("");
  const [unit, setUnit] = useState("bags");
  const [unitPrice, setUnitPrice] = useState("");
  const [paymentMethod, setPaymentMethod] = useState(null);

  // If the trader gives a quantity and a price for each, work out the total.
  // They can still change the total by hand afterwards.
  function onQuantity(v) {
    setQuantity(v);
    const q = parseFloat(v), p = parseFloat(unitPrice);
    if (q > 0 && p > 0) setAmount(String(Math.round(q * p * 100) / 100));
  }
  function onUnitPrice(v) {
    setUnitPrice(v);
    const q = parseFloat(quantity), p = parseFloat(v);
    if (q > 0 && p > 0) setAmount(String(Math.round(q * p * 100) / 100));
  }

  async function handleSubmit(skipDuplicateCheck = false) {
    setError(null);
    if (!label.trim() || !amount || parseFloat(amount) <= 0) {
      setError("Enter a description and an amount.");
      return;
    }
    if (buyerPhone.trim() && ownPhone && last10(buyerPhone) === last10(ownPhone)) {
      setError("You cannot use your own phone number as the other person. Use the buyer's number.");
      return;
    }
    setBusy(true);

    // Duplicate check: same trader, type, amount and date already saved.
    // Warn once; the trader can still choose "Save anyway".
    if (skipDuplicateCheck !== true) {
      const { data: existing } = await supabase
        .from("records")
        .select("id")
        .eq("profile_id", profileId)
        .eq("record_type", recordType)
        .eq("amount", parseFloat(amount))
        .eq("record_date", date)
        .limit(1);
      if (existing && existing.length > 0) {
        setBusy(false);
        setDuplicateWarning(true);
        return;
      }
    }
    setDuplicateWarning(false);

    // Manually entered records start unverified, same treatment as
    // AI-extracted ones: a trader's own unconfirmed claim shouldn't
    // silently count toward their score until verified. See the
    // verification workflow note in the scoring model doc.
    const { error: insertError } = await supabase.from("records").insert({
      profile_id: profileId,
      vertical,
      direction: recordType === "input_purchase" ? "out" : "in",
      record_type: recordType,
      input_category: recordType === "input_purchase" ? inputCategory : null,
      label: label.trim(),
      amount: parseFloat(amount),
      record_date: date,
      counterparty_name: buyerName.trim() || null,
      counterparty_phone: buyerPhone.trim() || null,
      quantity: parseFloat(quantity) > 0 ? parseFloat(quantity) : null,
      unit: parseFloat(quantity) > 0 ? unit : null,
      unit_price: parseFloat(unitPrice) > 0 ? parseFloat(unitPrice) : null,
      payment_method: paymentMethod,
    });

    setBusy(false);
    if (insertError) {
      setError(/own phone/i.test(insertError.message || "") ? "You cannot use your own phone number as the other person. Use the buyer's number." : "Could not save this record. Please try again.");
      return;
    }

    setSuccess(true);
    setLabel("");
    setAmount("");
    setBuyerName("");
    setBuyerPhone("");
    setQuantity("");
    setUnitPrice("");
    setPaymentMethod(null);
    if (onSaved) onSaved();
    setTimeout(() => setSuccess(false), 2500);
  }

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text, marginBottom: 4 }}>
        {t("log_a_trade", language)}
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 16 }}>
        {t("log_a_trade_sub", language)}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {["sale", "input_purchase"].map(rt => (
          <button key={rt} onClick={() => setRecordType(rt)} style={{
            flex: 1, padding: "10px 6px", borderRadius: 10, fontSize: 13,
            border: `1px solid ${recordType === rt ? C.good : C.border}`,
            background: recordType === rt ? C.good : "transparent",
            color: recordType === rt ? "#0e271f" : C.muted,
            fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
          }}>
            {rt === "sale" ? t("i_sold_something", language) : t("i_bought_inputs", language)}
          </button>
        ))}
      </div>

      <div style={{ display: "flex", gap: 8, marginBottom: 14 }}>
        {["grain", "livestock", "services"].map(v => (
          <button key={v} onClick={() => { setVertical(v); setUnit(v === "services" ? "jobs" : v === "livestock" ? "birds" : "bags"); }} style={{
            flex: 1, padding: "8px 6px", borderRadius: 8, fontSize: 12.5,
            border: `1px solid ${vertical === v ? C.good : C.border}`,
            background: vertical === v ? C.good : "transparent",
            color: vertical === v ? "#0e271f" : C.muted,
            fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer",
            textTransform: "capitalize"
          }}>
            {v}
          </button>
        ))}
      </div>

      {recordType === "input_purchase" && (
        <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
          {["seed", "fertiliser", "feed", "other"].map(c => (
            <button key={c} onClick={() => setInputCategory(c)} style={{
              padding: "6px 12px", borderRadius: 8, fontSize: 12,
              border: `1px solid ${inputCategory === c ? C.good : C.border}`,
              background: inputCategory === c ? C.good : "transparent",
              color: inputCategory === c ? "#0e271f" : C.muted,
              fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer",
              textTransform: "capitalize"
            }}>
              {c}
            </button>
          ))}
        </div>
      )}

      <Field
        label={recordType === "sale" ? "What did you sell? (e.g. 2 bags of maize to Alhaji Musa)" : "What did you buy?"}
        value={label} onChange={e => setLabel(e.target.value)} placeholder="Describe it in your own words"
      />
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>
        How many? (optional)
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 8 }}>
        <input type="number" value={quantity} onChange={e => onQuantity(e.target.value)} placeholder="e.g. 20" style={{
          flex: 1, minWidth: 0, padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
          background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15
        }} />
        <input type="number" value={unitPrice} onChange={e => onUnitPrice(e.target.value)} placeholder="Price for each (₦)" style={{
          flex: 1.4, minWidth: 0, padding: "12px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
          background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15
        }} />
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {(vertical === "services" ? ["jobs", "orders", "hours", "plates", "sessions", "other"] : ["bags", "kg", "tonnes", "birds", "animals", "crates", "other"]).map(u => (
          <button key={u} onClick={() => setUnit(u)} style={{
            padding: "6px 11px", borderRadius: 8, fontSize: 12,
            border: `1px solid ${unit === u ? C.good : C.border}`,
            background: unit === u ? C.good : "transparent",
            color: unit === u ? "#0e271f" : C.muted,
            fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
          }}>{u}</button>
        ))}
      </div>
      <Field label="Amount (₦)" type="number" value={amount} onChange={e => setAmount(e.target.value)} placeholder="0.00" />
      <Field label="Date" type="date" value={date} onChange={e => setDate(e.target.value)} />
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>
        How was it paid? (optional)
      </div>
      <div style={{ display: "flex", gap: 6, marginBottom: 14, flexWrap: "wrap" }}>
        {[["cash", "Cash"], ["transfer", "Bank transfer"], ["pos", "POS"], ["mobile_money", "Mobile money"]].map(([k, lab]) => (
          <button key={k} onClick={() => setPaymentMethod(paymentMethod === k ? null : k)} style={{
            padding: "7px 12px", borderRadius: 8, fontSize: 12.5,
            border: `1px solid ${paymentMethod === k ? C.good : C.border}`,
            background: paymentMethod === k ? C.good : "transparent",
            color: paymentMethod === k ? "#0e271f" : C.muted,
            fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
          }}>{lab}</button>
        ))}
      </div>
      <Field label={t("buyer_name", language)} value={buyerName} onChange={e => setBuyerName(e.target.value)} placeholder={recordType === "sale" ? "e.g. Alhaji Musa" : "e.g. the seller"} />
      <Field label={t("buyer_phone", language)} type="tel" value={buyerPhone} onChange={e => setBuyerPhone(e.target.value)} placeholder="08012345678" />
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: -6, marginBottom: 14 }}>
        {t("buyer_phone_help", language)}
      </div>

      {error && <div style={{ color: C.bad, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 8 }}>{error}</div>}
      {success && <div style={{ color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 8 }}>{t("saved", language)}</div>}

      {duplicateWarning && (
        <div style={{ border: "1px solid #E3B341", borderRadius: 10, padding: "10px 12px", marginBottom: 10 }}>
          <div style={{ color: "#E3B341", fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 8 }}>
            You already saved a record with the same type, amount and date. Is this a different trade?
          </div>
          <div style={{ display: "flex", gap: 8 }}>
            <button onClick={() => handleSubmit(true)} style={{
              flex: 1, padding: "9px", borderRadius: 8, border: "none", background: "#E3B341", color: "#0e271f",
              fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 13, cursor: "pointer"
            }}>Save anyway</button>
            <button onClick={() => setDuplicateWarning(false)} style={{
              flex: 1, padding: "9px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent", color: C.muted,
              fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, fontSize: 13, cursor: "pointer"
            }}>Cancel</button>
          </div>
        </div>
      )}

      <button onClick={() => handleSubmit()} disabled={busy} style={{
        width: "100%", padding: "13px", borderRadius: 10, border: "none",
        background: busy ? C.border : C.good, color: busy ? C.muted : "#0e271f",
        fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700,
        cursor: busy ? "not-allowed" : "pointer"
      }}>
        {busy ? "..." : t("save_record", language)}
      </button>
    </div>
  );
}
