import React, { useEffect, useState } from "react";
import { CheckCircle2, XCircle, ShieldCheck } from "lucide-react";
import { supabase } from "./supabaseClient";

// Public page opened from the link a trader sends to a buyer or supplier.
// No login. The visitor proves they are the right person by typing the
// phone number the trader gave for them (5 wrong tries locks the link).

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

const TEXT = {
  en: {
    title: "Please confirm a trade",
    checking: "Checking the link...",
    notFound: "This link is not valid. Ask the trader to send a new one.",
    says: (n) => `${n} says this trade happened with you:`,
    refSays: (n) => `${n} listed you as someone they trade with.`,
    amount: "Amount",
    date: "Date",
    dueDate: "Payment due",
    creditNote: "This trade was made on credit. By confirming, you agree this amount is owed and will be paid by the due date.",
    paidSoFar: "Paid so far",
    yourPhone: "Your phone number",
    phoneHelp: "Enter the phone number the trader has for you.",
    confirm: "Yes, this happened",
    dispute: "No, this is not correct",
    reason: "What is wrong? (optional)",
    frequency: "About how many times a month do you trade with them?",
    thanksConfirm: "Thank you. The trade is confirmed.",
    thanksDispute: "Thank you. We have noted that this trade is not correct.",
    mismatch: "That phone number does not match the one we have. Check it and try again.",
    locked: "Too many wrong tries. Ask the trader to send a new link.",
    answered: "This was already answered.",
    error: "Something went wrong. Please try again.",
    footer: "Yieldline helps traders build a trusted record so they can access finance. We never ask for money or a PIN.",
  },
  pcm: {
    title: "Abeg confirm one trade",
    checking: "We dey check the link...",
    notFound: "This link no correct. Ask the trader make e send another one.",
    says: (n) => `${n} talk say this trade happen with you:`,
    refSays: (n) => `${n} talk say una dey do business together.`,
    amount: "Amount",
    date: "Date",
    dueDate: "Make you pay by",
    creditNote: "Una do this trade on credit. If you confirm, you dey agree say this money dey owed and you go pay am by the due date.",
    paidSoFar: "Wetin don pay",
    yourPhone: "Your phone number",
    phoneHelp: "Put the phone number wey the trader get for you.",
    confirm: "Yes, e happen",
    dispute: "No, e no correct",
    reason: "Wetin no correct? (you fit skip)",
    frequency: "How many times for one month una dey trade?",
    thanksConfirm: "Thank you. We don confirm the trade.",
    thanksDispute: "Thank you. We don note say the trade no correct.",
    mismatch: "The phone number no match wetin we get. Check am try again.",
    locked: "You don try wrong too many times. Ask the trader make e send new link.",
    answered: "Person don already answer this one.",
    error: "Something go wrong. Abeg try again.",
    footer: "Yieldline dey help traders build trusted record so dem fit get finance. We no dey ask for money or PIN.",
  },
};

