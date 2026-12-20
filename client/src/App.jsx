import { useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:5000/api'
const TOKEN_KEY = 'tasty_bites_token'
const USER_KEY = 'tasty_bites_user'

const CATEGORY_META = {
  Pizza: { tag: 'Wood-fired', accent: '#FFF1F6' },
  Burgers: { tag: 'Best seller', accent: '#FFF6EB' },
  Sides: { tag: 'Crispy', accent: '#EEF9F3' },
}

const ORDER_STEPS = ['PENDING', 'PREPARING', 'OUT_FOR_DELIVERY', 'DELIVERED']

function formatMoney(value) {
  return `$${Number(value || 0).toFixed(2)}`
}

function nextStatus(current) {
  const idx = ORDER_STEPS.indexOf(current)
  if (idx === -1 || idx >= ORDER_STEPS.length - 1) return null
  return ORDER_STEPS[idx + 1]
}

export default function App() {
  const [token, setToken] = useState(() => localStorage.getItem(TOKEN_KEY) || '')
  const [user, setUser] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem(USER_KEY) || 'null')
    } catch {
      return null
    }
  })

  const [authOpen, setAuthOpen] = useState(false)
  const [authMode, setAuthMode] = useState('login')
  const [authForm, setAuthForm] = useState({
    name: '',
    email: 'demo@tastybites.app',
    password: 'password123',
  })
  const [authLoading, setAuthLoading] = useState(false)

  const [products, setProducts] = useState([])
  const [productsLoading, setProductsLoading] = useState(true)
  const [activeCategory, setActiveCategory] = useState('All')
  const [searchQuery, setSearchQuery] = useState('')

  const [cart, setCart] = useState([])
  const [address, setAddress] = useState('123 Main St')
  const [placingOrder, setPlacingOrder] = useState(false)

  const [orders, setOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [activeTab, setActiveTab] = useState('menu') // 'menu' | 'orders'

  const [statusMessage, setStatusMessage] = useState('')
  const [errorMessage, setErrorMessage] = useState('')

  const authHeaders = useMemo(
    () => (token ? { Authorization: `Bearer ${token}` } : {}),
    [token]
  )

  const categories = useMemo(() => {
    const set = new Set(products.map((p) => p.category).filter(Boolean))
    return ['All', ...Array.from(set)]
  }, [products])

  const filteredProducts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return products.filter((p) => {
      const matchesCat = activeCategory === 'All' || p.category === activeCategory
      const matchesQuery =
        !q ||
        p.name.toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      return matchesCat && matchesQuery
    })
  }, [products, activeCategory, searchQuery])

  const cartCount = useMemo(
    () => cart.reduce((sum, item) => sum + item.qty, 0),
    [cart]
  )

  const subtotal = useMemo(
    () => cart.reduce((sum, item) => sum + Number(item.price) * item.qty, 0),
    [cart]
  )
  const deliveryFee = cart.length > 0 ? 2.49 : 0
  const grandTotal = subtotal + deliveryFee

  useEffect(() => {
    let active = true
    async function loadProducts() {
      setProductsLoading(true)
      try {
        const res = await fetch(`${API_BASE}/products`)
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to load menu')
        if (active) setProducts(Array.isArray(data) ? data : [])
      } catch (err) {
        if (active) setErrorMessage(err.message)
      } finally {
        if (active) setProductsLoading(false)
      }
    }
    loadProducts()
    return () => {
      active = false
    }
  }, [])

  useEffect(() => {
    if (!token) {
      setOrders([])
      return
    }
    let active = true
    async function loadOrders() {
      setOrdersLoading(true)
      try {
        const res = await fetch(`${API_BASE}/orders`, { headers: authHeaders })
        const data = await res.json()
        if (!res.ok) throw new Error(data.error || data.message || 'Failed to load orders')
        if (active) setOrders(Array.isArray(data) ? data : [])
      } catch (err) {
        if (active) setErrorMessage(err.message)
      } finally {
        if (active) setOrdersLoading(false)
      }
    }
    loadOrders()
    return () => {
      active = false
    }
  }, [token, authHeaders])

  function saveSession(nextToken, nextUser) {
    setToken(nextToken)
    setUser(nextUser)
    if (nextToken) localStorage.setItem(TOKEN_KEY, nextToken)
    else localStorage.removeItem(TOKEN_KEY)
    if (nextUser) localStorage.setItem(USER_KEY, JSON.stringify(nextUser))
    else localStorage.removeItem(USER_KEY)
  }

  async function submitAuth(payload, mode = authMode) {
    setAuthLoading(true)
    setErrorMessage('')
    setStatusMessage('')
    try {
      const endpoint = mode === 'register' ? '/auth/register' : '/auth/login'
      const res = await fetch(`${API_BASE}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      const data = await res.json()
      if (!res.ok || !data.token) {
        throw new Error(data.error || data.message || 'Authentication failed')
      }
      saveSession(data.token, data.user || { email: payload.email })
      setAuthOpen(false)
      setStatusMessage(
        mode === 'register' ? 'Account created. Welcome to Tasty Bites!' : 'Signed in.'
      )
    } catch (err) {
      setErrorMessage(err.message)
    } finally {
      setAuthLoading(false)
    }
  }

  function handleAuthSubmit(e) {
    e.preventDefault()
    const payload =
      authMode === 'register'
        ? authForm
        : { email: authForm.email, password: authForm.password }
    submitAuth(payload, authMode)
  }

  function handleLogout() {
    saveSession('', null)
    setCart([])
    setOrders([])
    setActiveTab('menu')
    setStatusMessage('Signed out.')
  }

  function addToCart(product) {
    const id = product._id || product.name
    setCart((prev) => {
      const existing = prev.find((item) => item.id === id)
      if (existing) {
        return prev.map((item) =>
          item.id === id ? { ...item, qty: item.qty + 1 } : item
        )
      }
      return [
        ...prev,
        { id, name: product.name, price: Number(product.price), qty: 1 },
      ]
    })
  }

  function updateQty(id, delta) {
    setCart((prev) =>
      prev
        .map((item) => (item.id === id ? { ...item, qty: item.qty + delta } : item))
        .filter((item) => item.qty > 0)
    )
  }

  async function handlePlaceOrder(e) {
    e.preventDefault()
    setErrorMessage('')
    setStatusMessage('')

    if (!token) {
      setAuthOpen(true)
      setErrorMessage('Sign in first to place your order.')
      return
    }
    if (cart.length === 0) {
      setErrorMessage('Add at least one item to your basket.')
      return
    }
    if (!address.trim()) {
      setErrorMessage('Enter a delivery address.')
      return
    }

    setPlacingOrder(true)
    try {
      const res = await fetch(`${API_BASE}/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({
          address: address.trim(),
          items: cart.map(({ name, price, qty }) => ({ name, price, qty })),
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || data.message || 'Order failed')

      setOrders((prev) => [data, ...prev])
      setCart([])
      setActiveTab('orders')
      setStatusMessage(`Order placed (${data.status || 'PENDING'}).`)
    } catch (err) {
      setErrorMessage(err.message)
    } finally {
      setPlacingOrder(false)
    }
  }

  async function handleUpdateOrderStatus(orderId, status) {
    setErrorMessage('')
    setStatusMessage('')
    try {
      const res = await fetch(`${API_BASE}/orders/${orderId}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          ...authHeaders,
        },
        body: JSON.stringify({ status }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to update status')

      setOrders((prev) => prev.map((o) => (o._id === orderId ? data : o)))
      setStatusMessage(`Order updated to ${data.status}.`)
    } catch (err) {
      setErrorMessage(err.message)
    }
  }

  return (
    <div className="fp-page">
      <header className="fp-header">
        <div className="fp-header-inner">
          <div className="fp-brand-group">
            <button
              type="button"
              className="fp-brand"
              onClick={() => setActiveTab('menu')}
            >
              <span className="fp-logo-dot" aria-hidden="true" />
              tastybites
            </button>
            <div className="fp-address-pill" title="Delivery address">
              <span>Deliver to</span>
              <strong>{address || 'Add address'}</strong>
            </div>
          </div>

          <nav className="fp-nav">
            <button
              type="button"
              className={`fp-link-btn ${activeTab === 'menu' ? 'active' : ''}`}
              onClick={() => setActiveTab('menu')}
            >
              Menu
            </button>
            <button
              type="button"
              className={`fp-link-btn ${activeTab === 'orders' ? 'active' : ''}`}
              onClick={() => {
                if (!token) {
                  setAuthOpen(true)
                } else {
                  setActiveTab('orders')
                }
              }}
            >
              Orders {orders.length > 0 ? `(${orders.length})` : ''}
            </button>

            {token ? (
              <div className="fp-user-chip">
                <span>{user?.name || user?.email}</span>
                <button type="button" className="fp-btn-ghost" onClick={handleLogout}>
                  Log out
                </button>
              </div>
            ) : (
              <button
                type="button"
                className="fp-btn-primary"
                onClick={() => setAuthOpen(true)}
              >
                Log in
              </button>
            )}
          </nav>
        </div>
      </header>

      <section className="fp-hero">
        <div className="fp-hero-inner">
          <div>
            <span className="fp-badge">Fast local delivery • 25–35 min</span>
            <h1>Craving something fresh?</h1>
            <p>Order straight from your local kitchen with live MongoDB order tracking.</p>
          </div>
          <div className="fp-search-box">
            <input
              type="search"
              placeholder="Search pizza, burgers, fries..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>
        </div>
      </section>

      {statusMessage ? (
        <div className="fp-container">
          <div className="fp-alert ok">{statusMessage}</div>
        </div>
      ) : null}
      {errorMessage ? (
        <div className="fp-container">
          <div className="fp-alert err">{errorMessage}</div>
        </div>
      ) : null}

      <main className="fp-container fp-layout">
        <div className="fp-main-col">
          {activeTab === 'menu' ? (
            <>
              <div className="fp-cat-bar">
                {categories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    className={`fp-cat-pill ${activeCategory === cat ? 'active' : ''}`}
                    onClick={() => setActiveCategory(cat)}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="fp-section-head">
                <h2>{activeCategory === 'All' ? 'Popular dishes' : activeCategory}</h2>
                <span>{filteredProducts.length} items</span>
              </div>

              {productsLoading ? (
                <div className="fp-card">Loading menu...</div>
              ) : filteredProducts.length === 0 ? (
                <div className="fp-card">No matching dishes found.</div>
              ) : (
                <div className="fp-menu-grid">
                  {filteredProducts.map((product) => {
                    const meta = CATEGORY_META[product.category] || {
                      tag: 'Fresh',
                      accent: '#F5F5F5',
                    }
                    const inCart = cart.find(
                      (i) => i.id === (product._id || product.name)
                    )
                    return (
                      <article key={product._id || product.name} className="fp-dish-card">
                        <div
                          className="fp-dish-art"
                          style={{ background: meta.accent }}
                        >
                          <span className="fp-dish-tag">{meta.tag}</span>
                          <span className="fp-dish-cat">{product.category || 'Kitchen'}</span>
                        </div>
                        <div className="fp-dish-body">
                          <div>
                            <h3>{product.name}</h3>
                            <p className="fp-dish-price">{formatMoney(product.price)}</p>
                          </div>
                          {inCart ? (
                            <div className="fp-qty-stepper">
                              <button
                                type="button"
                                onClick={() => updateQty(inCart.id, -1)}
                              >
                                −
                              </button>
                              <span>{inCart.qty}</span>
                              <button
                                type="button"
                                onClick={() => updateQty(inCart.id, 1)}
                              >
                                +
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              className="fp-add-btn"
                              onClick={() => addToCart(product)}
                            >
                              + Add
                            </button>
                          )}
                        </div>
                      </article>
                    )
                  })}
                </div>
              )}
            </>
          ) : (
            <section className="fp-card">
              <div className="fp-section-head">
                <h2>Your orders</h2>
                <button
                  type="button"
                  className="fp-link-btn"
                  onClick={() => setActiveTab('menu')}
                >
                  Back to menu
                </button>
              </div>

              {!token ? (
                <p className="fp-muted">Sign in to view your orders.</p>
              ) : ordersLoading ? (
                <p className="fp-muted">Loading orders...</p>
              ) : orders.length === 0 ? (
                <p className="fp-muted">No orders yet. Add something from the menu.</p>
              ) : (
                <div className="fp-orders-list">
                  {orders.map((order) => {
                    const currentStatus = order.status || 'PENDING'
                    const stepIndex = ORDER_STEPS.indexOf(currentStatus)
                    const upcoming = nextStatus(currentStatus)
                    const fee =
                      typeof order.deliveryFee === 'number' ? order.deliveryFee : 2.49

                    return (
                      <div key={order._id} className="fp-order-card">
                        <div className="fp-order-top">
                          <span className="fp-status-pill">{currentStatus}</span>
                          <strong>{formatMoney(order.total)}</strong>
                        </div>

                        <div className="fp-stepper" aria-label="Order progress">
                          {ORDER_STEPS.map((step, i) => (
                            <div
                              key={step}
                              className={`fp-step ${
                                currentStatus === 'CANCELLED'
                                  ? 'cancelled'
                                  : i <= stepIndex
                                    ? 'done'
                                    : ''
                              }`}
                            >
                              <span className="fp-step-dot" />
                              <span>{step.replaceAll('_', ' ')}</span>
                            </div>
                          ))}
                        </div>

                        <p className="fp-order-items">
                          {(order.items || [])
                            .map((i) => `${i.qty}× ${i.name}`)
                            .join(', ')}
                        </p>
                        <div className="fp-order-meta">
                          <span className="fp-muted">Deliver to: {order.address}</span>
                          <span className="fp-muted">Fee: {formatMoney(fee)}</span>
                        </div>

                        <div className="fp-order-actions">
                          {upcoming && currentStatus !== 'CANCELLED' ? (
                            <button
                              type="button"
                              className="fp-btn-ghost"
                              onClick={() => handleUpdateOrderStatus(order._id, upcoming)}
                            >
                              Mark {upcoming.replaceAll('_', ' ')}
                            </button>
                          ) : null}
                          {currentStatus === 'PENDING' ? (
                            <button
                              type="button"
                              className="fp-btn-ghost danger"
                              onClick={() => handleUpdateOrderStatus(order._id, 'CANCELLED')}
                            >
                              Cancel order
                            </button>
                          ) : null}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </section>
          )}
        </div>

        <aside className="fp-cart-col">
          <div className="fp-card fp-cart-sticky">
            <div className="fp-cart-head">
              <h2>Your basket</h2>
              <span>{cartCount} {cartCount === 1 ? 'item' : 'items'}</span>
            </div>

            {cart.length === 0 ? (
              <div className="fp-empty-cart">
                <p>Your basket is empty</p>
                <span>Select items from the menu to start an order.</span>
              </div>
            ) : (
              <ul className="fp-cart-list">
                {cart.map((item) => (
                  <li key={item.id} className="fp-cart-row">
                    <div>
                      <strong>{item.name}</strong>
                      <div className="fp-muted">
                        {formatMoney(item.price * item.qty)}
                      </div>
                    </div>
                    <div className="fp-qty-stepper small">
                      <button type="button" onClick={() => updateQty(item.id, -1)}>
                        −
                      </button>
                      <span>{item.qty}</span>
                      <button type="button" onClick={() => updateQty(item.id, 1)}>
                        +
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}

            <form onSubmit={handlePlaceOrder} className="fp-checkout-form">
              <label>
                Delivery address
                <input
                  type="text"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="Street, area, apartment"
                  required
                />
              </label>

              <div className="fp-summary-lines">
                <div>
                  <span>Subtotal</span>
                  <span>{formatMoney(subtotal)}</span>
                </div>
                <div>
                  <span>Delivery fee</span>
                  <span>{formatMoney(deliveryFee)}</span>
                </div>
                <div className="total">
                  <strong>Total</strong>
                  <strong>{formatMoney(grandTotal)}</strong>
                </div>
              </div>

              <button
                type="submit"
                className="fp-btn-primary full"
                disabled={placingOrder || cart.length === 0}
              >
                {placingOrder ? 'Placing order...' : 'Place order'}
              </button>
            </form>
          </div>
        </aside>
      </main>

      {authOpen && !token ? (
        <div className="fp-modal-backdrop" onClick={() => setAuthOpen(false)}>
          <div className="fp-modal" onClick={(e) => e.stopPropagation()}>
            <div className="fp-modal-head">
              <h2>{authMode === 'login' ? 'Welcome back' : 'Create account'}</h2>
              <button
                type="button"
                className="fp-close-btn"
                onClick={() => setAuthOpen(false)}
              >
                ×
              </button>
            </div>

            <div className="fp-auth-tabs">
              <button
                type="button"
                className={authMode === 'login' ? 'active' : ''}
                onClick={() => setAuthMode('login')}
              >
                Log in
              </button>
              <button
                type="button"
                className={authMode === 'register' ? 'active' : ''}
                onClick={() => setAuthMode('register')}
              >
                Sign up
              </button>
            </div>

            <form onSubmit={handleAuthSubmit} className="fp-modal-form">
              {authMode === 'register' ? (
                <label>
                  Full name
                  <input
                    type="text"
                    value={authForm.name}
                    onChange={(e) => setAuthForm({ ...authForm, name: e.target.value })}
                    required
                  />
                </label>
              ) : null}
              <label>
                Email
                <input
                  type="email"
                  value={authForm.email}
                  onChange={(e) => setAuthForm({ ...authForm, email: e.target.value })}
                  required
                />
              </label>
              <label>
                Password
                <input
                  type="password"
                  value={authForm.password}
                  onChange={(e) => setAuthForm({ ...authForm, password: e.target.value })}
                  required
                />
              </label>
              <button type="submit" className="fp-btn-primary full" disabled={authLoading}>
                {authLoading ? 'Please wait...' : authMode === 'login' ? 'Log in' : 'Create account'}
              </button>
              <button
                type="button"
                className="fp-btn-secondary full"
                disabled={authLoading}
                onClick={() =>
                  submitAuth(
                    { email: 'demo@tastybites.app', password: 'password123' },
                    'login'
                  )
                }
              >
                Quick Demo Login
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  )
}