const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./data/database');

function createApp({ apiMiddleware, uploadStore } = {}) {
  const app = express();
  app.locals.uploadStore = uploadStore;

  app.use(cors());
  app.use(express.json());
  app.use(express.urlencoded({ extended: true }));

  if (uploadStore) {
    app.use('/uploads', uploadStore.serve);
  } else {
    app.use(express.static(path.join(__dirname, 'public')));
  }

  if (apiMiddleware) {
    app.post(['/api/auth/forgot-password', '/api/auth/reset-password'], (req, res) => {
      res.status(403).json({ success: false, message: 'Contact an administrator to reset your password.' });
    });
    app.use('/api', apiMiddleware);
  }

  app.use('/api/public', require('./routes/public'));
  app.use('/api/auth', require('./routes/auth'));
  app.use('/api/waste', require('./routes/waste'));
  app.use('/api/rewards', require('./routes/rewards'));
  app.use('/api/xp', require('./routes/xp'));
  app.use('/api/school', require('./routes/school'));
  app.use('/api/student', require('./routes/student'));
  app.use('/api/parent', require('./routes/parent'));
  app.use('/api/admin', require('./routes/admin'));
  app.use('/api/analytics', require('./routes/analytics'));
  app.use('/api/notifications', require('./routes/notifications'));

  app.get('/api/system-status', (req, res) => {
    const settings = db.getSettings();
    res.json({
      status: 'online',
      version: '2.0.0',
      platform: 'Project Prithvi – Smart Waste & Pollution Control',
      demo_mode: settings.demo_mode !== false,
      environment: 'production-ready',
      active_authorities: db.getAll('authorities').length,
      timestamp: new Date().toISOString()
    });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ success: false, message: 'API route not found.' });
  });

  if (!uploadStore) {
    app.use((req, res, next) => {
      if (req.method === 'GET' && !req.path.startsWith('/uploads/')) {
        return res.sendFile(path.join(__dirname, 'public', 'index.html'));
      }
      next();
    });
  }

  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const code = err.cause?.code ?? err.code;
    console.error('Unhandled server error:', err.name, /^[A-Z0-9_]{2,30}$/.test(code) ? code : '');
    res.status(500).json({ success: false, message: 'Internal server error.' });
  });

  return app;
}

module.exports = createApp;
