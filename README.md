# Tasty Bites — MERN Food Delivery App

A Foodpanda-inspired full-stack food delivery web application built with **React (Vite)**, **Express.js**, **MongoDB**, and **Node.js**. It features stateless JWT authentication, category/search menu filtering, a sticky shopping basket, server-calculated order totals with delivery fees, and an order status tracker.

## Features

- **Foodpanda-inspired UI**: Sticky header, magenta brand styling (`#D70F64`), responsive dish cards, category pills, live search, and a sticky desktop basket drawer.
- **Authentication**: User registration and login with `bcryptjs` password hashing and 7-day JWT bearer tokens.
- **Menu & Seeding**: Automatic initial menu seeding (`Margherita Pizza`, `Crispy Chicken Burger`, `Truffle Fries`) on first MongoDB connection.
- **Cart & Checkout**: Quantity steppers, live subtotal + delivery fee calculation, and persisted delivery addresses.
- **Order Lifecycle & Tracking**: Server-side price lookup and order creation (`POST /api/orders`), user order history (`GET /api/orders`), and status progression (`PATCH /api/orders/:id/status`) across `PENDING`, `PREPARING`, `OUT_FOR_DELIVERY`, `DELIVERED`, and `CANCELLED`.
- **Health Check**: `GET /api/health` endpoint reporting API status and Mongoose connection state.

## Tech Stack

- **Frontend**: React, Vite, CSS (`client/src/App.jsx`, `client/src/App.css`)
- **Backend**: Node.js, Express.js, Mongoose, `cors`, `dotenv`, `bcryptjs`, `jsonwebtoken`
- **Database**: MongoDB

## Project Structure

```text
tasty-bites-mern/
├── .gitignore
├── README.md
├── client/
│   ├── package.json
│   └── src/
│       ├── App.jsx
│       └── App.css
└── server/
    ├── server.js
    ├── models.js
    ├── auth.js
    └── .env
