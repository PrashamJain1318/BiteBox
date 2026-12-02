import { useState, useEffect, useCallback, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  ClipboardList,
  UtensilsCrossed,
  Power,
  BarChart3,
  Star,
  Store,
  Settings,
  Plus,
  Edit3,
  Trash2,
  Check,
  X,
  IndianRupee,
  ChefHat,
  CheckCircle2,
  Package,
  RefreshCw,
} from 'lucide-react';
import { apiFetch } from '../api/apiConfig';
import { useCity } from '../context/CityContext';
import { getRestaurantsByCity, ALL_CITIES_RESTAURANTS } from '../data/multiCityRestaurants';
import Sidebar from '../components/layout/Sidebar';
import Footer from '../components/layout/Footer';

export default function PartnerDashboard() {
  const { selectedCity } = useCity();
  const cityRestaurants = useMemo(
    () => getRestaurantsByCity(selectedCity?.slug || 'bengaluru'),
    [selectedCity]
  );

  const [selectedRestId, setSelectedRestId] = useState(
    () => cityRestaurants[0]?.id || ALL_CITIES_RESTAURANTS[0]?.id || 'blr-r1'
  );
  const [activeTab, setActiveTab] = useState('dashboard');
  const [partnerData, setPartnerData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [noticeMsg, setNoticeMsg] = useState('');

  // Menu form modal
  const [showDishModal, setShowDishModal] = useState(false);
  const [editingDishId, setEditingDishId] = useState(null);
  const [dishForm, setDishForm] = useState({
    name: '',
    price: 199,
    category: 'burger',
    desc: '',
    img: '',
    isVeg: true,
    isAvailable: true,
  });

  const loadPartnerDashboard = useCallback(async (restId) => {
    try {
      setLoading(true);
      const res = await apiFetch(`/admin/partner/${encodeURIComponent(restId)}`);
      const json = await res.json();
      if (json.success) {
        setPartnerData(json);
      }
    } catch {
      const local = ALL_CITIES_RESTAURANTS.find((r) => r.id === restId);
      if (local) {
        setPartnerData({
          restaurant: local,
          stats: {
            newOrders: 0,
            preparing: 0,
            delivered: 0,
            revenue: 0,
            rating: local.rating,
            totalRatings: local.totalRatings,
          },
          orders: [],
        });
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (selectedRestId) {
      loadPartnerDashboard(selectedRestId);
    }
  }, [selectedRestId, loadPartnerDashboard]);

  const restaurant = partnerData?.restaurant;
  const stats = partnerData?.stats || {
    newOrders: 0,
    preparing: 0,
    delivered: 0,
    revenue: 0,
    rating: 4.5,
  };
  const orders = partnerData?.orders || [];
  const menu = restaurant?.menu || [];

  const handleOrderAction = async (orderId, nextStatus) => {
    try {
      const res = await apiFetch(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        setNoticeMsg(`Order ${orderId} updated to ${nextStatus.replace(/_/g, ' ')}.`);
        loadPartnerDashboard(selectedRestId);
      }
    } catch {
      setNoticeMsg('Unable to update order status.');
    }
  };

  const handleToggleStoreStatus = async () => {
    if (!restaurant) return;
    const nextState = !(restaurant.isAvailable !== false);
    try {
      const res = await apiFetch(`/restaurants/${selectedRestId}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ isAvailable: nextState }),
      });
      const json = await res.json();
      if (json.success) {
        setNoticeMsg(json.message);
        loadPartnerDashboard(selectedRestId);
      }
    } catch {
      setNoticeMsg('Could not update store availability.');
    }
  };

  const handleOpenDishModal = (dish = null) => {
    if (dish) {
      setEditingDishId(dish.id);
      setDishForm({
        name: dish.name,
        price: dish.price,
        category: dish.category || 'burger',
        desc: dish.desc || '',
        img: dish.img || '',
        isVeg: dish.isVeg !== false,
        isAvailable: dish.isAvailable !== false,
      });
    } else {
      setEditingDishId(null);
      setDishForm({
        name: '',
        price: 199,
        category: 'burger',
        desc: '',
        img: '',
        isVeg: true,
        isAvailable: true,
      });
    }
    setShowDishModal(true);
  };

  const handleSaveDish = async (e) => {
    e.preventDefault();
    try {
      const endpoint = editingDishId
        ? `/restaurants/${selectedRestId}/menu/${editingDishId}`
        : `/restaurants/${selectedRestId}/menu`;
      const res = await apiFetch(endpoint, {
        method: editingDishId ? 'PUT' : 'POST',
        body: JSON.stringify({
          ...dishForm,
          price: Number(dishForm.price),
        }),
      });
      const json = await res.json();
      if (json.success) {
        setNoticeMsg(json.message);
        setShowDishModal(false);
        loadPartnerDashboard(selectedRestId);
      }
    } catch {
      setNoticeMsg('Failed to save dish changes.');
    }
  };

  const handleToggleDishAvailability = async (dish) => {
    try {
      const res = await apiFetch(`/restaurants/${selectedRestId}/menu/${dish.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isAvailable: dish.isAvailable === false }),
      });
      const json = await res.json();
      if (json.success) {
        loadPartnerDashboard(selectedRestId);
      }
    } catch {
      // ignore
    }
  };

  const handleDeleteDish = async (dishId) => {
    if (!window.confirm('Remove this dish from your menu?')) return;
    try {
      const res = await apiFetch(`/restaurants/${selectedRestId}/menu/${dishId}`, {
        method: 'DELETE',
      });
      const json = await res.json();
      if (json.success) {
        setNoticeMsg(json.message);
        loadPartnerDashboard(selectedRestId);
      }
    } catch {
      // ignore
    }
  };

  const sidebarItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'orders', label: 'Orders', icon: ClipboardList, badge: stats.newOrders || orders.length || null },
    { id: 'menu', label: 'Menu Management', icon: UtensilsCrossed, badge: menu.length },
    { id: 'availability', label: 'Availability', icon: Power },
    { id: 'earnings', label: 'Reports and Earnings', icon: BarChart3 },
    { id: 'reviews', label: 'Reviews', icon: Star },
    { id: 'profile', label: 'Restaurant Profile', icon: Store },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        <div className="bb-dashboard-header">
          <div>
            <span className="bb-pill-badge">RESTAURANT PARTNER PORTAL</span>
            <h1>{restaurant?.name || 'Kitchen Dashboard'}</h1>
            <p>
              {restaurant?.location}, {restaurant?.city} • Manage live kitchen orders &amp; menu catalog
            </p>
          </div>

          <div className="bb-dashboard-header__actions">
            <select
              className="bb-select-pill"
              value={selectedRestId}
              onChange={(e) => setSelectedRestId(e.target.value)}
              aria-label="Switch partner restaurant"
            >
              {ALL_CITIES_RESTAURANTS.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.name} ({r.city})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="bb-btn bb-btn-secondary bb-btn-sm"
              onClick={() => loadPartnerDashboard(selectedRestId)}
            >
              <RefreshCw size={15} /> Refresh
            </button>
          </div>
        </div>

        {noticeMsg && (
          <div className="bb-inline-alert success" style={{ marginBottom: '18px' }}>
            <CheckCircle2 size={16} />
            <span>{noticeMsg}</span>
            <button type="button" onClick={() => setNoticeMsg('')}>
              <X size={14} />
            </button>
          </div>
        )}

        <div className="bb-workspace-layout">
          <Sidebar
            brandTitle={restaurant?.name || 'Partner Kitchen'}
            brandSubtitle={restaurant?.isAvailable !== false ? 'Open • Accepting Orders' : 'Paused'}
            brandIcon={<ChefHat size={18} />}
            items={sidebarItems}
            activeId={activeTab}
            onSelect={setActiveTab}
          />

          <div className="bb-workspace-main">
            {/* 1. PARTNER OVERVIEW */}
            {activeTab === 'dashboard' && (
              <>
                <div className="bb-kpi-grid bb-kpi-grid--5">
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon orange">
                      <Package size={18} />
                    </div>
                    <div>
                      <span>New Orders</span>
                      <strong>{loading ? '...' : stats.newOrders}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon blue">
                      <ChefHat size={18} />
                    </div>
                    <div>
                      <span>Preparing</span>
                      <strong>{loading ? '...' : stats.preparing}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon green">
                      <CheckCircle2 size={18} />
                    </div>
                    <div>
                      <span>Delivered</span>
                      <strong>{loading ? '...' : stats.delivered}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon purple">
                      <IndianRupee size={18} />
                    </div>
                    <div>
                      <span>Revenue</span>
                      <strong>₹{stats.revenue}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon green">
                      <Star size={18} />
                    </div>
                    <div>
                      <span>Rating</span>
                      <strong>{Number(stats.rating || 4.5).toFixed(1)} ★</strong>
                    </div>
                  </div>
                </div>

                {/* Live Incoming Orders Panel */}
                <section className="bb-panel">
                  <div className="bb-panel__header">
                    <div>
                      <h2>Incoming Orders ({orders.length})</h2>
                      <p>Real customer orders placed for {restaurant?.name}</p>
                    </div>
                    <button
                      type="button"
                      className="bb-btn bb-btn-secondary bb-btn-sm"
                      onClick={() => setActiveTab('menu')}
                    >
                      Manage Menu ({menu.length})
                    </button>
                  </div>

                  {orders.length > 0 ? (
                    <div className="bb-orders-stack">
                      {orders.map((ord) => (
                        <article key={ord.orderId} className="bb-order-card">
                          <div className="bb-order-card__top">
                            <div>
                              <strong>Order {ord.orderId}</strong>
                              <span className="bb-order-card__id">
                                Customer: {ord.deliveryAddress?.fullName || 'Authorized Customer'} ({ord.deliveryAddress?.area}, {ord.deliveryAddress?.city})
                              </span>
                            </div>
                            <span className={`bb-status-pill status-${ord.orderStatus}`}>
                              {ord.orderStatus.replace(/_/g, ' ').toUpperCase()}
                            </span>
                          </div>

                          <div className="bb-order-card__items">
                            {ord.items.map((item, idx) => (
                              <span key={idx} className="bb-dish-chip">
                                {item.name} × {item.quantity}
                              </span>
                            ))}
                          </div>

                          <div className="bb-order-card__footer">
                            <div className="bb-order-card__total">
                              <span>Total Amount:</span>
                              <strong>₹{ord.pricing?.grandTotal || 0}</strong>
                            </div>
                            <div className="bb-order-card__actions">
                              {ord.orderStatus === 'placed' && (
                                <>
                                  <button
                                    type="button"
                                    className="bb-btn bb-btn-primary bb-btn-sm"
                                    onClick={() => handleOrderAction(ord.orderId, 'confirmed')}
                                  >
                                    <Check size={14} /> Accept
                                  </button>
                                  <button
                                    type="button"
                                    className="bb-btn bb-btn-secondary bb-btn-sm"
                                    onClick={() => handleOrderAction(ord.orderId, 'cancelled')}
                                  >
                                    <X size={14} color="#DC2626" /> Reject
                                  </button>
                                </>
                              )}
                              {ord.orderStatus === 'confirmed' && (
                                <button
                                  type="button"
                                  className="bb-btn bb-btn-primary bb-btn-sm"
                                  onClick={() => handleOrderAction(ord.orderId, 'preparing')}
                                >
                                  Start Preparing
                                </button>
                              )}
                              {ord.orderStatus === 'preparing' && (
                                <button
                                  type="button"
                                  className="bb-btn bb-btn-primary bb-btn-sm"
                                  onClick={() => handleOrderAction(ord.orderId, 'out_for_delivery')}
                                >
                                  Dispatch to Rider
                                </button>
                              )}
                              {ord.orderStatus === 'out_for_delivery' && (
                                <button
                                  type="button"
                                  className="bb-btn bb-btn-secondary bb-btn-sm"
                                  onClick={() => handleOrderAction(ord.orderId, 'delivered')}
                                >
                                  Mark Delivered
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      ))}
                    </div>
                  ) : (
                    <div className="bb-empty-state">
                      <div className="bb-empty-state__icon">
                        <ClipboardList size={26} />
                      </div>
                      <h3>No incoming orders right now</h3>
                      <p>
                        Only real customer orders placed for {restaurant?.name} appear here.
                      </p>
                      <Link to={`/restaurant/${selectedRestId}`} className="bb-btn bb-btn-secondary bb-btn-sm">
                        Preview Customer Storefront
                      </Link>
                    </div>
                  )}
                </section>
              </>
            )}

            {/* 2. ORDERS TAB */}
            {activeTab === 'orders' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Kitchen Orders ({orders.length})</h2>
                    <p>Accept, prepare, or dispatch incoming customer orders</p>
                  </div>
                </div>
                {orders.length > 0 ? (
                  <div className="bb-table-wrap">
                    <table className="bb-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Items</th>
                          <th>Customer</th>
                          <th>Amount</th>
                          <th>Status</th>
                          <th>Actions</th>
                        </tr>
                      </thead>
                      <tbody>
                        {orders.map((ord) => (
                          <tr key={ord.orderId}>
                            <td><strong>{ord.orderId}</strong></td>
                            <td>
                              {ord.items.map((i) => `${i.name} (×${i.quantity})`).join(', ')}
                            </td>
                            <td>{ord.deliveryAddress?.fullName}</td>
                            <td>₹{ord.pricing?.grandTotal || 0}</td>
                            <td>
                              <span className={`bb-status-pill status-${ord.orderStatus}`}>
                                {ord.orderStatus.replace(/_/g, ' ')}
                              </span>
                            </td>
                            <td>
                              <div style={{ display: 'flex', gap: '6px' }}>
                                {ord.orderStatus === 'placed' && (
                                  <>
                                    <button
                                      type="button"
                                      className="bb-btn bb-btn-primary bb-btn-sm"
                                      onClick={() => handleOrderAction(ord.orderId, 'confirmed')}
                                    >
                                      Accept
                                    </button>
                                    <button
                                      type="button"
                                      className="bb-btn bb-btn-secondary bb-btn-sm"
                                      onClick={() => handleOrderAction(ord.orderId, 'cancelled')}
                                    >
                                      Reject
                                    </button>
                                  </>
                                )}
                                {ord.orderStatus === 'confirmed' && (
                                  <button
                                    type="button"
                                    className="bb-btn bb-btn-primary bb-btn-sm"
                                    onClick={() => handleOrderAction(ord.orderId, 'preparing')}
                                  >
                                    Prepare
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <h3>No kitchen orders yet</h3>
                    <p>Place a customer order for {restaurant?.name} to manage it here.</p>
                  </div>
                )}
              </section>
            )}

            {/* 3. MENU MANAGEMENT */}
            {activeTab === 'menu' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Menu Management ({menu.length} items)</h2>
                    <p>Add dishes, edit prices, upload images, and manage availability</p>
                  </div>
                  <button type="button" className="bb-btn bb-btn-primary bb-btn-sm" onClick={() => handleOpenDishModal()}>
                    <Plus size={15} /> Add Dish
                  </button>
                </div>

                <div className="bb-table-wrap">
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>Dish</th>
                        <th>Category</th>
                        <th>Price</th>
                        <th>Stock</th>
                        <th>Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {menu.map((dish) => (
                        <tr key={dish.id}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <img
                                src={dish.img}
                                alt={dish.name}
                                style={{ width: '40px', height: '40px', borderRadius: '8px', objectFit: 'cover' }}
                              />
                              <div>
                                <strong>{dish.name}</strong>
                                <small style={{ display: 'block', color: '#6B7280' }}>
                                  {dish.isVeg ? 'Veg' : 'Non-Veg'}
                                </small>
                              </div>
                            </div>
                          </td>
                          <td>{dish.category}</td>
                          <td><strong>₹{dish.price}</strong></td>
                          <td>
                            <button
                              type="button"
                              className={`bb-status-pill ${dish.isAvailable !== false ? 'status-delivered' : 'status-cancelled'}`}
                              onClick={() => handleToggleDishAvailability(dish)}
                            >
                              {dish.isAvailable !== false ? 'In Stock' : 'Out of Stock'}
                            </button>
                          </td>
                          <td>
                            <div style={{ display: 'flex', gap: '8px' }}>
                              <button
                                type="button"
                                className="bb-btn bb-btn-secondary bb-btn-sm"
                                onClick={() => handleOpenDishModal(dish)}
                                aria-label={`Edit ${dish.name}`}
                              >
                                <Edit3 size={14} />
                              </button>
                              <button
                                type="button"
                                className="bb-btn bb-btn-ghost bb-btn-sm"
                                onClick={() => handleDeleteDish(dish.id)}
                                aria-label={`Delete ${dish.name}`}
                              >
                                <Trash2 size={14} color="#DC2626" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 4. AVAILABILITY */}
            {activeTab === 'availability' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Store Availability</h2>
                    <p>Control whether customers can currently place orders at {restaurant?.name}</p>
                  </div>
                </div>
                <div className="bb-setting-row">
                  <div>
                    <strong>Accepting Online Orders</strong>
                    <p>
                      {restaurant?.isAvailable !== false
                        ? 'Your kitchen is currently visible and accepting orders.'
                        : 'Your kitchen is paused — customers see Currently Paused.'}
                    </p>
                  </div>
                  <button
                    type="button"
                    className={`bb-btn ${restaurant?.isAvailable !== false ? 'bb-btn-secondary' : 'bb-btn-primary'}`}
                    onClick={handleToggleStoreStatus}
                  >
                    <Power size={15} />
                    <span>{restaurant?.isAvailable !== false ? 'Pause Kitchen' : 'Go Online'}</span>
                  </button>
                </div>
              </section>
            )}

            {/* 5. REPORTS & EARNINGS */}
            {activeTab === 'earnings' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Reports &amp; Earnings</h2>
                    <p>Actual gross order revenue for {restaurant?.name}</p>
                  </div>
                </div>
                <div className="bb-kpi-grid">
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon green">
                      <IndianRupee size={18} />
                    </div>
                    <div>
                      <span>Gross Revenue</span>
                      <strong>₹{stats.revenue}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon blue">
                      <CheckCircle2 size={18} />
                    </div>
                    <div>
                      <span>Completed Orders</span>
                      <strong>{stats.delivered}</strong>
                    </div>
                  </div>
                </div>
              </section>
            )}

            {/* 6. REVIEWS */}
            {activeTab === 'reviews' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Customer Ratings &amp; Reviews</h2>
                    <p>{stats.rating} ★ ({restaurant?.totalRatings || 'Verified Ratings'})</p>
                  </div>
                </div>
                <div className="bb-empty-state">
                  <h3>Customer Feedback</h3>
                  <p>Verified post-delivery dish ratings from customers will appear here.</p>
                </div>
              </section>
            )}

            {/* 7. RESTAURANT PROFILE */}
            {activeTab === 'profile' && restaurant && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Restaurant Profile</h2>
                    <p>Public listing details visible to customers</p>
                  </div>
                  <Link to={`/restaurant/${selectedRestId}`} className="bb-btn bb-btn-secondary bb-btn-sm">
                    Open Storefront
                  </Link>
                </div>
                <div className="bb-partner-profile-card">
                  <img src={restaurant.image} alt={restaurant.name} />
                  <div>
                    <h3>{restaurant.name}</h3>
                    <p>{restaurant.cuisine}</p>
                    <p>📍 {restaurant.location}, {restaurant.city}</p>
                    <p>⏱️ {restaurant.deliveryTime} • {restaurant.costForTwo}</p>
                  </div>
                </div>
              </section>
            )}

            {/* 8. SETTINGS */}
            {activeTab === 'settings' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Partner Console Settings</h2>
                    <p>Kitchen printer and order auto-alert preferences</p>
                  </div>
                </div>
                <div className="bb-settings-list">
                  <div className="bb-setting-row">
                    <div>
                      <strong>Auto-Refresh Incoming Orders</strong>
                      <p>Use Refresh to sync latest MongoDB / session orders</p>
                    </div>
                    <span className="bb-pill-badge">Active</span>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Add / Edit Dish Modal */}
      {showDishModal && (
        <div className="bb-modal-backdrop" onClick={() => setShowDishModal(false)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '480px' }}>
            <div className="bb-modal__header">
              <h3>{editingDishId ? 'Edit Menu Dish' : 'Add New Menu Dish'}</h3>
              <button type="button" className="bb-modal__close" onClick={() => setShowDishModal(false)}>
                <X size={18} />
              </button>
            </div>
            <form onSubmit={handleSaveDish} className="bb-modal__body bb-form-stack">
              <div className="bb-form-field">
                <label htmlFor="dish-name">Dish Name</label>
                <input
                  id="dish-name"
                  type="text"
                  required
                  value={dishForm.name}
                  onChange={(e) => setDishForm({ ...dishForm, name: e.target.value })}
                />
              </div>
              <div className="bb-form-row-2">
                <div className="bb-form-field">
                  <label htmlFor="dish-price">Price (₹)</label>
                  <input
                    id="dish-price"
                    type="number"
                    min="1"
                    required
                    value={dishForm.price}
                    onChange={(e) => setDishForm({ ...dishForm, price: e.target.value })}
                  />
                </div>
                <div className="bb-form-field">
                  <label htmlFor="dish-cat">Category</label>
                  <select
                    id="dish-cat"
                    value={dishForm.category}
                    onChange={(e) => setDishForm({ ...dishForm, category: e.target.value })}
                  >
                    <option value="burger">Burger</option>
                    <option value="pizza">Pizza</option>
                    <option value="biryani">Biryani</option>
                    <option value="sandwich">Sandwich</option>
                    <option value="beverages">Beverages</option>
                    <option value="north-indian">North Indian</option>
                    <option value="south-indian">South Indian</option>
                    <option value="chinese">Chinese</option>
                    <option value="desserts">Desserts</option>
                  </select>
                </div>
              </div>
              <div className="bb-form-field">
                <label htmlFor="dish-desc">Description</label>
                <textarea
                  id="dish-desc"
                  rows={2}
                  value={dishForm.desc}
                  onChange={(e) => setDishForm({ ...dishForm, desc: e.target.value })}
                />
              </div>
              <div className="bb-form-field">
                <label htmlFor="dish-img">Image URL</label>
                <input
                  id="dish-img"
                  type="url"
                  placeholder="https://images.unsplash.com/..."
                  value={dishForm.img}
                  onChange={(e) => setDishForm({ ...dishForm, img: e.target.value })}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.9rem' }}>
                <input
                  type="checkbox"
                  checked={dishForm.isVeg}
                  onChange={(e) => setDishForm({ ...dishForm, isVeg: e.target.checked })}
                />
                <span>Vegetarian Dish</span>
              </label>
              <button type="submit" className="bb-btn bb-btn-primary">
                {editingDishId ? 'Update Dish' : 'Add Dish to Menu'}
              </button>
            </form>
          </div>
        </div>
      )}

      <Footer />
    </main>
  );
}
