import { useState, useEffect, useContext } from 'react';
import { useNavigate, Link, useSearchParams } from 'react-router-dom';
import {
  Package,
  MapPin,
  Heart,
  User,
  Settings,
  Bell,
  HelpCircle,
  LogOut,
  Plus,
  Trash2,
  CheckCircle2,
  RotateCcw,
  ArrowRight,
  Edit3,
  Sun,
  Send,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { CartContext } from '../context/cartContext';
import { useFavorites } from '../context/FavoritesContext';
import { ALL_CITIES_RESTAURANTS } from '../data/multiCityRestaurants';
import { apiFetch } from '../api/apiConfig';
import Sidebar from '../components/layout/Sidebar';
import RestaurantCard from '../components/common/RestaurantCard';
import DeliveryLocationPicker from '../components/maps/DeliveryLocationPicker';
import Footer from '../components/layout/Footer';

export default function Profile() {
  const { user, logout, updateProfile } = useAuth();
  const { setCart } = useContext(CartContext);
  const { favoriteIds } = useFavorites();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialTab = searchParams.get('tab') || 'orders';
  const [activeTab, setActiveTab] = useState(initialTab);

  // Profile editing state
  const [name, setName] = useState(user?.name || '');
  const [profileImage, setProfileImage] = useState(user?.profileImage || '');
  const [isSaving, setIsSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState('');

  // Orders & Order Details modal
  const [orders, setOrders] = useState([]);
  const [ordersLoading, setOrdersLoading] = useState(false);
  const [selectedOrder, setSelectedOrder] = useState(null);

  // Saved Addresses
  const [addresses, setAddresses] = useState([]);
  const [showAddressPicker, setShowAddressPicker] = useState(false);

  // Settings toggles
  const [settings, setSettings] = useState(() => {
    try {
      const saved = localStorage.getItem('bitebox_user_settings');
      return saved
        ? JSON.parse(saved)
        : { orderAlerts: true, promoEmails: true, whatsappUpdates: false };
    } catch {
      return { orderAlerts: true, promoEmails: true, whatsappUpdates: false };
    }
  });

  // Support ticket state
  const [supportForm, setSupportForm] = useState({ orderId: '', topic: 'Delivery Delay', message: '' });
  const [supportTicketId, setSupportTicketId] = useState('');

  useEffect(() => {
    const t = searchParams.get('tab');
    if (t) setActiveTab(t);
  }, [searchParams]);

  const handleTabSelect = (tabId) => {
    setActiveTab(tabId);
    setSearchParams({ tab: tabId });
  };

  // Load orders & addresses from backend
  useEffect(() => {
    setOrdersLoading(true);
    apiFetch('/orders/my-orders')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.orders)) {
          setOrders(data.orders);
        }
      })
      .catch(() => {})
      .finally(() => setOrdersLoading(false));

    apiFetch('/addresses')
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.addresses)) {
          setAddresses(data.addresses);
        }
      })
      .catch(() => {});
  }, []);

  const favoriteRestaurants = ALL_CITIES_RESTAURANTS.filter((r) =>
    favoriteIds.includes(String(r.id))
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSaving(true);
    setStatusMsg('');
    const res = await updateProfile({ name, profileImage });
    setIsSaving(false);
    if (res.success) {
      setStatusMsg('Profile details updated successfully!');
      setTimeout(() => setStatusMsg(''), 3000);
    }
  };

  const handleReorder = (ord) => {
    if (!ord?.items?.length) return;
    const cartItems = ord.items.map((i) => ({
      id: i.productId || `reorder-${Date.now()}-${Math.random()}`,
      name: i.name,
      price: Number(i.price) || 0,
      qty: Number(i.quantity) || 1,
      img: i.image,
      restaurantName: i.restaurantName,
      restaurantCity: i.restaurantCity || ord.deliveryAddress?.city,
      restaurantCitySlug:
        i.restaurantCitySlug ||
        (ord.deliveryAddress?.city ? ord.deliveryAddress.city.toLowerCase() : 'bengaluru'),
    }));
    setCart(cartItems);
    localStorage.setItem('bitebox_cart', JSON.stringify(cartItems));
    navigate('/cart');
  };

  const handleSaveNewAddress = async (addrData) => {
    try {
      const res = await apiFetch('/addresses', {
        method: 'POST',
        body: JSON.stringify(addrData),
      });
      const data = await res.json();
      if (data.success && data.addresses) {
        setAddresses(data.addresses);
      }
    } catch {
      setAddresses((prev) => [{ ...addrData, _id: `local-${Date.now()}` }, ...prev]);
    }
    setShowAddressPicker(false);
  };

  const handleDeleteAddress = async (addrId) => {
    try {
      const res = await apiFetch(`/addresses/${addrId}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success && data.addresses) {
        setAddresses(data.addresses);
        return;
      }
    } catch {
      // ignore
    }
    setAddresses((prev) => prev.filter((a) => (a._id || a.id) !== addrId));
  };

  const handleSetDefaultAddress = async (addrId) => {
    try {
      const res = await apiFetch(`/addresses/${addrId}/default`, { method: 'PATCH' });
      const data = await res.json();
      if (data.success && data.addresses) {
        setAddresses(data.addresses);
        return;
      }
    } catch {
      // ignore
    }
    setAddresses((prev) =>
      prev.map((a) => ({ ...a, isDefault: (a._id || a.id) === addrId }))
    );
  };

  const toggleSetting = (key) => {
    const next = { ...settings, [key]: !settings[key] };
    setSettings(next);
    try {
      localStorage.setItem('bitebox_user_settings', JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const handleSupportSubmit = (e) => {
    e.preventDefault();
    if (!supportForm.message.trim()) return;
    setSupportTicketId(`BB-TKT-${Math.floor(10000 + Math.random() * 90000)}`);
    setSupportForm({ orderId: '', topic: 'Delivery Delay', message: '' });
  };

  const handleLogout = async () => {
    await logout();
    navigate('/', { replace: true });
  };

  if (!user) return null;

  const sidebarItems = [
    { id: 'orders', label: 'My Orders', icon: Package, badge: orders.length || null },
    { id: 'addresses', label: 'Saved Addresses', icon: MapPin, badge: addresses.length || null },
    { id: 'favorites', label: 'Favorites', icon: Heart, badge: favoriteRestaurants.length || null },
    { id: 'profile', label: 'Profile Information', icon: User },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Account Settings', icon: Settings },
    { id: 'support', label: 'Support & Help', icon: HelpCircle },
  ];

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        {/* Account Hero Header */}
        <section className="bb-account-hero">
          <div className="bb-account-hero__left">
            <img
              src={
                user.profileImage ||
                'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?auto=format&fit=crop&w=200&q=80'
              }
              alt={user.name}
              className="bb-account-avatar"
            />
            <div>
              <h1>{user.name}</h1>
              <p>{user.email}</p>
              <div className="bb-account-badges">
                <span className="bb-pill-badge">
                  {user.provider === 'google' ? 'Google Sign-In' : 'Verified BiteBox Account'}
                </span>
                <span className="bb-status-pill status-confirmed">
                  {user.role === 'admin' ? 'Administrator' : 'Member'}
                </span>
              </div>
            </div>
          </div>

          <button type="button" className="bb-btn bb-btn-secondary bb-btn-sm" onClick={handleLogout}>
            <LogOut size={15} />
            <span>Sign Out</span>
          </button>
        </section>

        {/* Two-Column Sidebar + Active Panel */}
        <div className="bb-workspace-layout">
          <Sidebar
            brandTitle="Account Menu"
            brandSubtitle={user.email}
            items={sidebarItems}
            activeId={activeTab}
            onSelect={handleTabSelect}
          />

          <div className="bb-workspace-main">
            {/* 1. MY ORDERS TAB */}
            {activeTab === 'orders' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>My Orders</h2>
                    <p>Track live deliveries, view receipts, or reorder your favorites</p>
                  </div>
                  <Link to="/" className="bb-btn bb-btn-primary bb-btn-sm">
                    Order Food
                  </Link>
                </div>

                {ordersLoading ? (
                  <p style={{ color: '#6B7280' }}>Loading your order history...</p>
                ) : orders.length === 0 ? (
                  <div className="bb-empty-state">
                    <div className="bb-empty-state__icon">
                      <Package size={26} />
                    </div>
                    <h3>No orders placed yet</h3>
                    <p>Explore top-rated restaurants near you to place your first BiteBox order.</p>
                    <Link to="/" className="bb-btn bb-btn-primary">
                      Explore Restaurants
                    </Link>
                  </div>
                ) : (
                  <div className="bb-orders-stack">
                    {orders.map((ord) => (
                      <article key={ord._id || ord.orderId} className="bb-order-card">
                        <div className="bb-order-card__top">
                          <div>
                            <strong>{ord.items?.[0]?.restaurantName || 'BiteBox Partner Kitchen'}</strong>
                            <span className="bb-order-card__id">
                              {ord.orderId} • {new Date(ord.placedAt || ord.createdAt).toLocaleString()}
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
                            <span>Total:</span>
                            <strong>₹{ord.pricing?.grandTotal || ord.totalAmount}</strong>
                          </div>

                          <div className="bb-order-card__actions">
                            <button
                              type="button"
                              className="bb-btn bb-btn-ghost bb-btn-sm"
                              onClick={() => setSelectedOrder(ord)}
                            >
                              Order Details
                            </button>
                            <button
                              type="button"
                              className="bb-btn bb-btn-secondary bb-btn-sm"
                              onClick={() => handleReorder(ord)}
                            >
                              <RotateCcw size={14} /> Reorder
                            </button>
                            <Link
                              to={`/track-order/${ord.orderId}`}
                              className="bb-btn bb-btn-primary bb-btn-sm"
                            >
                              Track <ArrowRight size={14} />
                            </Link>
                          </div>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {/* 2. SAVED ADDRESSES TAB */}
            {activeTab === 'addresses' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Saved Addresses</h2>
                    <p>Manage delivery locations for quick one-tap checkout</p>
                  </div>
                  <button
                    type="button"
                    className="bb-btn bb-btn-primary bb-btn-sm"
                    onClick={() => setShowAddressPicker(true)}
                  >
                    <Plus size={15} /> Add New Address
                  </button>
                </div>

                {addresses.length > 0 ? (
                  <div className="bb-addr-grid">
                    {addresses.map((addr) => {
                      const id = addr._id || addr.id;
                      return (
                        <div key={id} className={`bb-addr-card ${addr.isDefault ? 'default' : ''}`}>
                          <div className="bb-addr-card__top">
                            <span className="bb-pill-badge">{addr.label || addr.tag || 'Home'}</span>
                            {addr.isDefault && (
                              <span className="bb-verified-pill">
                                <CheckCircle2 size={12} /> Default
                              </span>
                            )}
                          </div>
                          <strong>{addr.fullName || user.name}</strong>
                          <p>{addr.fullAddress || `${addr.addressLine}, ${addr.area}`}</p>
                          <small>
                            {addr.city} – {addr.pincode} • 📞 {addr.phone}
                          </small>
                          <div className="bb-addr-card__actions">
                            {!addr.isDefault && (
                              <button
                                type="button"
                                className="bb-btn bb-btn-secondary bb-btn-sm"
                                onClick={() => handleSetDefaultAddress(id)}
                              >
                                Set Default
                              </button>
                            )}
                            <button
                              type="button"
                              className="bb-btn bb-btn-ghost bb-btn-sm"
                              onClick={() => handleDeleteAddress(id)}
                            >
                              <Trash2 size={14} color="#DC2626" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <h3>No saved addresses</h3>
                    <p>Pin your delivery address on Google Maps for faster checkout.</p>
                    <button
                      type="button"
                      className="bb-btn bb-btn-primary"
                      onClick={() => setShowAddressPicker(true)}
                    >
                      <Plus size={16} /> Add Address
                    </button>
                  </div>
                )}
              </section>
            )}

            {/* 3. FAVORITES TAB */}
            {activeTab === 'favorites' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Favorite Restaurants</h2>
                    <p>Kitchens you&apos;ve bookmarked for quick ordering</p>
                  </div>
                </div>

                {favoriteRestaurants.length > 0 ? (
                  <div className="bb-rest-grid">
                    {favoriteRestaurants.map((rest) => (
                      <RestaurantCard key={rest.id} restaurant={rest} />
                    ))}
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <div className="bb-empty-state__icon">
                      <Heart size={26} />
                    </div>
                    <h3>No favorites saved yet</h3>
                    <p>Tap the heart icon on any restaurant card to save it here.</p>
                    <Link to="/" className="bb-btn bb-btn-primary">
                      Discover Restaurants
                    </Link>
                  </div>
                )}
              </section>
            )}

            {/* 4. PROFILE INFORMATION TAB */}
            {activeTab === 'profile' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Profile Information</h2>
                    <p>Keep your account name and avatar up to date</p>
                  </div>
                </div>

                {statusMsg && (
                  <div className="bb-inline-alert success" style={{ marginBottom: '16px' }}>
                    <CheckCircle2 size={16} /> <span>{statusMsg}</span>
                  </div>
                )}

                <form onSubmit={handleSaveProfile} className="bb-form-stack">
                  <div className="bb-form-field">
                    <label htmlFor="prof-name">Display Name</label>
                    <input
                      id="prof-name"
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      required
                    />
                  </div>

                  <div className="bb-form-field">
                    <label htmlFor="prof-email">Email Address</label>
                    <input id="prof-email" type="email" value={user.email} disabled />
                  </div>

                  <div className="bb-form-field">
                    <label htmlFor="prof-avatar">Profile Avatar URL</label>
                    <input
                      id="prof-avatar"
                      type="url"
                      value={profileImage}
                      onChange={(e) => setProfileImage(e.target.value)}
                      placeholder="https://..."
                    />
                  </div>

                  <button type="submit" className="bb-btn bb-btn-primary" disabled={isSaving}>
                    <Edit3 size={15} />
                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </form>
              </section>
            )}

            {/* 5. NOTIFICATIONS TAB */}
            {activeTab === 'notifications' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Notifications</h2>
                    <p>Real-time updates on your orders and account activity</p>
                  </div>
                </div>

                {orders.length > 0 ? (
                  <div className="bb-notif-list">
                    {orders.slice(0, 6).map((ord) => (
                      <Link
                        key={ord.orderId}
                        to={`/track-order/${ord.orderId}`}
                        className="bb-notif-card"
                      >
                        <Bell size={18} color="#FF7900" />
                        <div>
                          <strong>
                            Order {ord.orderId} is {ord.orderStatus.replace(/_/g, ' ')}
                          </strong>
                          <p>
                            {ord.items?.[0]?.restaurantName || 'Kitchen'} •{' '}
                            {new Date(ord.placedAt || ord.createdAt).toLocaleString()}
                          </p>
                        </div>
                        <ArrowRight size={15} />
                      </Link>
                    ))}
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <h3>No notifications right now</h3>
                    <p>Order updates and delivery alerts will appear here.</p>
                  </div>
                )}
              </section>
            )}

            {/* 6. ACCOUNT SETTINGS TAB */}
            {activeTab === 'settings' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Account Settings</h2>
                    <p>Configure communication preferences and display</p>
                  </div>
                </div>

                <div className="bb-settings-list">
                  <div className="bb-setting-row">
                    <div>
                      <strong>Theme Mode</strong>
                      <p>Clean Light Mode active across BiteBox</p>
                    </div>
                    <span className="bb-pill-badge">
                      <Sun size={13} /> Light Mode
                    </span>
                  </div>

                  <label className="bb-setting-row">
                    <div>
                      <strong>Live Order Status Alerts</strong>
                      <p>Show browser alerts when courier picks up your meal</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.orderAlerts}
                      onChange={() => toggleSetting('orderAlerts')}
                    />
                  </label>

                  <label className="bb-setting-row">
                    <div>
                      <strong>Promotional Email Deals</strong>
                      <p>Receive personalized weekend dining coupon codes</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.promoEmails}
                      onChange={() => toggleSetting('promoEmails')}
                    />
                  </label>

                  <label className="bb-setting-row">
                    <div>
                      <strong>WhatsApp Order Updates</strong>
                      <p>Receive delivery OTP &amp; bill summary via WhatsApp</p>
                    </div>
                    <input
                      type="checkbox"
                      checked={settings.whatsappUpdates}
                      onChange={() => toggleSetting('whatsappUpdates')}
                    />
                  </label>
                </div>
              </section>
            )}

            {/* 7. SUPPORT TAB */}
            {activeTab === 'support' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Customer Support</h2>
                    <p>24x7 assistance for order issues, refunds, and partner queries</p>
                  </div>
                </div>

                {supportTicketId && (
                  <div className="bb-inline-alert success" style={{ marginBottom: '16px' }}>
                    <CheckCircle2 size={16} />
                    <span>
                      Ticket <strong>{supportTicketId}</strong> submitted! Our support team will reply via email shortly.
                    </span>
                  </div>
                )}

                <form onSubmit={handleSupportSubmit} className="bb-form-stack">
                  <div className="bb-form-row-2">
                    <div className="bb-form-field">
                      <label htmlFor="sup-order">Order ID (Optional)</label>
                      <input
                        id="sup-order"
                        type="text"
                        placeholder="e.g. BB-2026-12345"
                        value={supportForm.orderId}
                        onChange={(e) => setSupportForm({ ...supportForm, orderId: e.target.value })}
                      />
                    </div>
                    <div className="bb-form-field">
                      <label htmlFor="sup-topic">Issue Category</label>
                      <select
                        id="sup-topic"
                        value={supportForm.topic}
                        onChange={(e) => setSupportForm({ ...supportForm, topic: e.target.value })}
                      >
                        <option>Delivery Delay</option>
                        <option>Missing / Wrong Item</option>
                        <option>Payment / Refund</option>
                        <option>Coupon Not Working</option>
                        <option>General Feedback</option>
                      </select>
                    </div>
                  </div>

                  <div className="bb-form-field">
                    <label htmlFor="sup-msg">How can we help?</label>
                    <textarea
                      id="sup-msg"
                      rows={4}
                      required
                      placeholder="Describe your issue..."
                      value={supportForm.message}
                      onChange={(e) => setSupportForm({ ...supportForm, message: e.target.value })}
                    />
                  </div>

                  <button type="submit" className="bb-btn bb-btn-primary">
                    <Send size={15} /> Submit Support Ticket
                  </button>
                </form>
              </section>
            )}
          </div>
        </div>
      </div>

      {/* Order Details Modal */}
      {selectedOrder && (
        <div className="bb-modal-backdrop" onClick={() => setSelectedOrder(null)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} style={{ maxWidth: '520px' }}>
            <div className="bb-modal__header">
              <div>
                <h3>Order Details • {selectedOrder.orderId}</h3>
                <p>{new Date(selectedOrder.placedAt || selectedOrder.createdAt).toLocaleString()}</p>
              </div>
              <button type="button" className="bb-modal__close" onClick={() => setSelectedOrder(null)}>
                ✕
              </button>
            </div>
            <div className="bb-modal__body">
              <div className="bb-order-detail-list">
                {selectedOrder.items?.map((i, idx) => (
                  <div key={idx} className="bb-order-detail-row">
                    <span>
                      {i.name} × {i.quantity}
                    </span>
                    <strong>₹{i.price * i.quantity}</strong>
                  </div>
                ))}
              </div>
              <div className="bb-order-detail-summary">
                <div>
                  <span>Delivering To</span>
                  <small>
                    {selectedOrder.deliveryAddress?.fullName},{' '}
                    {selectedOrder.deliveryAddress?.addressLine},{' '}
                    {selectedOrder.deliveryAddress?.area}, {selectedOrder.deliveryAddress?.city} –{' '}
                    {selectedOrder.deliveryAddress?.pincode}
                  </small>
                </div>
                <div className="bb-order-detail-row total">
                  <strong>Grand Total ({selectedOrder.paymentMethod?.toUpperCase()})</strong>
                  <strong>₹{selectedOrder.pricing?.grandTotal || 0}</strong>
                </div>
              </div>
              <div style={{ display: 'flex', gap: '10px', marginTop: '16px' }}>
                <button
                  type="button"
                  className="bb-btn bb-btn-secondary"
                  style={{ flex: 1 }}
                  onClick={() => handleReorder(selectedOrder)}
                >
                  Reorder Items
                </button>
                <Link
                  to={`/track-order/${selectedOrder.orderId}`}
                  className="bb-btn bb-btn-primary"
                  style={{ flex: 1 }}
                >
                  Track Live
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Google Maps Address Picker */}
      <DeliveryLocationPicker
        isOpen={showAddressPicker}
        onClose={() => setShowAddressPicker(false)}
        onAddressSaved={handleSaveNewAddress}
      />

      <Footer />
    </main>
  );
}
