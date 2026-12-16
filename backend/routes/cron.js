const express = require('express');
const { AppError } = require('../middleware/errors');
const { cronAuthorised, runBirthdayCampaign } = require('../services/birthdays');

const router = express.Router();

// The daily birthday check, called by a scheduler (a Vercel cron job calls it with GET every morning).
// Protected by CRON_SECRET: the caller sends "Authorization: Bearer <CRON_SECRET>". A visitor cannot run it.
async function birthdays(req, res) {
  if (!cronAuthorised(req.headers.authorization)) throw new AppError(401, 'Not allowed');
  res.json({ report: await runBirthdayCampaign() });
}
router.get('/birthdays', birthdays);
router.post('/birthdays', birthdays);

module.exports = router;
