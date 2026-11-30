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

const PIXEL_ID = process.env.PIXEL_ID || '1296884389245400';
const ACCESS_TOKEN = process.env.ACCESS_TOKEN;

function hashData(val) {
  if (!val) return undefined;
  const clean = String(val).trim().toLowerCase();
  return clean ? crypto.createHash('sha256').update(clean).digest('hex') : undefined;
}

app.post('/meta-capi', async (req, res) => {
  try {
    const {
      event_name,
      event_time,
      event_id,
      event_source_url,
      custom_data = {},
      user_data = {}
    } = req.body;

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

    const response = await fetch(
      `https://graph.facebook.com/v21.0/${PIXEL_ID}/events?access_token=${encodeURIComponent(ACCESS_TOKEN)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          data: [
            {
              event_name,
              event_time: event_time || Math.floor(Date.now() / 1000),
              event_id,
              event_source_url,
              action_source: 'website',
              user_data: formattedUserData,
              custom_data
            }
          ]
        })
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
