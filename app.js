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
    app.use('/uploads', async (req, res, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') return next();
      const rawKey = req.path.replace(/^\/+/, '');
      if (!rawKey || rawKey.includes('..')) return next();

      const uploadRoot = path.resolve(db.getUploadRootDir());
      const diskPath = path.resolve(uploadRoot, rawKey);
      const fs = require('fs');
      if (diskPath.startsWith(uploadRoot + path.sep) && fs.existsSync(diskPath) && fs.statSync(diskPath).isFile()) {
        return res.sendFile(rawKey, { root: uploadRoot }, err => {
          if (err && !res.headersSent) next();
        });
      }

      if (db.isPostgresActive()) {
        try {
          const uploaded = await db.getUpload(rawKey);
          if (uploaded && uploaded.data) {
            res.set({
              'Content-Type': uploaded.content_type || 'application/octet-stream',
              'X-Content-Type-Options': 'nosniff',
              'Cache-Control': 'public, max-age=31536000, immutable'
            });
            return res.send(uploaded.data);
          }
        } catch (err) {
          console.error('Upload lookup error:', err);
        }
      }
      next();
    });
    app.use(express.static(path.join(__dirname, 'public')));
  }

  if (apiMiddleware) {
    app.post(['/api/auth/forgot-password', '/api/auth/reset-password'], (req, res) => {
      res.status(403).json({ success: false, message: 'Contact an administrator to reset your password.' });
    });
    app.use('/api', apiMiddleware);
  }

  // Prevent stale browser/CDN caching on dynamic API responses and guarantee Postgres commit before returning writes
  app.use('/api', (req, res, next) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');

    if (apiMiddleware || req.method === 'GET' || req.method === 'HEAD' || !db.isPostgresActive()) {
      return next();
    }

    const origEnd = res.end;
    let flushed = false;
    res.end = function (...args) {
      if (flushed) return origEnd.apply(res, args);
      flushed = true;
      if (res.statusCode >= 500) {
        return origEnd.apply(res, args);
      }
      db.flush()
        .then(() => origEnd.apply(res, args))
        .catch(err => {
          console.error('Database persistence flush error:', err);
          res.end = origEnd;
          if (!res.headersSent) {
            res.statusCode = 500;
            res.setHeader('Content-Type', 'application/json; charset=utf-8');
            return origEnd.call(res, JSON.stringify({ success: false, message: 'Failed to persist changes to database.' }));
          }
          return origEnd.apply(res, args);
        });
      return res;
    };
    next();
  });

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
      storage_mode: db.isPostgresActive() ? 'postgresql' : (process.env.PRITHVI_DATA_DIR ? 'persistent-disk' : 'local-json'),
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
