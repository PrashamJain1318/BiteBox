import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import {
  LayoutDashboard,
  Store,
  Package,
  Users,
  MapPin,
  Tag,
  CreditCard,
  BarChart3,
  Settings,
  RefreshCw,
  IndianRupee,
  ShoppingBag,
  AlertCircle,
  Download,
  CheckCircle2,
  Sun,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import { apiFetch } from '../api/apiConfig';
import Sidebar from '../components/layout/Sidebar';
import AdminCoupons from './AdminCoupons';
import Footer from '../components/layout/Footer';

const PIE_COLORS = ['#FF7900', '#3B82F6', '#F59E0B', '#8B5CF6', '#16A34A', '#DC2626'];

export default function AdminDashboard() {
  const [activeSection, setActiveSection] = useState('dashboard');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  const fetchOverview = useCallback(async () => {
    try {
      setLoading(true);
      setErrorMsg('');
      const res = await apiFetch('/admin/dashboard');
      const json = await res.json();
      if (json.success) {
        setData(json);
      } else {
        setErrorMsg(json.message || 'Unable to load admin analytics.');
      }
    } catch {
      setErrorMsg('Cannot reach backend API server on port 5002.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const handleOrderStatusChange = async (orderId, nextStatus) => {
    try {
      const res = await apiFetch(`/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      const json = await res.json();
      if (json.success) {
        fetchOverview();
      }
    } catch {
      // ignore
    }
  };

  const handleDownloadCsvReport = () => {
    const rows = [
      ['Order ID', 'Restaurant', 'Customer', 'City', 'Amount (INR)', 'Payment', 'Status'],
      ...(data?.recentOrders || []).map((o) => [
        o.orderId,
        o.items?.[0]?.restaurantName || 'Kitchen',
        o.deliveryAddress?.fullName || 'Customer',
        o.deliveryAddress?.city || '-',
        o.pricing?.grandTotal || 0,
        o.paymentMethod || 'cod',
        o.orderStatus || 'placed',
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `bitebox-admin-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const sidebarItems = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'restaurants', label: 'Restaurants', icon: Store, badge: data?.overview?.activeRestaurants },
    { id: 'orders', label: 'Orders', icon: Package, badge: data?.overview?.totalOrders },
    { id: 'users', label: 'Users', icon: Users, badge: data?.overview?.registeredUsers },
    { id: 'cities', label: 'Cities and Zones', icon: MapPin, badge: data?.overview?.supportedCitiesCount },
    { id: 'offers', label: 'Offers and Coupons', icon: Tag },
    { id: 'payments', label: 'Payments and Settlements', icon: CreditCard },
    { id: 'reports', label: 'Reports', icon: BarChart3 },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const overview = data?.overview || {
    totalOrders: 0,
    totalRevenue: 0,
    activeRestaurants: 0,
    registeredUsers: 0,
    supportedCitiesCount: 11,
  };

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        <div className="bb-dashboard-header">
          <div>
            <span className="bb-pill-badge">BITEBOX ADMIN CONSOLE</span>
            <h1>Platform Operations &amp; Analytics</h1>
            <p>Monitor live orders, partner kitchens, cities, settlements, and promotional campaigns</p>
          </div>
          <div className="bb-dashboard-header__actions">
            <Link to="/partner" className="bb-btn bb-btn-secondary bb-btn-sm">
              <Store size={15} /> Partner View
            </Link>
            <button type="button" className="bb-btn bb-btn-primary bb-btn-sm" onClick={fetchOverview}>
              <RefreshCw size={15} /> Refresh Data
            </button>
          </div>
        </div>

        {/* Dev / Live Mode Notice */}
        {data && (
          <div className={`bb-inline-alert ${data.isDbConnected ? 'success' : 'warning'}`} style={{ marginBottom: '20px' }}>
            {data.isDbConnected ? <CheckCircle2 size={16} /> : <AlertCircle size={16} />}
            <span>
              {data.isDbConnected
                ? 'Connected to live MongoDB cluster — metrics reflect real persisted records.'
                : 'Development Mode (In-Memory Store) — displaying actual session orders and configured city kitchens without fabricated metrics.'}
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="bb-inline-alert error" style={{ marginBottom: '20px' }}>
            <AlertCircle size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        <div className="bb-workspace-layout">
          <Sidebar
            brandTitle="Admin Control"
            brandSubtitle="Light Workspace"
            brandIcon={<LayoutDashboard size={18} />}
            items={sidebarItems}
            activeId={activeSection}
            onSelect={setActiveSection}
          />

          <div className="bb-workspace-main">
            {/* 1. DASHBOARD OVERVIEW */}
            {activeSection === 'dashboard' && (
              <>
                <div className="bb-kpi-grid">
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon orange">
                      <ShoppingBag size={20} />
                    </div>
                    <div>
                      <span>Total Orders</span>
                      <strong>{loading ? '...' : overview.totalOrders}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon green">
                      <IndianRupee size={20} />
                    </div>
                    <div>
                      <span>Total Revenue</span>
                      <strong>{loading ? '...' : `₹${overview.totalRevenue.toLocaleString('en-IN')}`}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon blue">
                      <Store size={20} />
                    </div>
                    <div>
                      <span>Active Restaurants</span>
                      <strong>{loading ? '...' : overview.activeRestaurants}</strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon purple">
                      <Users size={20} />
                    </div>
                    <div>
                      <span>Registered Users</span>
                      <strong>{loading ? '...' : overview.registeredUsers}</strong>
                    </div>
                  </div>
                </div>

                {/* Charts Row */}
                <div className="bb-charts-grid">
                  <section className="bb-panel">
                    <div className="bb-panel__header">
                      <div>
                        <h3>Order &amp; Revenue Trends</h3>
                        <p>Aggregated directly from live platform orders</p>
                      </div>
                    </div>
                    {data?.orderTrends?.length > 0 ? (
                      <div style={{ width: '100%', height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <AreaChart data={data.orderTrends}>
                            <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                            <XAxis dataKey="date" stroke="#6B7280" fontSize={12} />
                            <YAxis stroke="#6B7280" fontSize={12} />
                            <Tooltip />
                            <Area
                              type="monotone"
                              dataKey="revenue"
                              name="Revenue (₹)"
                              stroke="#FF7900"
                              fill="#FFF1E6"
                              strokeWidth={2.5}
                            />
                          </AreaChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="bb-empty-mini" style={{ padding: '48px 16px' }}>
                        <p>No orders recorded yet.</p>
                        <small>Place a customer order to visualize live order &amp; revenue trends here.</small>
                      </div>
                    )}
                  </section>

                  <section className="bb-panel">
                    <div className="bb-panel__header">
                      <div>
                        <h3>Order Status Distribution</h3>
                        <p>Breakdown of current lifecycle stages</p>
                      </div>
                    </div>
                    {data?.statusDistribution?.length > 0 ? (
                      <div style={{ width: '100%', height: 260 }}>
                        <ResponsiveContainer width="100%" height="100%">
                          <PieChart>
                            <Pie
                              data={data.statusDistribution}
                              dataKey="value"
                              nameKey="name"
                              cx="50%"
                              cy="50%"
                              innerRadius={52}
                              outerRadius={84}
                              paddingAngle={3}
                            >
                              {data.statusDistribution.map((entry, idx) => (
                                <Cell key={entry.status} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                              ))}
                            </Pie>
                            <Tooltip />
                            <Legend />
                          </PieChart>
                        </ResponsiveContainer>
                      </div>
                    ) : (
                      <div className="bb-empty-mini" style={{ padding: '48px 16px' }}>
                        <p>No active status breakdown available.</p>
                        <small>Status counts appear automatically once orders are placed.</small>
                      </div>
                    )}
                  </section>
                </div>

                {/* Recent Orders & Top Restaurants */}
                <div className="bb-charts-grid">
                  <section className="bb-panel">
                    <div className="bb-panel__header">
                      <h3>Recent Orders</h3>
                      <button
                        type="button"
                        className="bb-view-all-link"
                        onClick={() => setActiveSection('orders')}
                      >
                        Manage All
                      </button>
                    </div>
                    {data?.recentOrders?.length > 0 ? (
                      <div className="bb-table-wrap">
                        <table className="bb-table">
                          <thead>
                            <tr>
                              <th>Order ID</th>
                              <th>Restaurant</th>
                              <th>Total</th>
                              <th>Status</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.recentOrders.slice(0, 6).map((ord) => (
                              <tr key={ord.orderId}>
                                <td>
                                  <Link to={`/track-order/${ord.orderId}`} className="bb-table-link">
                                    {ord.orderId}
                                  </Link>
                                </td>
                                <td>{ord.items?.[0]?.restaurantName || 'Partner Kitchen'}</td>
                                <td>₹{ord.pricing?.grandTotal || 0}</td>
                                <td>
                                  <span className={`bb-status-pill status-${ord.orderStatus}`}>
                                    {ord.orderStatus.replace(/_/g, ' ')}
                                  </span>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="bb-empty-mini">
                        <p>No recent orders yet.</p>
                      </div>
                    )}
                  </section>

                  <section className="bb-panel">
                    <div className="bb-panel__header">
                      <h3>Top Restaurants by Revenue</h3>
                    </div>
                    {data?.topRestaurants?.length > 0 ? (
                      <div className="bb-table-wrap">
                        <table className="bb-table">
                          <thead>
                            <tr>
                              <th>Restaurant</th>
                              <th>Orders</th>
                              <th>Revenue</th>
                            </tr>
                          </thead>
                          <tbody>
                            {data.topRestaurants.map((r) => (
                              <tr key={r.name}>
                                <td><strong>{r.name}</strong></td>
                                <td>{r.orders}</td>
                                <td>₹{Math.round(r.revenue)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    ) : (
                      <div className="bb-empty-mini">
                        <p>No restaurant revenue recorded yet.</p>
                      </div>
                    )}
                  </section>
                </div>
              </>
            )}

            {/* 2. RESTAURANTS */}
            {activeSection === 'restaurants' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Partner Restaurants ({data?.restaurants?.length || 0})</h2>
                    <p>Active dining &amp; cloud kitchen outlets across India</p>
                  </div>
                </div>
                <div className="bb-table-wrap">
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>Name</th>
                        <th>City</th>
                        <th>Cuisine</th>
                        <th>Rating</th>
                        <th>Menu</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.restaurants || []).map((r) => (
                        <tr key={r.id}>
                          <td>
                            <Link to={`/restaurant/${r.id}`} className="bb-table-link">
                              {r.name}
                            </Link>
                          </td>
                          <td>{r.city}</td>
                          <td>{r.cuisine}</td>
                          <td>★ {r.rating}</td>
                          <td>{r.menuCount} dishes</td>
                          <td>
                            <span className={`bb-status-pill ${r.isAvailable ? 'status-delivered' : 'status-cancelled'}`}>
                              {r.isAvailable ? 'Online' : 'Paused'}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 3. ORDERS */}
            {activeSection === 'orders' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>All Platform Orders ({data?.recentOrders?.length || 0})</h2>
                    <p>Monitor fulfillment status and inspect live deliveries</p>
                  </div>
                </div>
                {data?.recentOrders?.length > 0 ? (
                  <div className="bb-table-wrap">
                    <table className="bb-table">
                      <thead>
                        <tr>
                          <th>Order ID</th>
                          <th>Customer</th>
                          <th>City</th>
                          <th>Amount</th>
                          <th>Payment</th>
                          <th>Update Status</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.recentOrders.map((ord) => (
                          <tr key={ord.orderId}>
                            <td>
                              <Link to={`/track-order/${ord.orderId}`} className="bb-table-link">
                                {ord.orderId}
                              </Link>
                            </td>
                            <td>{ord.deliveryAddress?.fullName || 'Customer'}</td>
                            <td>{ord.deliveryAddress?.city || '-'}</td>
                            <td>₹{ord.pricing?.grandTotal || 0}</td>
                            <td>{ord.paymentMethod?.toUpperCase()}</td>
                            <td>
                              <select
                                className="bb-select-pill"
                                value={ord.orderStatus}
                                onChange={(e) => handleOrderStatusChange(ord.orderId, e.target.value)}
                              >
                                <option value="placed">Placed</option>
                                <option value="confirmed">Confirmed</option>
                                <option value="preparing">Preparing</option>
                                <option value="out_for_delivery">Out for Delivery</option>
                                <option value="delivered">Delivered</option>
                                <option value="cancelled">Cancelled</option>
                              </select>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <h3>No orders found</h3>
                    <p>Customer orders placed via Checkout will immediately appear here.</p>
                  </div>
                )}
              </section>
            )}

            {/* 4. USERS */}
            {activeSection === 'users' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Registered Users ({data?.users?.length || 0})</h2>
                    <p>Accounts stored in BiteBox authentication system</p>
                  </div>
                </div>
                {data?.users?.length > 0 ? (
                  <div className="bb-table-wrap">
                    <table className="bb-table">
                      <thead>
                        <tr>
                          <th>Name</th>
                          <th>Email</th>
                          <th>Auth Provider</th>
                          <th>Role</th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.users.map((u, idx) => (
                          <tr key={u._id || idx}>
                            <td><strong>{u.name}</strong></td>
                            <td>{u.email}</td>
                            <td>{u.provider || 'local'}</td>
                            <td>
                              <span className="bb-pill-badge">{u.role || 'user'}</span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <div className="bb-empty-state">
                    <h3>No user records loaded</h3>
                    <p>Sign up or log in with an account to view registered user entries.</p>
                  </div>
                )}
              </section>
            )}

            {/* 5. CITIES & ZONES */}
            {activeSection === 'cities' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Cities &amp; Delivery Zones ({data?.cities?.length || 0})</h2>
                    <p>Multi-city Indian network configuration</p>
                  </div>
                </div>
                <div className="bb-table-wrap">
                  <table className="bb-table">
                    <thead>
                      <tr>
                        <th>City</th>
                        <th>State</th>
                        <th>Delivery Zones</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(data?.cities || []).map((c) => (
                        <tr key={c.slug}>
                          <td><strong>{c.name}</strong></td>
                          <td>{c.state}</td>
                          <td>{(c.popularAreas || []).join(', ')}</td>
                          <td>
                            <span className="bb-status-pill status-delivered">Active</span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* 6. OFFERS & COUPONS */}
            {activeSection === 'offers' && (
              <section className="bb-panel">
                <AdminCoupons embedded />
              </section>
            )}

            {/* 7. PAYMENTS & SETTLEMENTS */}
            {activeSection === 'payments' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Payments &amp; Settlements</h2>
                    <p>Breakdown by Razorpay online vs. Cash on Delivery orders</p>
                  </div>
                </div>
                <div className="bb-kpi-grid" style={{ marginBottom: '20px' }}>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon green">
                      <CreditCard size={18} />
                    </div>
                    <div>
                      <span>Online Settled</span>
                      <strong>
                        ₹
                        {(data?.recentOrders || [])
                          .filter((o) => o.paymentMethod !== 'cod' && o.orderStatus !== 'cancelled')
                          .reduce((s, o) => s + (o.pricing?.grandTotal || 0), 0)}
                      </strong>
                    </div>
                  </div>
                  <div className="bb-kpi-card">
                    <div className="bb-kpi-card__icon orange">
                      <IndianRupee size={18} />
                    </div>
                    <div>
                      <span>COD Collections</span>
                      <strong>
                        ₹
                        {(data?.recentOrders || [])
                          .filter((o) => o.paymentMethod === 'cod' && o.orderStatus !== 'cancelled')
                          .reduce((s, o) => s + (o.pricing?.grandTotal || 0), 0)}
                      </strong>
                    </div>
                  </div>
                </div>
                {data?.recentOrders?.length === 0 && (
                  <div className="bb-empty-mini">
                    <p>No payment transactions yet.</p>
                  </div>
                )}
              </section>
            )}

            {/* 8. REPORTS */}
            {activeSection === 'reports' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Export Platform Reports</h2>
                    <p>Download CSV summaries of real orders &amp; revenue</p>
                  </div>
                  <button type="button" className="bb-btn bb-btn-primary" onClick={handleDownloadCsvReport}>
                    <Download size={16} /> Export CSV Report
                  </button>
                </div>
                <p style={{ color: '#6B7280', fontSize: '0.92rem' }}>
                  Currently {overview.totalOrders} orders and ₹{overview.totalRevenue} total revenue ready for export.
                </p>
              </section>
            )}

            {/* 9. SETTINGS */}
            {activeSection === 'settings' && (
              <section className="bb-panel">
                <div className="bb-panel__header">
                  <div>
                    <h2>Admin Workspace Settings</h2>
                    <p>Platform display &amp; environment details</p>
                  </div>
                </div>
                <div className="bb-settings-list">
                  <div className="bb-setting-row">
                    <div>
                      <strong>Theme Mode</strong>
                      <p>Strict Light Mode enabled across Admin Console</p>
                    </div>
                    <span className="bb-pill-badge">
                      <Sun size={13} /> Light Mode
                    </span>
                  </div>
                  <div className="bb-setting-row">
                    <div>
                      <strong>Backend Persistence</strong>
                      <p>MongoDB + Resilient In-Memory Fallback</p>
                    </div>
                    <span className="bb-status-pill status-delivered">Operational</span>
                  </div>
                </div>
              </section>
            )}
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
