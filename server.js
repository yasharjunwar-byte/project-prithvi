const express = require('express');
const cors = require('cors');
const path = require('path');
const db = require('./data/database');

// Initialize database
db.init();

const app = express();
const PORT = process.env.PORT || 5000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend assets
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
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

// Demonstration info endpoint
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

// Single Page Application Fallback for direct links
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api/') && !req.path.startsWith('/uploads/')) {
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  }
  next();
});

// Error handling middleware
app.use((err, req, res, next) => {
  console.error('Unhandled Server Error:', err);
  res.status(500).json({
    success: false,
    message: err.message || 'Internal Server Error'
  });
});

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`🌍 PROJECT PRITHVI SERVER RUNNING ON PORT ${PORT}`);
    console.log(`🌐 Dashboard URL: http://localhost:${PORT}`);
    console.log(`===================================================`);
  });
}

module.exports = app;
