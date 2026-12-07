import React, { useState } from "react";
import { Check, Phone, Plus, X, ShieldCheck, ArrowRight } from "lucide-react";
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

const STEPS = ["Consent", "Identity", "Financial evidence", "Trade references", "Review"];

function DocRow({ title, note, done, onToggle }) {
  return (
    <button
      onClick={onToggle}
      style={{
        width: "100%", display: "flex", alignItems: "center", justifyContent: "space-between",
        padding: "14px 16px", borderRadius: 12, border: `1.5px solid ${done ? C.good : C.border}`,
        background: done ? "#16412f" : C.panel, textAlign: "left", cursor: "pointer", marginBottom: 10,
      }}
    >
      <div>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, color: C.text }}>{title}</div>
        <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginTop: 2 }}>{note}</div>
      </div>
      <div style={{
        width: 28, height: 28, borderRadius: 8, border: `1.5px solid ${done ? C.good : C.border}`,
        background: done ? C.good : "transparent", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0,
      }}>
        {done && <Check size={16} color="#0e271f" />}
      </div>
    </button>
  );
}

export default function Onboarding({ profile, onComplete }) {
  const [step, setStep] = useState(0);
  const [consent, setConsent] = useState(null);
  const [docs, setDocs] = useState({ id: false, address: false });
  const [bvn, setBvn] = useState("");
  const [bankAccount, setBankAccount] = useState("");
  const [bankCode, setBankCode] = useState("");
  const [bvnStatus, setBvnStatus] = useState(null); // null | "checking" | "verified" | "failed" | "unavailable"
  const [securityQuestion, setSecurityQuestion] = useState("What is your mother's first name?");
  const [securityAnswer, setSecurityAnswer] = useState("");
  const [securitySaved, setSecuritySaved] = useState(false);
  const [finance, setFinance] = useState({ bank: false, mobile: false, income: false });
  const [refs, setRefs] = useState([{ name: "", phone: "" }]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canContinue = () => {
    if (step === 0) return consent === "yes";
    if (step === 1) return docs.id && docs.address;
    if (step === 2) return finance.bank && finance.mobile && finance.income;
    if (step === 3) return refs.some(r => r.name && r.phone);
    return true;
  };

  async function handleSaveSecurityAnswer() {
    if (!securityAnswer.trim()) return;
    try {
      const res = await fetch("/.netlify/functions/set-security-answer", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ profile_id: profile.id, question: securityQuestion, answer: securityAnswer }),
      });
      const data = await res.json();
      if (!data.error) setSecuritySaved(true);
    } catch (e) {
      // Non-blocking: PIN recovery setup failing shouldn't stop onboarding
    }
  }

  async function handleBvnVerify() {
    if (!bvn || bvn.length !== 11 || bankAccount.length < 10 || !bankCode) {
      setError("Enter a valid 11-digit BVN, account number, and bank code.");
      return;
    }
    setError("");
    setBvnStatus("checking");
    try {
      const res = await fetch("/.netlify/functions/paystack-verify-bvn", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          profile_id: profile.id,
          bvn,
          account_number: bankAccount,
          bank_code: bankCode,
        }),
      });
      const data = await res.json();
      if (data.error) {
        // This is the branch that fires if Paystack's Starter Business
        // tier doesn't allow BVN verification yet, same restriction as
        // Transfers. It's treated as non-blocking: the trader can still
        // continue onboarding without BVN verification for now.
        setBvnStatus("unavailable");
        return;
      }
      setBvnStatus(data.verified ? "verified" : "failed");
    } catch (e) {
      setBvnStatus("unavailable");
    }
  }

  const updateRef = (i, field, value) => {
    const copy = [...refs];
    copy[i][field] = value;
    setRefs(copy);
  };

  async function handleSubmit() {
    setSaving(true);
    setError("");

    // 1. Update the profile with consent and verification status
    const { error: profileError } = await supabase
      .from("profiles")
      .update({
        consent_status: consent,
        id_verified: docs.id,
        address_verified: docs.address,
        bank_statement_months: finance.bank ? 3 : 0,
        trade_income_evidence_provided: finance.income,
      })
      .eq("id", profile.id);

    if (profileError) { setError(profileError.message); setSaving(false); return; }

    // 2. Record which cash flow sources were provided
    const sources = [];
    if (finance.bank) sources.push({ profile_id: profile.id, source: "bank_statement", monthly_avg: 0 });
    if (finance.mobile) sources.push({ profile_id: profile.id, source: "mobile_transfer", monthly_avg: 0 });
    if (finance.income) sources.push({ profile_id: profile.id, source: "self_reported", monthly_avg: 0 });
    if (sources.length > 0) {
      const { error: sourcesError } = await supabase.from("cash_flow_sources").insert(sources);
      if (sourcesError) { setError(sourcesError.message); setSaving(false); return; }
    }

    // 3. Save trade references, triggers a confirmation message separately
    // (see the SMS/WhatsApp confirmation flow doc for the outbound message step)
    const validRefs = refs
      .filter(r => r.name && r.phone)
      .map(r => ({ profile_id: profile.id, reference_name: r.name, reference_phone: r.phone, status: "pending" }));
    if (validRefs.length > 0) {
      const { error: refsError } = await supabase.from("trade_references").insert(validRefs);
      if (refsError) { setError(refsError.message); setSaving(false); return; }
    }

    setSaving(false);
    onComplete();
  }

  return (
    <div style={{ background: C.bg, minHeight: "100vh", padding: 20 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
        input::placeholder { color: #8FA79C; }
      `}</style>
      <div style={{ maxWidth: 420, margin: "0 auto" }}>
        <div style={{ textAlign: "center", marginBottom: 24 }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 22, fontWeight: 700, color: C.text }}>
            Verify your account
          </div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.muted, marginTop: 4 }}>
            Step {step + 1} of {STEPS.length}: {STEPS[step]}
          </div>
        </div>

        <div style={{ background: C.panel, border: `1px solid ${C.border}`, borderRadius: 16, padding: 20 }}>
          {step === 0 && (
            <div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 15, color: C.text, lineHeight: 1.5, marginBottom: 16 }}>
                Are you willing to provide the documents needed for scoring — identification,
                proof of address, bank statements, and evidence of trade income?
              </div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 18, lineHeight: 1.5 }}>
                This unlocks your full score range. Without it your score stays capped until documents are completed.
              </div>
              {[
                { v: "yes", label: "Yes, I will provide these" },
                { v: "no", label: "No" },
                { v: "more_info", label: "I need more information" },
              ].map(opt => (
                <button key={opt.v} onClick={() => setConsent(opt.v)} style={{
                  width: "100%", textAlign: "left", padding: "13px 16px", borderRadius: 10, marginBottom: 8,
                  border: `1.5px solid ${consent === opt.v ? C.good : C.border}`,
                  background: consent === opt.v ? "#16412f" : "transparent",
                  color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, cursor: "pointer",
                }}>
                  {opt.label}
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div>
              <DocRow title="Government issued ID" note="National ID, voter's card, or driver's licence"
                done={docs.id} onToggle={() => setDocs(d => ({ ...d, id: !d.id }))} />
              <DocRow title="Proof of address" note="Utility bill or tenancy agreement, last 3 months"
                done={docs.address} onToggle={() => setDocs(d => ({ ...d, address: !d.address }))} />

              <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
                <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 4 }}>
                  BVN verification (optional, strengthens your score)
                </div>
                <input placeholder="BVN (11 digits)" inputMode="numeric" maxLength={11} value={bvn}
                  onChange={e => setBvn(e.target.value.replace(/\D/g, ""))}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, marginBottom: 8 }} />
                <input placeholder="Bank account number" inputMode="numeric" value={bankAccount}
                  onChange={e => setBankAccount(e.target.value.replace(/\D/g, ""))}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, marginBottom: 8 }} />
                <input placeholder="Bank code (e.g. 058 for GTBank)" value={bankCode}
                  onChange={e => setBankCode(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, marginBottom: 8 }} />
                <button onClick={handleBvnVerify} disabled={bvnStatus === "checking"} style={{
                  width: "100%", padding: "10px", borderRadius: 8, border: "none",
                  background: C.border, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
                }}>
                  {bvnStatus === "checking" ? "Checking..." : "Verify BVN"}
                </button>
                {bvnStatus === "verified" && <div style={{ color: C.good, fontSize: 12.5, marginTop: 6 }}>BVN verified.</div>}
                {bvnStatus === "failed" && <div style={{ color: C.bad, fontSize: 12.5, marginTop: 6 }}>Details didn't match. You can still continue without this.</div>}
                {bvnStatus === "unavailable" && <div style={{ color: C.muted, fontSize: 12.5, marginTop: 6 }}>Not available yet. You can still continue without this.</div>}
              </div>

              <div style={{ marginTop: 20, paddingTop: 16, borderTop: `1px solid ${C.border}` }}>
                <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, fontWeight: 600, color: C.text, marginBottom: 4 }}>
                  Set up PIN recovery
                </div>
                <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12, color: C.muted, marginBottom: 8 }}>
                  If you ever forget your PIN, this lets you reset it.
                </div>
                <select value={securityQuestion} onChange={e => setSecurityQuestion(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, marginBottom: 8 }}>
                  <option>What is your mother's first name?</option>
                  <option>What is the name of your home town?</option>
                  <option>What is your favourite market?</option>
                </select>
                <input placeholder="Your answer" value={securityAnswer}
                  onChange={e => setSecurityAnswer(e.target.value)}
                  style={{ width: "100%", padding: "10px 12px", borderRadius: 8, border: `1px solid ${C.border}`, background: C.bg, color: C.text, marginBottom: 8 }} />
                <button onClick={handleSaveSecurityAnswer} style={{
                  width: "100%", padding: "10px", borderRadius: 8, border: "none",
                  background: C.border, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif", fontWeight: 600, cursor: "pointer"
                }}>
                  Save
                </button>
                {securitySaved && <div style={{ color: C.good, fontSize: 12.5, marginTop: 6 }}>Saved.</div>}
              </div>
            </div>
          )}

          {step === 2 && (
            <div>
              <DocRow title="Bank statements" note="Last 3 months"
                done={finance.bank} onToggle={() => setFinance(f => ({ ...f, bank: !f.bank }))} />
              <DocRow title="Mobile transfer history" note="OPay, bank apps, or USSD transfers"
                done={finance.mobile} onToggle={() => setFinance(f => ({ ...f, mobile: !f.mobile }))} />
              <DocRow title="Evidence of trade income" note="Invoices, receipts, or delivery notes"
                done={finance.income} onToggle={() => setFinance(f => ({ ...f, income: !f.income }))} />
            </div>
          )}

          {step === 3 && (
            <div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 14 }}>
                Add a buyer or supplier who can confirm your trade volumes. We'll send them one short message.
              </div>
              {refs.map((r, i) => (
                <div key={i} style={{ display: "flex", gap: 8, marginBottom: 10 }}>
                  <input placeholder="Name" value={r.name} onChange={e => updateRef(i, "name", e.target.value)}
                    style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: `1.5px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif" }} />
                  <input placeholder="Phone" value={r.phone} onChange={e => updateRef(i, "phone", e.target.value)}
                    style={{ flex: 1, padding: "10px 12px", borderRadius: 8, border: `1.5px solid ${C.border}`, background: C.bg, color: C.text, fontFamily: "'IBM Plex Sans', sans-serif" }} />
                  {refs.length > 1 && (
                    <button onClick={() => setRefs(refs.filter((_, idx) => idx !== i))} style={{ background: "none", border: "none", cursor: "pointer" }}>
                      <X size={18} color={C.muted} />
                    </button>
                  )}
                </div>
              ))}
              <button onClick={() => setRefs([...refs, { name: "", phone: "" }])} style={{
                display: "flex", alignItems: "center", gap: 6, background: "none", border: "none",
                color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, cursor: "pointer",
              }}>
                <Plus size={14} /> Add another reference
              </button>
            </div>
          )}

          {step === 4 && (
            <div>
              <div style={{ display: "flex", alignItems: "flex-start", gap: 10, padding: 14, borderRadius: 10, background: "#16412f", border: `1px solid ${C.good}` }}>
                <ShieldCheck size={18} color={C.good} style={{ flexShrink: 0, marginTop: 2 }} />
                <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, color: C.text, lineHeight: 1.5 }}>
                  Your documents will be verified and your score will update automatically.
                  Confirmed trade references and verified financial evidence raise your score fastest.
                </div>
              </div>
              {error && (
                <div style={{ color: C.warn, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginTop: 14, textAlign: "center" }}>
                  {error}
                </div>
              )}
            </div>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18 }}>
          <button
            onClick={() => setStep(s => Math.max(s - 1, 0))}
            disabled={step === 0}
            style={{ background: "none", border: "none", color: step === 0 ? C.border : C.muted, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, cursor: step === 0 ? "default" : "pointer" }}
          >
            Back
          </button>
          <button
            onClick={() => step === STEPS.length - 1 ? handleSubmit() : setStep(s => s + 1)}
            disabled={!canContinue() || saving}
            style={{
              display: "flex", alignItems: "center", gap: 6, padding: "12px 22px", borderRadius: 10, border: "none",
              background: canContinue() ? C.good : C.border, color: "#0e271f", fontFamily: "'Space Grotesk', sans-serif",
              fontWeight: 700, fontSize: 14, cursor: canContinue() ? "pointer" : "not-allowed",
            }}
          >
            {saving ? "Saving..." : step === STEPS.length - 1 ? "Submit for scoring" : "Continue"}
            {!saving && <ArrowRight size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}
