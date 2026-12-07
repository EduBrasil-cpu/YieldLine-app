// Netlify Function: paystack-verify-bvn
// File path in your repo: netlify/functions/paystack-verify-bvn.js
//
// This is the BVN-based identity check inspired by the Malawi fingerprint
// model from the BusinessDay article: one verified real person per
// profile, tied to their actual bank identity, making duplicate or fake
// trader profiles much harder.
//
// KNOWN OPEN QUESTION: Paystack's identity verification endpoints often
// require a live secret key, and some (like Validate Customer) explicitly
// state they only work with live keys, even for testing. Since Yieldline
// is currently on Starter Business, this may or may not work until you
// have live keys. Try it with your test key first; if it errors with
// something like "not permitted" or "upgrade required," that confirms
// it's gated the same way Transfers was, and this step should stay
// disabled (like the send-money feature) until CAC registration is done.
//
// Cost: ~N15 per call once live, 10 free calls per month.

const { createClient } = require("@supabase/supabase-js");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { profile_id, bvn, account_number, bank_code, first_name, last_name } = JSON.parse(event.body);

    if (!profile_id || !bvn || !account_number || !bank_code) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields." }) };
    }
    if (bvn.length !== 11 || !/^\d+$/.test(bvn)) {
      return { statusCode: 400, body: JSON.stringify({ error: "BVN must be exactly 11 digits." }) };
    }

    const matchRes = await fetch("https://api.paystack.co/bvn/match", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ bvn, account_number, bank_code, first_name, last_name }),
    });
    const matchData = await matchRes.json();

    if (!matchData.status) {
      // This is the branch that will fire if Starter Business blocks this
      // endpoint, same pattern as the Transfers restriction.
      return { statusCode: 400, body: JSON.stringify({ error: matchData.message || "BVN verification is not available yet." }) };
    }

    const isMatch = matchData.data?.account_number === true || matchData.data?.bvn === true;

    if (isMatch) {
      const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);
      await supabase.from("profiles").update({ bvn_verified: true }).eq("id", profile_id);
    }

    return { statusCode: 200, body: JSON.stringify({ verified: isMatch }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};
