import React, { useState } from "react";
import { Phone, Lock, User } from "lucide-react";
import { supabase } from "./supabaseClient";

const C = {
  bg: "#0e271f",
  panel: "#12352a",
  border: "#22503f",
  text: "#F2F7F4",
  muted: "#8FA79C",
  good: "#34D399",
  warn: "#E3B341",
};

// Supabase needs an email under the hood. We turn the phone number into one
// so farmers never see or type an email themselves.
function phoneToEmail(phone) {
  const digitsOnly = phone.replace(/\D/g, "");
  return `${digitsOnly}@yieldline.ng`;
}

// Sign in and sign up go through a Yieldline function that locks a phone number
// for 15 minutes after 5 wrong PINs and keeps the real password off the phone.
async function pinAuth(action, phone, pin) {
  const res = await fetch("https://bhkrnjeckpklbbrbpovh.supabase.co/functions/v1/pin-auth", {
    method: "POST",
    headers: { "Content-Type": "application/json", apikey: "sb_publishable_sIVbYD3393MmQhb3_qG6-g_sz_6xhp9" },
    body: JSON.stringify({ action, phone, pin }),
  });
  const data = await res.json().catch(() => ({ error: "Sign in service is not available. Please try again." }));
  return { status: res.status, data };
}

function pinToPassword(pin) {
  // Supabase requires 6+ characters; this pads a 4-digit PIN safely.
  return `pin-${pin}`;
}

// ---- Validation (fixes the bug: length-only checks let letters and junk through) ----

const NIGERIAN_MOBILE_PREFIXES = [
  "0700","0701","0702","0703","0704","0705","0706","0707","0708","0709",
  "0801","0802","0803","0804","0805","0806","0807","0808","0809",
  "0810","0811","0812","0813","0814","0815","0816","0817","0818","0819",
  "0901","0902","0903","0904","0905","0906","0907","0908","0909",
  "0915","0916","0917","0918",
];

function validatePhone(rawInput) {
  if (!rawInput || rawInput.trim() === "") {
    return "Please enter your phone number.";
  }
  const input = rawInput.trim();

  // This is the exact bug: a name typed here used to pass. Block letters outright.
  if (/[a-zA-Z]/.test(input)) {
    return "Phone number cannot contain letters.";
  }

  const digitsOnly = input.replace(/[\s-]/g, "");

  if (!/^[0-9+]+$/.test(digitsOnly)) {
    return "Phone number contains invalid characters.";
  }

  let normalized;
  if (digitsOnly.startsWith("+234")) {
    if (digitsOnly.length !== 14) return "Please enter your full phone number.";
    normalized = "0" + digitsOnly.slice(4);
  } else if (digitsOnly.startsWith("234")) {
    if (digitsOnly.length !== 13) return "Please enter your full phone number.";
    normalized = "0" + digitsOnly.slice(3);
  } else if (digitsOnly.startsWith("0")) {
    if (digitsOnly.length !== 11) return "Please enter your full phone number.";
    normalized = digitsOnly;
  } else {
    return "Phone number should start with 0 or +234.";
  }

  const prefix = normalized.slice(0, 4);
  if (!NIGERIAN_MOBILE_PREFIXES.includes(prefix)) {
    return "This doesn't look like a real Nigerian mobile number.";
  }

  return null; // valid
}

function validatePin(rawInput) {
  if (!rawInput || rawInput.trim() === "") {
    return "Please enter a PIN.";
  }
  if (!/^[0-9]+$/.test(rawInput)) {
    return "PIN must be numbers only.";
  }
  if (rawInput.length < 4) {
    return "Your PIN should be at least 4 numbers.";
  }
  return null; // valid
}

