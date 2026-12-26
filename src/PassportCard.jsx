import React, { useEffect, useState } from "react";
import { BadgeCheck, Copy, Send, QrCode } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = { bg: "#0e271f", panel: "#12352a", border: "#22503f", text: "#F2F7F4", muted: "#8FA79C", good: "#34D399", warn: "#E3B341", bad: "#E36658" };
const f = { fontFamily: "'IBM Plex Sans', sans-serif" };
const h = { fontFamily: "'Space Grotesk', sans-serif" };

export default function PassportCard() {
  const [state, setState] = useState("loading"); // loading | none | active | error
  const [pass, setPass] = useState(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const [qr, setQr] = useState(null);

  const url = pass ? `${window.location.origin}/passport/${pass.token}` : "";

  async function load() {
    const { data, error } = await supabase.rpc("my_passport");
    if (error) { setState("error"); return; }
    setPass(data || null);
    setState(data ? "active" : "none");
  }
  useEffect(() => { load(); }, []);

  async function create() {
    setBusy(true); setNote("");
    const { data, error } = await supabase.rpc("create_passport");
    setBusy(false);
    if (error) { setNote("Could not create it. Check your network and try again."); return; }
    setPass(data); setState("active"); setQr(null);
  }

  async function turnOff() {
    setBusy(true); setNote("");
    const { error } = await supabase.rpc("revoke_passport");
    setBusy(false);
    if (error) { setNote("Could not turn it off. Try again."); return; }
    setPass(null); setState("none"); setQr(null);
  }

  const message = () => `This is my verified trade record on Yieldline. Sales on it were confirmed by my buyers: ${url}`;

  async function copy() {
    try { await navigator.clipboard.writeText(url); setNote("Link copied."); setTimeout(() => setNote(""), 2000); }
    catch (e) { setNote(url); }
  }

  async function showQr() {
    if (qr) { setQr(null); return; }
    try {
      const mod = await import("qrcode");
      const QR = mod.default || mod;
      setQr(await QR.toDataURL(url, { width: 260, margin: 2 }));
    } catch (e) { setNote("Could not make the QR code. Use the link instead."); }
  }

  const small = {
    display: "inline-flex", alignItems: "center", gap: 5, padding: "7px 12px", borderRadius: 8,
    border: `1px solid ${C.border}`, background: "transparent", color: C.text, ...f, fontSize: 12.5, fontWeight: 600, cursor: "pointer",
  };

  if (state === "loading" || state === "error") return null;

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <BadgeCheck size={20} color={C.good} />
        <span style={{ ...h, fontSize: 15, fontWeight: 700, color: C.text }}>My Trade Passport</span>
      </div>
      <div style={{ ...f, fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 10 }}>
        A page you can show any lender, buyer or supplier. It shows your confirmed sales, not your buyers' names or phone numbers. You control it and can turn it off any time.
      </div>

      {state === "none" && (
        <button onClick={create} disabled={busy} style={{
          width: "100%", padding: "12px", borderRadius: 10, border: "none", background: busy ? C.border : C.good, color: "#0e271f",
          ...h, fontSize: 14, fontWeight: 700, cursor: busy ? "not-allowed" : "pointer" }}>
          {busy ? "..." : "Create my passport link"}
        </button>
      )}

      {state === "active" && pass && (
        <>
          <div style={{ ...f, fontSize: 12.5, color: C.text, background: C.bg, border: `1px solid ${C.border}`, borderRadius: 10, padding: "9px 11px", wordBreak: "break-all", marginBottom: 10 }}>
            {url}
          </div>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 8 }}>
            <button style={small} onClick={copy}><Copy size={13} /> Copy link</button>
            <button style={small} onClick={() => window.open(`https://wa.me/?text=${encodeURIComponent(message())}`, "_blank")}><Send size={13} /> Share on WhatsApp</button>
            <button style={small} onClick={showQr}><QrCode size={13} /> {qr ? "Hide QR" : "Show QR"}</button>
            <button style={small} onClick={() => window.open(url, "_blank")}>Preview</button>
          </div>
          {qr && <div style={{ textAlign: "center", margin: "8px 0" }}><img src={qr} alt="Passport QR code" style={{ width: 200, height: 200, borderRadius: 10 }} /></div>}
          <div style={{ ...f, fontSize: 12, color: C.muted, marginBottom: 8 }}>
            Opened {pass.views || 0} time{pass.views === 1 ? "" : "s"}. Works until {String(pass.expires_at).slice(0, 10)}.
          </div>
          <button onClick={turnOff} disabled={busy} style={{ ...small, color: C.bad, borderColor: C.bad }}>Turn off this link</button>
        </>
      )}
      {note && <div style={{ ...f, fontSize: 12.5, color: C.muted, marginTop: 8, wordBreak: "break-all" }}>{note}</div>}
    </div>
  );
}
