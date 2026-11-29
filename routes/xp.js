const express = require('express');
const db = require('../data/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/xp/history
router.get('/history', requireAuth, (req, res) => {
  const user = db.getById('users', req.user.id);
  const xpTransactions = db.filter('xp_transactions', t => t.user_id === req.user.id);
  xpTransactions.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

  const totalXp = user ? user.xp || 0 : 0;
  const levelInfo = db.getXpLevel(totalXp);

  return res.json({
    success: true,
    total_xp: totalXp,
    level_info: levelInfo,
    transactions: xpTransactions
  });
});

// GET /api/xp/levels
router.get('/levels', (req, res) => {
  return res.json({
    success: true,
    levels: [
      { name: 'New Contributor', min: 0, max: 49, badge: 'NEW_CONTRIBUTOR', color: '#64748b', perks: 'Basic waste submission, community access' },
      { name: 'Active Contributor', min: 50, max: 149, badge: 'ACTIVE_CONTRIBUTOR', color: '#d97706', perks: 'Priority collection booking, higher store limits' },
      { name: 'Trusted Contributor', min: 150, max: 299, badge: 'TRUSTED_CONTRIBUTOR', color: '#2563eb', perks: 'Fast-track verification badge, early store drop access' },
      { name: 'Eco Champion', min: 300, max: null, badge: 'ECO_CHAMPION', color: '#16a34a', perks: 'Platform Ambassador status, school mentorship rights' }
    ]
  });
});

// GET /api/xp/leaderboard
router.get('/leaderboard', (req, res) => {
  const { filter = 'all_time' } = req.query; // 'weekly', 'monthly', 'all_time'

  const allCitizens = db.filter('users', u => u.role === 'citizen' && u.status !== 'suspended');
  const allVerifiedRequests = db.filter('requests', r => r.status === 'Verified');

  // Filter requests based on timeframe if needed
  const now = new Date();
  let filteredRequests = allVerifiedRequests;
  if (filter === 'weekly') {
    const oneWeekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);
    filteredRequests = allVerifiedRequests.filter(r => new Date(r.updated_at || r.created_at) >= oneWeekAgo);
  } else if (filter === 'monthly') {
    const oneMonthAgo = new Date(now.getTime() - 30 * 24 * 60 * 60 * 1000);
    filteredRequests = allVerifiedRequests.filter(r => new Date(r.updated_at || r.created_at) >= oneMonthAgo);
  }

  // Calculate metrics per user
  const leaderboard = allCitizens.map(user => {
    const userReqs = filteredRequests.filter(r => r.user_id === user.id);
    const verifiedCount = userReqs.length;
    const totalKg = userReqs.reduce((sum, r) => sum + (r.verified_qty || 0), 0);
    const xpInfo = db.getXpLevel(user.xp || 0);

    // Privacy-compliant public name: mask last name or format cleanly
    const names = (user.full_name || 'Contributor').trim().split(' ');
    const publicName = names.length > 1 ? `${names[0]} ${names[names.length - 1][0]}.` : names[0];

    return {
      user_id: user.id.slice(0, 8),
      public_name: publicName,
      city: user.city || 'Indore',
      xp: user.xp || 0,
      level_name: xpInfo.level,
      level_badge: xpInfo.badge,
      verified_collections: verifiedCount,
      total_waste_kg: Math.round(totalKg * 10) / 10
    };
  });

  // Sort by XP descending, then by total_waste_kg
  leaderboard.sort((a, b) => {
    if (b.xp !== a.xp) return b.xp - a.xp;
    return b.total_waste_kg - a.total_waste_kg;
  });

  // Add ranking
  const ranked = leaderboard.map((item, idx) => ({
    rank: idx + 1,
    ...item
  }));

  return res.json({
    success: true,
    filter,
    leaderboard: ranked
  });
});

module.exports = router;
