require('dotenv').config();
const express = require('express');
const mongoose = require('mongoose');
const cors = require('cors');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { User, Product, Order } = require('./models');
const { requireAuth } = require('./auth');

if (!process.env.JWT_SECRET) {
  console.error('Missing JWT_SECRET in environment');
  process.exit(1);
}

const DELIVERY_FEE = 2.49;
const ORDER_STATUSES = ['PENDING', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED', 'CANCELLED'];

const app = express();
app.use(cors());
app.use(express.json());

const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, dbState: mongoose.connection.readyState });
});

// Auth
app.post(
  '/api/auth/register',
  asyncHandler(async (req, res) => {
    const { name, email, password } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ error: 'All fields required' });
    }

    const normalizedEmail = String(email).toLowerCase().trim();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(409).json({ error: 'Email already in use' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    const user = await User.create({
      name: String(name).trim(),
      email: normalizedEmail,
      password: hash,
    });

    const token = jwt.sign(
      { id: user._id, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.status(201).json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  })
);

app.post(
  '/api/auth/login',
  asyncHandler(async (req, res) => {
    const { email, password } = req.body || {};
    const normalizedEmail = String(email || '').toLowerCase().trim();
    const user = await User.findOne({ email: normalizedEmail });

    if (!user || !(await bcrypt.compare(String(password || ''), user.password))) {
      return res.status(401).json({ error: 'Invalid credentials' });
    }

    const token = jwt.sign(
      { id: user._id, name: user.name },
      process.env.JWT_SECRET,
      { expiresIn: '7d' }
    );

    res.json({
      token,
      user: { id: user._id, name: user.name, email: user.email },
    });
  })
);

// Menu
app.get(
  '/api/products',
  asyncHandler(async (_req, res) => {
    const products = await Product.find().sort({ name: 1 });
    res.json(products);
  })
);

// Orders
app.post(
  '/api/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { address, items } = req.body || {};
    if (!address || !String(address).trim() || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ error: 'Address and items required' });
    }

    const catalog = await Product.find({
      name: { $in: items.map((i) => i.name) },
    });
    const priceByName = new Map(catalog.map((p) => [p.name, Number(p.price)]));

    const normalizedItems = [];
    for (const item of items) {
      const qty = Number(item.qty);
      const catalogPrice = priceByName.get(item.name);
      const price = catalogPrice !== undefined ? catalogPrice : Number(item.price);

      if (!item.name || !Number.isFinite(qty) || qty <= 0 || !Number.isFinite(price) || price < 0) {
        return res.status(400).json({ error: `Invalid item: ${item.name || 'unknown'}` });
      }
      normalizedItems.push({ name: item.name, price, qty });
    }

    const subtotal = Number(
      normalizedItems.reduce((sum, i) => sum + i.price * i.qty, 0).toFixed(2)
    );
    const deliveryFee = DELIVERY_FEE;
    const total = Number((subtotal + deliveryFee).toFixed(2));

    const order = await Order.create({
      userId: req.user.id,
      address: String(address).trim(),
      items: normalizedItems,
      subtotal,
      deliveryFee,
      total,
      status: 'PENDING',
    });

    res.status(201).json(order);
  })
);

app.get(
  '/api/orders',
  requireAuth,
  asyncHandler(async (req, res) => {
    const orders = await Order.find({ userId: req.user.id }).sort({ createdAt: -1 });
    res.json(orders);
  })
);

app.patch(
  '/api/orders/:id/status',
  requireAuth,
  asyncHandler(async (req, res) => {
    const { status } = req.body || {};
    if (!ORDER_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid order status' });
    }

    const order = await Order.findOne({ _id: req.params.id, userId: req.user.id });
    if (!order) {
      return res.status(404).json({ error: 'Order not found' });
    }

    if (order.status === 'DELIVERED' || order.status === 'CANCELLED') {
      return res.status(409).json({ error: `Cannot update a ${order.status.toLowerCase()} order` });
    }

    if (status === 'CANCELLED' && order.status !== 'PENDING') {
      return res.status(409).json({ error: 'Only pending orders can be cancelled' });
    }

    order.status = status;
    await order.save();
    res.json(order);
  })
);

// Centralized error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(err.status || 500).json({ error: err.message || 'Internal server error' });
});

async function seedMenu() {
  if ((await Product.countDocuments()) === 0) {
    await Product.insertMany([
      { name: 'Margherita Pizza', category: 'Pizza', price: 12.99 },
      { name: 'Crispy Chicken Burger', category: 'Burgers', price: 10.49 },
      { name: 'Truffle Fries', category: 'Sides', price: 5.99 },
    ]);
  }
}

mongoose
  .connect(process.env.MONGO_URI)
  .then(async () => {
    await seedMenu();
    const port = process.env.PORT || 5000;
    app.listen(port, () => console.log(`API running on http://localhost:${port}`));
  })
  .catch((err) => {
    console.error('MongoDB connection failed:', err.message);
    process.exit(1);
  });