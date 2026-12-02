const createApp = require('./app');
const db = require('./data/database');

const app = createApp();
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  db.initAsync()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`===================================================`);
        console.log(`🌍 PROJECT PRITHVI SERVER RUNNING ON PORT ${PORT}`);
        console.log(`🌐 Dashboard URL: http://localhost:${PORT}`);
        console.log(`===================================================`);
      });
    })
    .catch(err => {
      console.error('Fatal database initialization error:', err);
      process.exit(1);
    });
} else {
  db.init();
}

module.exports = app;
