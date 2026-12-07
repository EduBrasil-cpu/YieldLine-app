// Netlify Function: paystack-initialize-topup
// File path in your repo: netlify/functions/paystack-initialize-topup.js
//
// This uses Paystack's standard Payment Pages/Initialize Transaction API,
// which IS available on Starter Business (unlike Transfers). The trader
// pays in via card or bank transfer on Paystack's secure checkout page,
// and the money lands in your Paystack balance. This is how wallet
// top-ups work until you upgrade to Registered Business.

const { createClient } = require("@supabase/supabase-js");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { profile_id, wallet_id, amount_kobo, email } = JSON.parse(event.body);

    if (!profile_id || !wallet_id || !amount_kobo || !email) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields." }) };
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    // Record a pending top-up transaction first
    const { data: txRow, error: txError } = await supabase
      .from("transactions")
      .insert({
        wallet_id,
        profile_id,
        direction: "credit",
        amount_kobo,
        category: "transfer_in",
        status: "pending",
        narration: "Wallet top-up",
      })
      .select()
      .single();

    if (txError) {
      return { statusCode: 500, body: JSON.stringify({ error: "Could not record transaction." }) };
    }

    const initRes = await fetch("https://api.paystack.co/transaction/initialize", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${process.env.PAYSTACK_SECRET_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        email,
        amount: amount_kobo,
        reference: txRow.id, // ties the Paystack transaction back to our row
        metadata: { profile_id, wallet_id, transaction_id: txRow.id },
      }),
    });
    const initData = await initRes.json();

    if (!initData.status) {
      await supabase.from("transactions").update({ status: "failed" }).eq("id", txRow.id);
      return { statusCode: 400, body: JSON.stringify({ error: initData.message || "Could not start payment." }) };
    }

    return {
      statusCode: 200,
      body: JSON.stringify({ authorization_url: initData.data.authorization_url, reference: initData.data.reference }),
    };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};

// NOTE: confirming the top-up as 'success' and crediting wallet.balance_kobo
// happens in a separate paystack-webhook.js function (needed next), which
// Paystack calls automatically once payment completes. Don't mark it
// success from the frontend, since that could be faked by a malicious
// client, always trust the webhook, not the browser.