export default function ConfirmTrade({ token }) {
  const [lang, setLang] = useState("en");
  const [info, setInfo] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [reason, setReason] = useState("");
  const [frequency, setFrequency] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [done, setDone] = useState(null); // "confirm" | "dispute"
  const s = TEXT[lang];

  useEffect(() => {
    async function load() {
      const { data } = await supabase.rpc("get_trade_for_confirmation", { p_token: token });
      setInfo(data);
      setLoading(false);
    }
    load();
  }, [token]);

  async function respond(action) {
    setError("");
    setBusy(true);
    const { data, error: rpcError } = await supabase.rpc("respond_to_trade", {
      p_token: token,
      p_phone: phone,
      p_action: action,
      p_reason: action === "dispute" ? reason : null,
      p_frequency: info?.kind === "reference" && frequency ? parseInt(frequency, 10) : null,
    });
    setBusy(false);
    if (rpcError || !data) { setError(s.error); return; }
    if (data.ok) { setDone(action); return; }
    if (data.error === "phone_mismatch") setError(s.mismatch);
    else if (data.error === "too_many_attempts") setError(s.locked);
    else if (data.error === "already_answered") setError(s.answered);
    else setError(s.error);
  }

  const box = {
    width: "100%", padding: "13px 14px", borderRadius: 10, border: `1px solid ${C.border}`,
    background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 16, marginBottom: 12,
  };

  return (
    <div style={{ background: C.bg, minHeight: "100vh", padding: 20 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
      `}</style>
      <div style={{ maxWidth: 440, margin: "0 auto" }}>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 18 }}>
          <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <ShieldCheck size={22} color={C.good} />
            <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.text }}>Yieldline</span>
          </div>
          <div>
            {["en", "pcm"].map(l => (
              <button key={l} onClick={() => setLang(l)} style={{
                padding: "4px 10px", fontSize: 11, borderRadius: 6, marginLeft: 6, cursor: "pointer",
                border: `1px solid ${lang === l ? C.good : C.border}`,
                background: lang === l ? C.good : "transparent", color: lang === l ? "#0e271f" : C.muted,
                fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600,
              }}>{l === "en" ? "English" : "Pidgin"}</button>
            ))}
          </div>
        </div>

        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20 }}>
          {loading ? (
            <div style={{ color: C.muted, fontFamily: "'IBM Plex Sans', sans-serif" }}>{s.checking}</div>
          ) : !info?.found ? (
            <div style={{ color: C.text, fontFamily: "'IBM Plex Sans', sans-serif" }}>{s.notFound}</div>
          ) : done ? (
            <div style={{ textAlign: "center", padding: "10px 0" }}>
              {done === "confirm" ? <CheckCircle2 size={52} color={C.good} /> : <XCircle size={52} color={C.warn} />}
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 18, fontWeight: 700, color: C.text, marginTop: 12 }}>
                {done === "confirm" ? s.thanksConfirm : s.thanksDispute}
              </div>
            </div>
          ) : (
            <>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 20, fontWeight: 700, color: C.text, marginBottom: 12 }}>
                {s.title}
              </div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted, marginBottom: 12 }}>
                {info.kind === "reference" ? s.refSays(info.trader_first_name) : s.says(info.trader_first_name)}
              </div>

              {info.kind === "trade" && (
                <div style={{ background: C.bg, border: `1px solid ${C.border}`, borderRadius: 12, padding: 14, marginBottom: 16 }}>
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 16, fontWeight: 600, color: C.text }}>{info.label}</div>
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginTop: 6 }}>
                    {s.amount}: <span style={{ color: C.good, fontWeight: 700 }}>₦{Number(info.amount).toLocaleString()}</span>
                  </div>
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginTop: 2 }}>
                    {s.date}: {info.record_date}
                  </div>
                  {info.payment_method === "credit" && (
                    <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${C.border}` }}>
                      {info.due_date && (
                        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted }}>
                          {s.dueDate}: <span style={{ color: C.warn, fontWeight: 700 }}>{info.due_date}</span>
                        </div>
                      )}
                      {Number(info.amount_paid) > 0 && (
                        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginTop: 2 }}>
                          {s.paidSoFar}: ₦{Number(info.amount_paid).toLocaleString()}
                        </div>
                      )}
                      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.text, marginTop: 6, lineHeight: 1.5 }}>{s.creditNote}</div>
                    </div>
                  )}
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11, color: C.muted, marginTop: 6 }}>
                    Ref {info.reference_code}
                  </div>
                </div>
              )}

              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>{s.yourPhone}</div>
              <input type="tel" value={phone} onChange={e => setPhone(e.target.value)} placeholder="08012345678" style={box} />
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: -6, marginBottom: 14 }}>{s.phoneHelp}</div>

              {info.kind === "reference" && (
                <>
                  <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>{s.frequency}</div>
                  <input type="number" value={frequency} onChange={e => setFrequency(e.target.value)} style={box} />
                </>
              )}

              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>{s.reason}</div>
              <input value={reason} onChange={e => setReason(e.target.value)} style={box} />

              {(error || info.locked) && (
                <div style={{ color: C.bad, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 10 }}>
                  {error || s.locked}
                </div>
              )}

              <button onClick={() => respond("confirm")} disabled={busy || info.locked} style={{
                width: "100%", padding: 14, borderRadius: 12, border: "none", marginBottom: 10,
                background: busy ? C.border : C.good, color: "#0e271f", cursor: busy ? "not-allowed" : "pointer",
                fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700,
              }}>{s.confirm}</button>
              <button onClick={() => respond("dispute")} disabled={busy || info.locked} style={{
                width: "100%", padding: 14, borderRadius: 12, border: `1px solid ${C.border}`, background: "transparent",
                color: C.text, cursor: busy ? "not-allowed" : "pointer",
                fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700,
              }}>{s.dispute}</button>
            </>
          )}
        </div>

        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 11.5, color: C.muted, textAlign: "center", marginTop: 16, lineHeight: 1.5 }}>
          {s.footer}
        </div>
      </div>
    </div>
  );
}
