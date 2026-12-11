const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const releaseRoutes = require('./routes/releaseRoutes');
const { notFoundHandler, errorHandler } = require('./middleware/errorHandler');

const app = express();

app.use(
  cors({
    origin: process.env.CLIENT_URL || 'http://localhost:5173',
  })
);

app.use(express.json({ limit: '1mb' }));

app.get('/api/health', (req, res) => {
  res.status(200).json({
    success: true,
    status: 'ok',
    service: 'DeployGuard API',
    database: {
      connected: mongoose.connection.readyState === 1,
      name: mongoose.connection.name || null,
      host: mongoose.connection.host || null,
    },
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/releases', releaseRoutes);

app.use(notFoundHandler);
app.use(errorHandler);

module.exports = app;
