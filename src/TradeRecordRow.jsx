import React, { useState } from "react";
import { ArrowUpCircle, ArrowDownCircle, Calendar, BadgeCheck, Send, Copy, UserPlus } from "lucide-react";
import { supabase } from "./supabaseClient";
import { t } from "./translations";

const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
  bad: "#E36658",
};

const STATUS_COLOR = {
  pending: C.warn,
  confirmed: C.good,
  verified: C.good,
  disputed: C.bad,
};

const METHOD_LABEL = { cash: "Cash", transfer: "Bank transfer", pos: "POS", mobile_money: "Mobile money", credit: "On credit", other: "Other" };

function confirmUrl(token) {
  return `${window.location.origin}/confirm/${token}`;
}

// Nigerian numbers: 0803... becomes 234803... for WhatsApp links.
function toWhatsAppNumber(phone) {
  const digits = (phone || "").replace(/\D/g, "");
  if (digits.startsWith("234")) return digits;
  if (digits.startsWith("0")) return "234" + digits.slice(1);
  return digits;
}

const last10 = (p) => String(p || "").replace(/\D/g, "").slice(-10);

export default function TradeRecordRow({ r, ownPhone, language = "en", onChanged }) {
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState(r.counterparty_name || "");
  const [phone, setPhone] = useState(r.counterparty_phone || "");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [qrSrc, setQrSrc] = useState(null);

  const isIn = r.direction === "in";
  const status = r.verification_status || "pending";
  const hasPhone = !!r.counterparty_phone;

  async function saveBuyer() {
    if (!phone.trim()) { setNote("Enter their phone number."); return; }
    if (ownPhone && last10(phone) === last10(ownPhone)) { setNote("You cannot use your own phone number as the buyer."); return; }
    setBusy(true);
    const { error } = await supabase
      .from("records")
      .update({ counterparty_name: name.trim() || null, counterparty_phone: phone.trim() })
      .eq("id", r.id);
    setBusy(false);
    if (error) { setNote("Could not save. Try again."); return; }
    setShowForm(false);
    setNote("");
    if (onChanged) onChanged();
  }

  function shareMessage() {
    const who = r.counterparty_name ? `Hello ${r.counterparty_name}, ` : "Hello, ";
    return `${who}please confirm this trade on Yieldline: ${r.label}, ₦${Number(r.amount).toLocaleString()} on ${r.record_date}. Open this link and enter your phone number: ${confirmUrl(r.confirm_token)}`;
  }

  function sendWhatsApp() {
    const num = toWhatsAppNumber(r.counterparty_phone);
    window.open(`https://wa.me/${num}?text=${encodeURIComponent(shareMessage())}`, "_blank");
  }

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareMessage());
      setNote(t("link_copied", language));
      setTimeout(() => setNote(""), 2000);
    } catch (e) {
      setNote(confirmUrl(r.confirm_token));
    }
  }

  // QR code of the confirm link, so a buyer standing next to the trader can
  // scan it with their phone camera. The buyer still has to type the phone
  // number the trader recorded, so scanning alone cannot confirm a trade.
  async function toggleQr() {
    if (qrSrc) { setQrSrc(null); return; }
    try {
      const mod = await import("qrcode");
      const QR = mod.default || mod;
      const url = await QR.toDataURL(confirmUrl(r.confirm_token), { width: 260, margin: 2 });
      setQrSrc(url);
    } catch (e) {
      setNote("Could not make the QR code. Use the link instead.");
    }
  }

  const smallBtn = {
    display: "inline-flex", alignItems: "center", gap: 5, padding: "6px 11px", borderRadius: 8,
    border: `1px solid ${C.border}`, background: "transparent", color: C.text,
    fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, fontWeight: 600, cursor: "pointer",
  };

  return (
    <div style={{ padding: "12px 0", borderBottom: `1px solid ${C.border}` }}>
      <div style={{ display: "flex", alignItems: "center", gap: 12 }}>
        {isIn ? <ArrowUpCircle size={26} color={C.good} /> : <ArrowDownCircle size={26} color={C.warn} />}
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, fontWeight: 600, color: C.text, overflow: "hidden", textOverflow: "ellipsis" }}>
              {r.label}
            </span>
            {status === "verified" && <BadgeCheck size={15} color={C.good} />}
          </div>
          <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 3, flexWrap: "wrap" }}>
            <Calendar size={13} color={C.muted} />
            <span style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted }}>{r.record_date}</span>
            <span style={{
              fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, fontWeight: 700,
              color: STATUS_COLOR[status], border: `1px solid ${STATUS_COLOR[status]}`, borderRadius: 10, padding: "1px 8px",
            }}>
              {t(`status_${status}`, language)}
            </span>
          </div>
        </div>
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 16, fontWeight: 700, color: isIn ? C.good : C.warn }}>
          ₦{Number(r.amount).toLocaleString()}
        </div>
      </div>

      {(r.quantity || r.unit_price || r.payment_method || r.counterparty_name) && (
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: 6, marginLeft: 38 }}>
          {[
            r.quantity ? `${Number(r.quantity).toLocaleString()} ${r.unit || ""}`.trim() : null,
            r.unit_price ? `₦${Number(r.unit_price).toLocaleString()} each` : null,
            r.payment_method ? METHOD_LABEL[r.payment_method] : null,
            r.counterparty_name ? `${isIn ? "Buyer" : "Seller"}: ${r.counterparty_name}` : null,
          ].filter(Boolean).join(" | ")}
        </div>
      )}

      {status === "disputed" && (
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.bad, marginTop: 8 }}>
          The other person said this trade is not correct.{r.disputed_reason ? ` They wrote: "${r.disputed_reason}"` : ""}
        </div>
      )}

      {status === "pending" && (
        <div style={{ marginTop: 10 }}>
          {hasPhone && !showForm ? (
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <button onClick={sendWhatsApp} style={{ ...smallBtn, borderColor: C.good, color: C.good }}>
                <Send size={13} /> {t("send_confirm_link", language)}
              </button>
              <button onClick={copyLink} style={smallBtn}>
                <Copy size={13} /> {t("copy_link", language)}
              </button>
              <button onClick={toggleQr} style={smallBtn}>
                {qrSrc ? "Hide QR" : "Show QR"}
              </button>
            </div>
          ) : !showForm ? (
            <button onClick={() => setShowForm(true)} style={{ ...smallBtn, borderColor: C.warn, color: C.warn }}>
              <UserPlus size={13} /> {t("add_buyer_details", language)}
            </button>
          ) : null}

          {showForm && (
            <div>
              <input value={name} onChange={e => setName(e.target.value)} placeholder={t("buyer_name", language)} style={{
                width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`,
                background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, marginBottom: 8,
              }} />
              <input value={phone} onChange={e => setPhone(e.target.value)} type="tel" placeholder={t("buyer_phone", language)} style={{
                width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`,
                background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, marginBottom: 8,
              }} />
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={saveBuyer} disabled={busy} style={{ ...smallBtn, background: C.good, color: "#0e271f", borderColor: C.good }}>
                  {busy ? "..." : t("save_record", language)}
                </button>
                <button onClick={() => setShowForm(false)} style={smallBtn}>Cancel</button>
              </div>
            </div>
          )}
          {qrSrc && (
            <div style={{ marginTop: 10, textAlign: "center" }}>
              <img src={qrSrc} alt="Scan to confirm this trade" style={{ width: 200, height: 200, background: "#fff", borderRadius: 8 }} />
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: 6 }}>
                Ask the buyer to scan this with their phone camera, then enter their phone number.
              </div>
            </div>
          )}
          {note && (
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: 6, wordBreak: "break-all" }}>{note}</div>
          )}
        </div>
      )}
    </div>
  );
}
