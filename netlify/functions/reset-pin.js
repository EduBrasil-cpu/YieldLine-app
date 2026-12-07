// Netlify Function: reset-pin
// File path in your repo: netlify/functions/reset-pin.js
//
// Traders sign up with phone + PIN only (no real email, so Supabase's
// standard email-based password reset doesn't work here). This function
// verifies a security question answer instead, then resets the PIN
// using Supabase's admin API. bcrypt compares the answer server-side so
// the hash is never exposed to the frontend.
//
// Environment variables needed (Netlify dashboard):
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY — same as other functions
//
// Also requires the 'bcryptjs' npm package: add it to package.json
// dependencies (run `npm install bcryptjs` in your project, or add
// "bcryptjs": "^2.4.3" to package.json manually before deploying).

const { createClient } = require("@supabase/supabase-js");
const bcrypt = require("bcryptjs");

exports.handler = async (event) => {
  if (event.httpMethod !== "POST") {
    return { statusCode: 405, body: JSON.stringify({ error: "Method not allowed" }) };
  }

  try {
    const { phone, security_answer, new_pin } = JSON.parse(event.body);

    if (!phone || !security_answer || !new_pin) {
      return { statusCode: 400, body: JSON.stringify({ error: "Missing required fields." }) };
    }
    if (!/^\d{4,6}$/.test(new_pin)) {
      return { statusCode: 400, body: JSON.stringify({ error: "PIN must be 4 to 6 digits." }) };
    }

    const supabase = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY);

    const { data: profile } = await supabase
      .from("profiles")
      .select("id, user_id, security_answer_hash")
      .eq("phone", phone)
      .maybeSingle();

    if (!profile || !profile.security_answer_hash) {
      return { statusCode: 404, body: JSON.stringify({ error: "No account found, or security question not set up." }) };
    }

    const matches = await bcrypt.compare(security_answer.trim().toLowerCase(), profile.security_answer_hash);
    if (!matches) {
      return { statusCode: 403, body: JSON.stringify({ error: "That answer doesn't match. Try again." }) };
    }

    // IMPORTANT: Auth.jsx wraps the raw PIN as `pin-${pin}` before using
    // it as the Supabase password (see pinToPassword in Auth.jsx). This
    // must match exactly, or a reset PIN won't log the trader back in.
    const { error: updateError } = await supabase.auth.admin.updateUserById(profile.user_id, {
      password: `pin-${new_pin}`,
    });

    if (updateError) {
      return { statusCode: 500, body: JSON.stringify({ error: "Could not reset PIN. Please try again." }) };
    }

    return { statusCode: 200, body: JSON.stringify({ success: true }) };
  } catch (err) {
    return { statusCode: 500, body: JSON.stringify({ error: err.message || "Unexpected error." }) };
  }
};
