/**
 * routes/public.js - Project Prithvi Public Information & Content API
 * Read-only endpoints for landing page, founder portfolio, gallery, and live metrics.
 */
const express = require('express');
const db = require('../data/database');

const router = express.Router();

// GET /api/public/site-content
router.get('/site-content', (req, res) => {
  try {
    const content = db.getSiteContent();
    return res.json({ success: true, content });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve site content.' });
  }
});

// GET /api/public/founders
router.get('/founders', (req, res) => {
  try {
    const founders = db.getAll('founder_profiles') || [];
    founders.sort((a, b) => (a.order || 0) - (b.order || 0));
    return res.json({ success: true, founders });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve founder profiles.' });
  }
});

// GET /api/public/gallery
router.get('/gallery', (req, res) => {
  try {
    let gallery = db.getAll('gallery') || [];
    // Only return published items for public view
    gallery = gallery.filter(item => item.published !== false);

    if (req.query.category && req.query.category !== 'all') {
      const cat = req.query.category.toLowerCase().trim();
      gallery = gallery.filter(item => (item.category || '').toLowerCase() === cat);
    }

    gallery.sort((a, b) => (a.order || 0) - (b.order || 0) || new Date(b.created_at) - new Date(a.created_at));
    return res.json({ success: true, gallery, count: gallery.length });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve gallery photographs.' });
  }
});

// GET /api/public/milestones (Project History Timeline)
router.get('/milestones', (req, res) => {
  try {
    let milestones = db.getAll('milestones') || [];
    milestones = milestones.filter(m => m.published !== false);
    milestones.sort((a, b) => new Date(a.date || a.created_at) - new Date(b.date || b.created_at));
    return res.json({ success: true, milestones, count: milestones.length });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve project timeline.' });
  }
});

// GET /api/public/achievements (Achievements & Certifications)
router.get('/achievements', (req, res) => {
  try {
    let achievements = db.getAll('achievements') || [];
    achievements = achievements.filter(a => a.published !== false);
    achievements.sort((a, b) => (a.order || 0) - (b.order || 0) || new Date(b.date || b.created_at) - new Date(a.date || a.created_at));
    return res.json({ success: true, achievements, count: achievements.length });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve achievements.' });
  }
});

// GET /api/public/stats (Dynamically computed from genuine database records)
router.get('/stats', (req, res) => {
  try {
    const requests = db.getAll('requests') || [];
    const verifiedReqs = requests.filter(r => r.status === 'Verified');
    const totalVerifiedKg = verifiedReqs.reduce((sum, r) => sum + (Number(r.verified_qty) || 0), 0);
    const users = db.getAll('users') || [];
    const authorities = db.getAll('authorities') || [];
    const activities = db.getAll('student_activities') || [];
    const verifiedActivities = activities.filter(a => a.status === 'verified_by_teacher');

    const stats = {
      total_waste_kg: Math.round(totalVerifiedKg * 10) / 10,
      verified_submissions_count: verifiedReqs.length,
      total_citizens_registered: users.filter(u => u.role === 'citizen').length,
      total_students_participating: users.filter(u => u.role === 'student').length,
      authorized_partners_count: authorities.filter(a => a.status === 'approved').length,
      verified_environmental_activities: verifiedActivities.length
    };

    return res.json({ success: true, stats });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to compute public statistics.' });
  }
});

module.exports = router;
