const express = require('express');
const db = require('../data/database');
const { requireAuth } = require('../middleware/auth');

const router = express.Router();

// GET /api/notifications
router.get('/', requireAuth, (req, res) => {
  const userNotifs = db.filter('notifications', n => n.user_id === req.user.id || n.user_id === 'all');
  userNotifs.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
  const unreadCount = userNotifs.filter(n => !n.read).length;

  return res.json({
    success: true,
    notifications: userNotifs,
    unread_count: unreadCount
  });
});

// POST /api/notifications/:id/read
router.post('/:id/read', requireAuth, (req, res) => {
  const notif = db.getById('notifications', req.params.id);
  if (!notif || notif.user_id !== req.user.id) {
    return res.status(404).json({ success: false, message: 'Notification not found.' });
  }

  const updated = db.update('notifications', notif.id, { read: true });
  return res.json({ success: true, notification: updated });
});

// POST /api/notifications/read-all
router.post('/read-all', requireAuth, (req, res) => {
  const userNotifs = db.filter('notifications', n => n.user_id === req.user.id);
  userNotifs.forEach(n => {
    db.update('notifications', n.id, { read: true });
  });

  return res.json({ success: true, message: 'All notifications marked as read.' });
});

module.exports = router;
