/**
 * routes/geocode.js — Place of Birth Geocoding & Timezone Lookup
 */
const express = require('express');
const { z } = require('zod');
const { validateQuery } = require('../middleware/validate');
const { geocodeLimiter } = require('../middleware/rateLimits');
const { searchPlaces } = require('../services/geocoding');

const router = express.Router();

const SearchQuery = z.object({
  q: z.string().trim().min(2).max(120),
});

router.get('/search', geocodeLimiter, validateQuery(SearchQuery), async (req, res, next) => {
  try {
    const results = await searchPlaces(req.validatedQuery.q);
    return res.json({ results });
  } catch (err) {
    return next(err);
  }
});

module.exports = router;
