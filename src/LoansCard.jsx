import React, { useEffect, useState } from "react";
import { Landmark } from "lucide-react";
import { supabase } from "./supabaseClient";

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

const font = "'IBM Plex Sans', sans-serif";
const head = "'Space Grotesk', sans-serif";
const naira = (n) => `₦${Number(n || 0).toLocaleString()}`;

export default function LoansCard() {
  const [loans, setLoans] = useState(null);

  useEffect(() => {
    supabase.rpc("my_loans").then(({ data }) => setLoans(data || []));
  }, []);

  const today = new Date().toISOString().slice(0, 10);
  const card = { background: C.panel, border: `1px solid ${C.border}`, borderRadius: 14, padding: "16px 18px", marginBottom: 18 };

  if (loans === null) return null;

  return (
    <div style={card}>
      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
        <Landmark size={20} color={C.good} />
        <span style={{ fontFamily: head, fontSize: 15, fontWeight: 700, color: C.text }}>Your loans</span>
      </div>
      <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, lineHeight: 1.5, marginBottom: 8 }}>
        Loans your lender has recorded for you. Paying each installment on time (within 5 days of the due date) raises your score.
      </div>
      {loans.length === 0 && <div style={{ fontFamily: font, fontSize: 13, color: C.muted }}>No loans recorded yet.</div>}
      {loans.map(l => (
        <div key={l.id} style={{ borderTop: `1px solid ${C.border}`, padding: "10px 0" }}>
          <div style={{ display: "flex", justifyContent: "space-between", fontFamily: font, fontSize: 14, color: C.text }}>
            <span><b>{naira(l.principal)}</b> from {l.lender_name}</span>
            <span style={{ fontWeight: 700, color: l.status === "defaulted" ? C.bad : l.status === "repaid" ? C.good : C.warn }}>{l.status}</span>
          </div>
          <div style={{ fontFamily: font, fontSize: 12.5, color: C.muted, margin: "3px 0 6px" }}>
            Paid {naira(l.paid)} of {naira(l.total_repayable)}{l.purpose ? ` | ${l.purpose}` : ""}
          </div>
          {(l.installments || []).map((i, k) => {
            const done = Number(i.amount_paid) >= Number(i.amount_due);
            const late = !done && i.due_date < today;
            return (
              <div key={k} style={{ display: "flex", justifyContent: "space-between", fontFamily: font, fontSize: 12.5, padding: "2px 0", color: done ? C.good : late ? C.bad : C.muted }}>
                <span>Due {i.due_date}</span>
                <span>{naira(i.amount_due)} {done ? "paid" : late ? "overdue" : "upcoming"}</span>
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
}
