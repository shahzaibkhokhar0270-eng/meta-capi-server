const express = require('express');
const crypto = require('crypto');
const app = express();

app.use(express.json());

app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Content-Type');
  if (req.method === 'OPTIONS') return res.sendStatus(200);
  next();
});

const PIXEL_ID = process.env.PIXEL_ID || '4522300418015790';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;

function hashData(val) {
  if (!val) return undefined;
  const clean = String(val).trim().toLowerCase();
  return clean ? crypto.createHash('sha256').update(clean).digest('hex') : undefined;
}

// Sirf allowed custom_data fields rakhta hai (no content_name, no content_category)
function sanitizeCustomData(raw = {}) {
  const clean = {};

  if (Array.isArray(raw.content_ids) && raw.content_ids.length) {
    clean.content_ids = raw.content_ids.map(String);
    clean.content_type = raw.content_type || 'product';
  }
  if (raw.value !== undefined && raw.value !== null && raw.value !== '') {
    clean.value = Number(raw.value);
  }
  if (raw.currency) {
    clean.currency = String(raw.currency).toUpperCase();
  }
  if (raw.num_items !== undefined && raw.num_items !== null && raw.num_items !== '') {
    clean.num_items = Number(raw.num_items);
  }

  return clean;
}

app.post('/meta-capi', async (req, res) => {
  try {
    const {
      event,
      event_name,
      event_time,
      event_id,
      event_source_url,
      custom_data = {},
      user_data = {}
    } = req.body;

    // Exact event.id match (agar event object aaye to event.id, warna event_id)
    const finalEventId = (event && event.id) ? String(event.id) : (event_id ? String(event_id) : undefined);

    if (!event_name) {
      return res.status(400).json({ error: 'event_name is required' });
    }

    const ip =
      (req.headers['x-forwarded-for'] || '').split(',')[0].trim() ||
      req.socket.remoteAddress;

    const formattedUserData = {
      em: user_data.em ? [hashData(user_data.em)] : undefined,
      ph: user_data.ph ? [hashData(user_data.ph)] : undefined,
      fn: user_data.fn ? [hashData(user_data.fn)] : undefined,
      ln: user_data.ln ? [hashData(user_data.ln)] : undefined,
      ct: user_data.ct ? [hashData(user_data.ct)] : undefined,
      st: user_data.st ? [hashData(user_data.st)] : undefined,
      zp: user_data.zp ? [hashData(user_data.zp)] : undefined,
      country: user_data.country ? [hashData(user_data.country)] : undefined,
      external_id: user_data.external_id ? [hashData(user_data.external_id)] : undefined,
      client_ip_address: ip,
      client_user_agent: user_data.client_user_agent || req.headers['user-agent']
    };

    Object.keys(formattedUserData).forEach((key) => {
      if (formattedUserData[key] === undefined) delete formattedUserData[key];
    });

    const eventPayload = {
      event_name,
      event_time: event_time || Math.floor(Date.now() / 1000),
      ...(finalEventId ? { event_id: finalEventId } : {}),
      ...(event_source_url ? { event_source_url } : {}),
      action_source: 'website',
      user_data: formattedUserData,
      custom_data: sanitizeCustomData(custom_data)
    };

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(ACCESS_TOKEN)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ data: [eventPayload] })
      }
    );

    const data = await response.json();
    res.status(response.ok ? 200 : 500).json(data);
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Server running on port ${PORT}`));
