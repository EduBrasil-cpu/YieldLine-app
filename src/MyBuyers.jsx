import React, { useState, useMemo } from "react";
import { Users } from "lucide-react";

const C = {
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
};

function keyFor(r) {
  const digits = (r.counterparty_phone || "").replace(/\D/g, "");
  if (digits) return "p:" + digits.slice(-10);
  const name = (r.counterparty_name || "").trim().toLowerCase();
  return name ? "n:" + name : null;
}

function daysBetween(a, b) {
  return Math.round((new Date(b) - new Date(a)) / 86400000);
}

// Shows the buyers who have confirmed trades with this trader. Only sales the
// buyer confirmed (or that were verified) count, so this is evidence of real
// relationships and not the trader's own claim.
export default function MyBuyers({ records }) {
  const [showAll, setShowAll] = useState(false);

  const buyers = useMemo(() => {
    const map = new Map();
    for (const r of records) {
      if (r.direction !== "in") continue;
      if (r.verification_status !== "confirmed" && r.verification_status !== "verified") continue;
      const k = keyFor(r);
      if (!k) continue;
      const b = map.get(k) || { key: k, name: "", phone: "", count: 0, total: 0, first: r.record_date, last: r.record_date };
      b.count += 1;
      b.total += Number(r.amount) || 0;
      if (r.record_date < b.first) b.first = r.record_date;
      if (r.record_date >= b.last) {
        b.last = r.record_date;
        if (r.counterparty_name) b.name = r.counterparty_name;
      }
      if (!b.name && r.counterparty_name) b.name = r.counterparty_name;
      if (!b.phone && r.counterparty_phone) b.phone = r.counterparty_phone;
      map.set(k, b);
    }
    return Array.from(map.values()).sort((a, b) => b.total - a.total);
  }, [records]);

  const shown = showAll ? buyers : buyers.slice(0, 5);

  return (
    <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Users size={18} color={C.good} />
        <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 15, fontWeight: 700, color: C.text }}>My buyers</div>
      </div>
      <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 8 }}>
        Buyers who confirmed a trade with you. Lenders like to see buyers who come back.
      </div>

      {buyers.length === 0 && (
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, padding: "8px 0" }}>
          No confirmed buyers yet. Send a confirm link or show the QR code on a sale.
        </div>
      )}

      {shown.map(b => {
        const every = b.count >= 2 ? Math.max(1, Math.round(daysBetween(b.first, b.last) / (b.count - 1))) : null;
        return (
          <div key={b.key} style={{ padding: "10px 0", borderTop: `1px solid ${C.border}` }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14.5, fontWeight: 600, color: C.text }}>
                {b.name || b.phone || "Buyer"}
              </div>
              <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 14.5, fontWeight: 700, color: C.good }}>
                ₦{b.total.toLocaleString()}
              </div>
            </div>
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginTop: 3 }}>
              {b.count} confirmed {b.count === 1 ? "sale" : "sales"} | last on {b.last}
              {every ? ` | about every ${every} day${every === 1 ? "" : "s"}` : ""}
            </div>
          </div>
        );
      })}

      {buyers.length > 5 && (
        <button onClick={() => setShowAll(!showAll)} style={{
          marginTop: 8, padding: "7px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: "transparent",
          color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, fontWeight: 600, cursor: "pointer"
        }}>
          {showAll ? "Show fewer" : `Show all ${buyers.length}`}
        </button>
      )}
    </div>
  );
}
