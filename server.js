const createApp = require('./app');
const db = require('./data/database');

db.init();

const app = createApp();
const PORT = process.env.PORT || 5000;

if (require.main === module) {
  app.listen(PORT, () => {
    console.log(`===================================================`);
    console.log(`🌍 PROJECT PRITHVI SERVER RUNNING ON PORT ${PORT}`);
    console.log(`🌐 Dashboard URL: http://localhost:${PORT}`);
    console.log(`===================================================`);
  });
}

module.exports = app;