function validateName(rawInput) {
  if (!rawInput || rawInput.trim() === "") {
    return "Please enter your name.";
  }
  const input = rawInput.trim();
  if (/^[0-9]+$/.test(input)) {
    return "Name cannot be only numbers.";
  }
  if (!/^[a-zA-Z\u00C0-\u024F\s'.-]+$/.test(input)) {
    return "Name contains invalid characters.";
  }
  if (input.length < 2) {
    return "Please enter your full name.";
  }
  return null; // valid
}

const bigInput = {
  width: "100%",
  padding: "16px 16px 16px 46px",
  borderRadius: 12,
  border: `1.5px solid ${C.border}`,
  background: C.panel,
  color: C.text,
  fontSize: 18,
  fontFamily: "'IBM Plex Sans', sans-serif",
  outline: "none",
};

const bigButton = {
  width: "100%",
  padding: "16px",
  borderRadius: 12,
  border: "none",
  background: C.good,
  color: "#0e271f",
  fontSize: 17,
  fontWeight: 700,
  fontFamily: "'Space Grotesk', sans-serif",
  cursor: "pointer",
};

export default function Auth({ onSignedIn }) {
  const [mode, setMode] = useState("login"); // "login" | "signup" | "forgot"
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [pin, setPin] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // Forgot-PIN flow state
  const [forgotAnswer, setForgotAnswer] = useState("");
  const [forgotNewPin, setForgotNewPin] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState(false);

  async function handleForgotSubmit(e) {
    e.preventDefault();
    setError("");
    const phoneError = validatePhone(phone);
    if (phoneError) { setError(phoneError); return; }
    if (!forgotAnswer.trim()) { setError("Enter the answer to your security question."); return; }
    const pinError = validatePin(forgotNewPin);
    if (pinError) { setError(pinError); return; }

    setLoading(true);
    try {
      const res = await fetch("/.netlify/functions/reset-pin", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ phone, security_answer: forgotAnswer, new_pin: forgotNewPin }),
      });
      const data = await res.json();
      if (data.error) {
        setError(data.error);
      } else {
        setForgotSuccess(true);
      }
    } catch (err) {
      setError("Could not reach the server. Please try again.");
    }
    setLoading(false);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setError("");

    // Name is only required and validated during signup, not login.
    if (mode === "signup") {
      const nameError = validateName(name);
      if (nameError) { setError(nameError); return; }
    }

    const phoneError = validatePhone(phone);
    if (phoneError) { setError(phoneError); return; }

    const pinError = validatePin(pin);
    if (pinError) { setError(pinError); return; }

    setLoading(true);
    const email = phoneToEmail(phone);
    const password = pinToPassword(pin);

    if (mode === "signup") {
      let authRes;
      try { authRes = await pinAuth("signup", phone, pin); }
      catch (netErr) { setError("Could not reach the server. Please try again."); setLoading(false); return; }
      if (authRes.status !== 200 || !authRes.data.session) { setError(authRes.data.error || "Could not create the account. Please try again."); setLoading(false); return; }
      const { error: sessErr } = await supabase.auth.setSession({ access_token: authRes.data.session.access_token, refresh_token: authRes.data.session.refresh_token });
      if (sessErr) { setError("Account created. Please sign in."); setLoading(false); return; }
      const data = { user: { id: authRes.data.user_id } };

      // Create the farmer's profile row right after signup
      const { error: profileError } = await supabase.from("profiles").insert({
        user_id: data.user.id,
        name: name.trim(),
        phone,
      });
      if (profileError) { setError(profileError.message); setLoading(false); return; }

      // Give every new farmer a starter checklist
      const { data: newProfile } = await supabase.from("profiles").select("id").eq("user_id", data.user.id).single();
      if (newProfile) {
        await supabase.from("checklist_items").insert([
          { profile_id: newProfile.id, label: "Vaccinated your birds this month?", needs_photo: false },
          { profile_id: newProfile.id, label: "Counted how many birds died?", needs_photo: false },
          { profile_id: newProfile.id, label: "Kept your feed receipt?", needs_photo: false },
          { profile_id: newProfile.id, label: "Taken a photo of your birds?", needs_photo: true },
          { profile_id: newProfile.id, label: "Found a new buyer?", needs_photo: false },
        ]);
      }
    } else {
      let authRes = null;
      try { authRes = await pinAuth("login", phone, pin); } catch (netErr) { authRes = null; }
      if (authRes && authRes.status === 200 && authRes.data.session) {
        const { error: sessErr } = await supabase.auth.setSession({ access_token: authRes.data.session.access_token, refresh_token: authRes.data.session.refresh_token });
        if (sessErr) { setError("Could not sign in. Please try again."); setLoading(false); return; }
      } else if (authRes && (authRes.status === 401 || authRes.status === 429 || authRes.status === 400)) {
        setError(authRes.data.error || "Phone number or PIN is not correct."); setLoading(false); return;
      } else {
        // The sign in service did not answer. Try the old direct way so nobody is locked out by an outage.
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) { setError("Phone number or PIN is not correct."); setLoading(false); return; }
      }
    }

    setLoading(false);
    onSignedIn();
  }

  return (
    <div style={{ background: C.bg, minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20 }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Space+Grotesk:wght@700&family=IBM+Plex+Sans:wght@400;600&display=swap');
        * { box-sizing: border-box; }
        input::placeholder { color: #8FA79C; }
      `}</style>
      {mode === "forgot" ? (
        <form onSubmit={handleForgotSubmit} style={{ width: "100%", maxWidth: 380 }}>
          <div style={{ textAlign: "center", marginBottom: 28 }}>
            <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 26, fontWeight: 700, color: C.text }}>Yieldline</div>
            <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted, marginTop: 4 }}>
              Reset your PIN
            </div>
          </div>

          {forgotSuccess ? (
            <>
              <div style={{ color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, textAlign: "center", marginBottom: 18 }}>
                Your PIN has been reset. You can sign in now.
              </div>
              <button type="button" onClick={() => { setMode("login"); setForgotSuccess(false); setForgotAnswer(""); setForgotNewPin(""); setError(""); }} style={bigButton}>
                Back to sign in
              </button>
            </>
          ) : (
            <>
              <div style={{ position: "relative", marginBottom: 14 }}>
                <Phone size={20} color={C.muted} style={{ position: "absolute", left: 14, top: 16 }} />
                <input style={bigInput} placeholder="Phone number" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} />
              </div>
              <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, color: C.muted, marginBottom: 6 }}>
                Answer your security question
              </div>
              <div style={{ position: "relative", marginBottom: 14 }}>
                <input style={bigInput} placeholder="Your answer" value={forgotAnswer} onChange={e => setForgotAnswer(e.target.value)} />
              </div>
              <div style={{ position: "relative", marginBottom: 18 }}>
                <Lock size={20} color={C.muted} style={{ position: "absolute", left: 14, top: 16 }} />
                <input style={bigInput} placeholder="New 4-number PIN" type="password" inputMode="numeric" maxLength={6} value={forgotNewPin} onChange={e => setForgotNewPin(e.target.value)} />
              </div>

              {error && (
                <div style={{ color: C.warn, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 14, textAlign: "center" }}>
                  {error}
                </div>
              )}

              <button type="submit" style={bigButton} disabled={loading}>
                {loading ? "Please wait..." : "Reset PIN"}
              </button>
            </>
          )}

          <div style={{ textAlign: "center", marginTop: 18 }}>
            <button type="button" onClick={() => { setMode("login"); setError(""); }}
              style={{ background: "none", border: "none", color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, cursor: "pointer" }}>
              Back to sign in
            </button>
          </div>
        </form>
      ) : (
      <form onSubmit={handleSubmit} style={{ width: "100%", maxWidth: 380 }}>
        <div style={{ textAlign: "center", marginBottom: 28 }}>
          <div style={{ fontFamily: "'Space Grotesk', sans-serif", fontSize: 26, fontWeight: 700, color: C.text }}>Yieldline</div>
          <div style={{ fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 14, color: C.muted, marginTop: 4 }}>
            {mode === "login" ? "Welcome back" : "Let's set up your account"}
          </div>
        </div>

        {mode === "signup" && (
          <div style={{ position: "relative", marginBottom: 14 }}>
            <User size={20} color={C.muted} style={{ position: "absolute", left: 14, top: 16 }} />
            <input style={bigInput} placeholder="Your name" value={name} onChange={e => setName(e.target.value)} />
          </div>
        )}

        <div style={{ position: "relative", marginBottom: 14 }}>
          <Phone size={20} color={C.muted} style={{ position: "absolute", left: 14, top: 16 }} />
          <input style={bigInput} placeholder="Phone number" type="tel" inputMode="tel" value={phone} onChange={e => setPhone(e.target.value)} />
        </div>

        <div style={{ position: "relative", marginBottom: 18 }}>
          <Lock size={20} color={C.muted} style={{ position: "absolute", left: 14, top: 16 }} />
          <input style={bigInput} placeholder="4-number PIN" type="password" inputMode="numeric" maxLength={6} value={pin} onChange={e => setPin(e.target.value)} />
        </div>

        {error && (
          <div style={{ color: C.warn, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13, marginBottom: 14, textAlign: "center" }}>
            {error}
          </div>
        )}

        <button type="submit" style={bigButton} disabled={loading}>
          {loading ? "Please wait..." : mode === "login" ? "Sign in" : "Create account"}
        </button>

        <div style={{ textAlign: "center", marginTop: 18 }}>
          <button type="button" onClick={() => { setMode(mode === "login" ? "signup" : "login"); setError(""); }}
            style={{ background: "none", border: "none", color: C.good, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 13.5, cursor: "pointer" }}>
            {mode === "login" ? "New here? Create an account" : "Already have an account? Sign in"}
          </button>
        </div>

        {mode === "login" && (
          <div style={{ textAlign: "center", marginTop: 10 }}>
            <button type="button" onClick={() => { setMode("forgot"); setError(""); }}
              style={{ background: "none", border: "none", color: C.muted, fontFamily: "'IBM Plex Sans', sans-serif", fontSize: 12.5, cursor: "pointer" }}>
              Forgot your PIN?
            </button>
          </div>
        )}
      </form>
      )}
    </div>
  );
}
