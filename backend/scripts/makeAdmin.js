/**
 * scripts/makeAdmin.js — Promote or demote a Velora Astrology user to admin.
 *
 * Usage:
 *   node scripts/makeAdmin.js admin@example.com
 *   node scripts/makeAdmin.js user@example.com --revoke
 */
const env = require('../src/config/env');
const { connectDB, disconnectDB } = require('../src/config/db');
const User = require('../src/models/User');

async function run() {
  const email = String(process.argv[2] || '').trim().toLowerCase();
  const revoke = process.argv.includes('--revoke');
  if (!email || !email.includes('@')) {
    console.error('Usage: node scripts/makeAdmin.js <email> [--revoke]');
    process.exit(1);
  }
  await connectDB(env.MONGODB_URI);
  const role = revoke ? 'user' : 'admin';
  const user = await User.findOneAndUpdate(
    { email },
    { $set: { role }, $inc: { tokenVersion: 1 } },
    { new: true }
  ).select('name email phone role emailVerified phoneVerified');
  if (!user) {
    console.error(`No user found with email: ${email}`);
    await disconnectDB();
    process.exit(1);
  }
  console.log(`Updated ${user.email} (${user.name}) -> role=${user.role}`);
  await disconnectDB();
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
