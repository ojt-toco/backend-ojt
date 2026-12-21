require('dotenv').config();
const { createApp } = require('./app-server');

const port = Number(process.env.PORT) || 3000;
const app = createApp();
const server = app.listen(port, () => {
  console.log(`OJT API berjalan di http://localhost:${port}`);
});

function shutdown() {
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);