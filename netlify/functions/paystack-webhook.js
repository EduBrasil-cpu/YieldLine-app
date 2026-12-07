// Netlify Function: paystack-webhook
// File path in your repo: netlify/functions/paystack-webhook.js
//
// After deploying, register this URL in your Paystack dashboard:
// Settings -> API Keys & Webhooks -> Webhook URL:
//   https://YOUR-SITE-NAME.netlify.app/.netlify/functions/paystack-webhook
//
// This is how top-ups actually get confirmed. Paystack calls this URL
// automatically whenever a payment completes, we verify the signature so
// no one can fake a "successful payment" call, then credit the wallet.

const crypto = require("crypto");
const { createClient } = require("@supabase/supabase-js");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: "Method not allowed" };
  }

  // Verify this request genuinely came from Paystack, not an attacker
  // pretending a payment succeeded.
  const hash = crypto
    .createHmac("sha512", process.env.PAYSTACK_SECRET_KEY)
    .update(event.body)
    .digest("hex");

  if (hash !== event.headers["x-paystack-signature"]) {
    return { statusCode: 401, body: "Invalid signature" };
  }

  const payload = JSON.parse(event.body);

  if (payload.event === "charge.success") {
    const { reference, amount, metadata } = payload.data;
    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    // Mark the transaction as successful
    const { data: txRow } = await supabase
      .from("transactions")
      .update({ status: "success", provider_reference: reference, completed_at: new Date().toISOString() })
      .eq("id", reference)
      .select()
      .single();

    if (txRow) {
      // Credit the wallet balance now that money has actually arrived
      const { data: wallet } = await supabase.from("wallets").select("*").eq("id", txRow.wallet_id).single();
      if (wallet) {
        await supabase
          .from("wallets")
          .update({
            balance_kobo: wallet.balance_kobo + amount,
            status: "active", // first successful top-up activates the wallet
            updated_at: new Date().toISOString(),
          })
          .eq("id", wallet.id);
      }
    }
  }

  return { statusCode: 200, body: "OK" };
};
