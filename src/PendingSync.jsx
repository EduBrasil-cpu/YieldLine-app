import React, { useEffect, useState, useCallback, useRef } from "react";
import { CloudOff, RefreshCw } from "lucide-react";
import { supabase } from "./supabaseClient";
import { readQueue, removeFromQueue, flushQueue } from "./offlineQueue";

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

// Shows records saved on this phone that have not reached Yieldline yet, and
// sends them as soon as the network is back.
export default function PendingSync({ profileId, onSynced }) {
  const [items, setItems] = useState(() => readQueue(profileId));
  const [online, setOnline] = useState(typeof navigator === "undefined" ? true : navigator.onLine);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState("");
  const syncedRef = useRef(onSynced);
  syncedRef.current = onSynced;

  const refresh = useCallback(() => setItems(readQueue(profileId)), [profileId]);

  const trySend = useCallback(async () => {
    if (readQueue(profileId).length === 0) return;
    setBusy(true);
    const r = await flushQueue(supabase, profileId);
    setBusy(false);
    refresh();
    if (r.sent > 0) {
      setNote(r.sent === 1 ? "1 record sent." : `${r.sent} records sent.`);
      setTimeout(() => setNote(""), 4000);
      if (syncedRef.current) syncedRef.current();
    }
  }, [profileId, refresh]);

  useEffect(() => {
    refresh();
    trySend();
    const onQueue = () => { refresh(); if (navigator.onLine) trySend(); };
    const goOnline = () => { setOnline(true); trySend(); };
    const goOffline = () => setOnline(false);
    window.addEventListener("yl-queue-changed", onQueue);
    window.addEventListener("online", goOnline);
    window.addEventListener("offline", goOffline);
    const timer = setInterval(() => { if (navigator.onLine) trySend(); }, 25000);
    return () => {
      window.removeEventListener("yl-queue-changed", onQueue);
      window.removeEventListener("online", goOnline);
      window.removeEventListener("offline", goOffline);
      clearInterval(timer);
    };
  }, [refresh, trySend]);

  if (items.length === 0 && !note) return null;

  if (items.length === 0 && note) {
    return (
      <div style={{ background: C.panel, border: `1px solid ${C.good}`, borderRadius: 12, padding: "10px 14px", marginBottom: 12,
        fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.good }}>
        {note}
      </div>
    );
  }

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.warn}`, borderRadius: 12, padding: "12px 14px", marginBottom: 12 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <CloudOff size={18} color={C.warn} />
        <span style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14, fontWeight: 700, color: C.text }}>
          {items.length === 1 ? "1 record is waiting to send" : `${items.length} records are waiting to send`}
        </span>
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 8 }}>
        {online
          ? "Saved safely on this phone. Sending now."
          : "No network. Saved safely on this phone. It will send when the network is back."}
      </div>
      {items.map(it => (
        <div key={it.id} style={{ display: "flex", alignItems: "center", gap: 8, padding: "7px 0", borderTop: `1px solid ${C.border}` }}>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, color: C.text, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
              {it.row.label} · ₦{Number(it.row.amount).toLocaleString()}
            </div>
            {it.error && (
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.bad }}>
                Could not send: {it.error}
              </div>
            )}
          </div>
          <button onClick={() => { removeFromQueue(profileId, it.id); refresh(); }} style={{
            padding: "5px 10px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent",
            color: C.muted, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, cursor: "pointer"
          }}>Remove</button>
        </div>
      ))}
      <button onClick={trySend} disabled={busy} style={{
        marginTop: 8, display: "flex", alignItems: "center", gap: 6, padding: "8px 14px", borderRadius: 8, border: "none",
        background: busy ? C.border : C.warn, color: "#0e271f", fontFamily: "'Space Grotesk', sans-serif",
        fontSize: 13, fontWeight: 700, cursor: busy ? "not-allowed" : "pointer"
      }}>
        <RefreshCw size={14} /> {busy ? "Sending..." : "Send now"}
      </button>
    </div>
  );
}
