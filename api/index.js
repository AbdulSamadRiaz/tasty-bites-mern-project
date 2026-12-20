require('dotenv').config();
const express = require('express');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Product, Order } = require('../server/models');
const { requireAuth } = require('../server/auth');
const { connectDB } = require('../server/db');

const DELIVERY_FEE = 2.49;
const ORDER_STATUSES = ['PENDING', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];

const app = express();
app.use(cors());
app.use(express.json());

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Ensure DB is connected before handling /api routes
app.use(async (_req, res, next) => {
  try {
    if (!process.env.JWT_SECRET) {
      return res.status(500).json({ error: 'Missing JWT_SECRET' });
    }
    if (!process.env.MONGO_URI) {
      return res.status(500).json({ error: 'Missing MONGO_URI' });
    }
    await connectDB(process.env.MONGO_URI);
    next();
  } catch (err) {
    next(err);
  }
});

// Reuse your existing routes here (/api/health, /api/auth/*, /api/products, /api/orders...)
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, dbState: 1 });
});

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

module.exports = app;