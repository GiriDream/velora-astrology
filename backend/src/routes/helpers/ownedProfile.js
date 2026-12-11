/**
 * routes/helpers/ownedProfile.js: loads a profile only if it belongs to the signed-in user (IDOR-safe).
 */
const KundliProfile = require('../../models/KundliProfile');
const { execQuery } = require('../../utils/mongooseLean');

async function loadOwnedProfile(req, projection = null) {
  const profile = await execQuery(
    KundliProfile.findOne({ _id: req.params.profileId, userId: req.user.id }),
    { select: projection, lean: true }
  );
  if (!profile) return null;
  return typeof profile.toObject === 'function' ? profile.toObject() : profile;
}

module.exports = { loadOwnedProfile };
