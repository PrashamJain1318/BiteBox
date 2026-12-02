import { useState, useEffect, useCallback } from 'react';
import { useParams, Link } from 'react-router-dom';
import {
  Check,
  Clock,
  ChefHat,
  Bike,
  PartyPopper,
  ClipboardCheck,
  MapPin,
  Phone,
  HelpCircle,
  Info,
  Store,
  RotateCcw,
  Star,
  Package,
  ArrowRight,
  Sliders,
} from 'lucide-react';
import { apiFetch, API_BASE_URL } from '../api/apiConfig';
import LiveTrackingMap from './LiveTrackingMap';
import Footer from '../components/layout/Footer';
import { formatEtaClockTime } from '../utils/polyline';
import '../style.css';

export default function TrackOrderPage() {
  const { orderId } = useParams();

  const [order, setOrder] = useState(null);
  const [tracking, setTracking] = useState(null);
  const [allOrders, setAllOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeStep, setActiveStep] = useState(1);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [isDemoAdvancing, setIsDemoAdvancing] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const getStepNumber = (status) => {
    switch (status) {
      case 'placed':
        return 1;
      case 'confirmed':
        return 2;
      case 'preparing':
        return 3;
      case 'out_for_delivery':
        return 4;
      case 'delivered':
        return 5;
      case 'cancelled':
        return 0;
      default:
        return 1;
    }
  };

  const fetchTrackingData = useCallback(async () => {
    if (!orderId) return;

    try {
      const res = await apiFetch(`/orders/${orderId}/tracking`);
      const data = await res.json();

      if (data.success && data.data) {
        setTracking(data.data);
        if (data.order) setOrder(data.order);
        const step = getStepNumber(data.data.orderStatus);
        setActiveStep(step);
        if (typeof data.data.remainingSeconds === 'number') {
          setRemainingSeconds(data.data.remainingSeconds);
        }
        return data.data;
      }

      const resOrder = await apiFetch(`/orders/${orderId}`);
      const dataOrder = await resOrder.json();
      if (dataOrder.success && dataOrder.order) {
        setOrder(dataOrder.order);
        if (dataOrder.tracking) {
          setTracking(dataOrder.tracking);
          setActiveStep(getStepNumber(dataOrder.tracking.orderStatus));
          if (typeof dataOrder.tracking.remainingSeconds === 'number') {
            setRemainingSeconds(dataOrder.tracking.remainingSeconds);
          }
        } else {
          setActiveStep(getStepNumber(dataOrder.order.orderStatus));
        }
      }
    } catch (err) {
      console.warn('Order tracking fetch notice:', err.message);
    }
  }, [orderId]);

  useEffect(() => {
    if (orderId) {
      setLoading(true);
      fetchTrackingData().finally(() => setLoading(false));
    } else {
      apiFetch('/orders/my-orders')
        .then((res) => res.json())
        .then((data) => {
          if (data.success && data.orders) {
            setAllOrders(data.orders);
          }
        })
        .catch((err) => console.warn(err))
        .finally(() => setLoading(false));
    }
  }, [orderId, fetchTrackingData]);

  useEffect(() => {
    if (!orderId) return;
    const pollInterval = setInterval(() => {
      if (activeStep === 5 || activeStep === 0) return;
      fetchTrackingData();
    }, 3500);
    return () => clearInterval(pollInterval);
  }, [orderId, activeStep, fetchTrackingData]);

  // Real-time SSE subscription for immediate GPS / status / route updates
  useEffect(() => {
    if (!orderId || typeof EventSource === 'undefined') return;
    if (activeStep === 5 || activeStep === 0) return;

    let source;
    try {
      source = new EventSource(`${API_BASE_URL}/orders/${orderId}/tracking/stream`, {
        withCredentials: true,
      });
      source.onmessage = (event) => {
        try {
          const parsed = JSON.parse(event.data);
          if (parsed?.data) {
            setTracking(parsed.data);
            setActiveStep(getStepNumber(parsed.data.orderStatus));
            if (typeof parsed.data.remainingSeconds === 'number') {
              setRemainingSeconds(parsed.data.remainingSeconds);
            }
          }
        } catch {
          // ignore malformed SSE frame
        }
      };
    } catch {
      // Fallback polling handles updates automatically
    }

    return () => {
      if (source) source.close();
    };
  }, [orderId, activeStep]);

  useEffect(() => {
    if (remainingSeconds <= 0 || activeStep === 5 || activeStep === 0) return;
    const secondTimer = setInterval(() => {
      setRemainingSeconds((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(secondTimer);
  }, [remainingSeconds, activeStep]);

  const formatCountdown = (totalSecs) => {
    if (activeStep === 5) return 'Delivered • Enjoy your meal!';
    if (activeStep === 0) return 'Order Cancelled';
    if (tracking && tracking.etaAvailable === false && tracking.routeStatus !== 'ready') {
      return 'Calculating road ETA...';
    }
    if (totalSecs <= 0) return 'Arriving momentarily...';
    const mins = Math.floor(totalSecs / 60);
    const secs = totalSecs % 60;
    const arrivalClock = formatEtaClockTime(
      tracking?.estimatedDeliveryAt || Date.now() + totalSecs * 1000
    );
    const countdownStr = `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')} mins`;
    return arrivalClock ? `${arrivalClock} (${countdownStr})` : countdownStr;
  };

  const handleRouteResolved = useCallback(
    async (resolvedRoute) => {
      if (!orderId || !resolvedRoute) return;
      try {
        const res = await apiFetch(`/orders/${orderId}/route/recalculate`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ resolvedRoute }),
        });
        const data = await res.json();
        if (data.success && data.data) {
          setTracking(data.data);
          if (typeof data.data.remainingSeconds === 'number') {
            setRemainingSeconds(data.data.remainingSeconds);
          }
        }
      } catch {
        // Local client route still renders cleanly in LiveTrackingMap
      }
    },
    [orderId]
  );

  const handleRetryRoute = useCallback(async () => {
    if (!orderId) return;
    try {
      const res = await apiFetch(`/orders/${orderId}/route/recalculate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (data.data) {
        setTracking(data.data);
        if (typeof data.data.remainingSeconds === 'number') {
          setRemainingSeconds(data.data.remainingSeconds);
        }
      }
    } catch {
      // LiveTrackingMap also attempts Google Maps JS routing & shows retry error
    }
  }, [orderId]);

  const handleDemoAdvance = async (targetStatus) => {
    if (!orderId || isDemoAdvancing) return;
    setIsDemoAdvancing(true);
    setErrorMsg('');
    try {
      const res = await apiFetch(`/orders/${orderId}/demo-advance`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetStatus }),
      });
      const data = await res.json();
      if (data.success) {
        await fetchTrackingData();
      } else {
        setErrorMsg(data.message || 'Failed to advance demo status.');
      }
    } catch (err) {
      setErrorMsg(err.message || 'Network error advancing demo.');
    } finally {
      setIsDemoAdvancing(false);
    }
  };

  if (loading) {
    return (
      <main className="bb-page-shell">
        <div className="bb-container">
          <div className="bb-loading-state">
            <div className="status-spinner" />
            <p>Fetching order status from BiteBox Kitchen Network...</p>
          </div>
        </div>
      </main>
    );
  }

  // ORDER HISTORY VIEW (/my-orders)
  if (!orderId) {
    return (
      <main className="bb-page-shell">
        <div className="bb-container" style={{ maxWidth: '920px' }}>
          <div className="bb-page-top-bar">
            <div>
              <h1>My Orders</h1>
              <p>Track active deliveries and review past BiteBox meals</p>
            </div>
            <Link to="/profile?tab=orders" className="bb-btn bb-btn-secondary bb-btn-sm">
              Account Hub
            </Link>
          </div>

          {allOrders.length === 0 ? (
            <div className="bb-empty-state" style={{ marginBottom: '48px' }}>
              <div className="bb-empty-state__icon">
                <Package size={28} />
              </div>
              <h3>No orders placed yet</h3>
              <p>Place an order from your favorite restaurant to track delivery progress here.</p>
              <Link to="/" className="bb-btn bb-btn-primary">
                Browse Restaurants
              </Link>
            </div>
          ) : (
            <div className="bb-orders-stack" style={{ marginBottom: '48px' }}>
              {allOrders.map((ord) => (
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
                    {ord.items.map((i, idx) => (
                      <span key={idx} className="bb-dish-chip">
                        {i.name} × {i.quantity}
                      </span>
                    ))}
                  </div>

                  <div className="bb-order-card__footer">
                    <div className="bb-order-card__total">
                      <span>Grand Total:</span>
                      <strong>₹{ord.pricing?.grandTotal || ord.totalAmount}</strong>
                      <span className={`bb-pay-pill ${ord.paymentStatus}`}>
                        {ord.paymentStatus?.toUpperCase()}
                      </span>
                    </div>
                    <Link to={`/track-order/${ord.orderId}`} className="bb-btn bb-btn-primary bb-btn-sm">
                      <span>Track Order</span>
                      <ArrowRight size={14} />
                    </Link>
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
        <Footer />
      </main>
    );
  }

  // SINGLE ORDER TRACKING VIEW
  const partner = tracking?.deliveryPartner || order?.deliveryPartner;
  const restaurantName = order?.items?.[0]?.restaurantName || tracking?.restaurant?.name || 'BiteBox Partner Kitchen';
  const isSimulated = tracking?.isSimulated !== false;

  const steps = [
    { num: 1, label: 'Order Placed', sub: 'Received by BiteBox', icon: ClipboardCheck },
    { num: 2, label: 'Order Confirmed', sub: 'Confirmed by Kitchen', icon: Check },
    { num: 3, label: 'Preparing Food', sub: 'Chef is cooking', icon: ChefHat },
    { num: 4, label: 'Out for Delivery', sub: 'On the way to you', icon: Bike },
    { num: 5, label: 'Delivered', sub: 'Enjoy your meal', icon: PartyPopper },
  ];

  return (
    <main className="bb-page-shell">
      <div className="bb-container" style={{ maxWidth: '1040px' }}>
        <div className="bb-track-card">
          {/* Header */}
          <div className="bb-track-header">
            <div>
              <div className="bb-track-eyebrow-row">
                <span className="bb-pill-badge">
                  <Clock size={13} /> ETA: {formatCountdown(remainingSeconds)}
                </span>
                {isSimulated ? (
                  <span className="bb-sim-badge">
                    <Info size={13} /> SIMULATED DEMO TRACKING
                  </span>
                ) : (
                  <span className="bb-sim-badge live-gps">
                    <Info size={13} /> LIVE GPS TRACKING
                  </span>
                )}
              </div>
              <h1 className="bb-track-title">Order {order?.orderId || orderId}</h1>
              <p className="bb-track-sub">
                <Store size={15} /> Prepared by <strong>{restaurantName}</strong>
              </p>
            </div>

            <div className="bb-track-header__actions">
              <Link to="/profile?tab=support" className="bb-btn bb-btn-secondary bb-btn-sm">
                <HelpCircle size={15} />
                <span>Contact Support</span>
              </Link>
              <Link to="/my-orders" className="bb-btn bb-btn-ghost bb-btn-sm">
                All Orders
              </Link>
            </div>
          </div>

          {/* 5-Step Progress Timeline (Green = Completed, Orange = Active) */}
          <div className="bb-stepper" aria-label="Order Status Timeline">
            {steps.map((s) => {
              const isCompleted = activeStep > s.num || activeStep === 5;
              const isCurrent = activeStep === s.num && activeStep < 5;
              const StepIcon = s.icon;
              return (
                <div
                  key={s.num}
                  className={`bb-stepper-node ${isCompleted ? 'completed' : ''} ${
                    isCurrent ? 'active' : ''
                  }`}
                >
                  <div className="bb-stepper-circle">
                    {isCompleted ? <Check size={18} strokeWidth={2.6} /> : <StepIcon size={18} />}
                  </div>
                  <div className="bb-stepper-text">
                    <strong>{s.label}</strong>
                    <span>{s.sub}</span>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Map & Route View */}
          <section className="bb-track-map-card">
            <div className="bb-track-map-card__header">
              <div>
                <h3>Live Delivery Map</h3>
                <p>
                  {isSimulated
                    ? 'Demo mode: Delivery partner movement is simulated along the actual Google Maps road route.'
                    : 'Live GPS tracking: Displaying delivery partner coordinates and active road route.'}
                </p>
              </div>
            </div>

            <LiveTrackingMap
              tracking={tracking}
              activeStep={activeStep}
              orderId={orderId}
              onRouteResolved={handleRouteResolved}
              onRetryRoute={handleRetryRoute}
            />
          </section>

          {/* Delivery Partner Section */}
          {partner ? (
            <div className="bb-partner-card assigned">
              <div className="bb-partner-card__left">
                <div className="bb-partner-avatar">
                  <Bike size={22} color="#FF7900" />
                </div>
                <div>
                  <div className="bb-partner-name-row">
                    <h4>{partner.name}</h4>
                    <span className="bb-verified-pill">Assigned Valet</span>
                  </div>
                  <p>
                    <Star size={13} fill="#16A34A" color="#16A34A" /> {partner.rating || 4.8} Rating •{' '}
                    {partner.completedDeliveries || 1200}+ deliveries • {partner.vehicle || 'Scooter'}
                  </p>
                </div>
              </div>
              <a href={`tel:${partner.phone}`} className="bb-btn bb-btn-secondary bb-btn-sm">
                <Phone size={15} />
                <span>Call Partner</span>
              </a>
            </div>
          ) : (
            <div className="bb-partner-card searching">
              <div className="bb-partner-card__left">
                <div className="bb-partner-avatar searching">
                  <Clock size={22} color="#FF7900" />
                </div>
                <div>
                  <h4>Assigning Delivery Partner...</h4>
                  <p>Matching an available courier near {restaurantName}.</p>
                </div>
              </div>
              <span className="bb-pill-badge">Searching...</span>
            </div>
          )}

          {/* Dishes + Delivery Address Breakdown */}
          <div className="bb-track-details-grid">
            <div className="bb-track-box">
              <h3>Ordered Dishes</h3>
              <ul className="bb-track-items-ul">
                {order?.items?.map((item, idx) => (
                  <li key={idx}>
                    <div>
                      <strong>{item.name}</strong>
                      <span>Qty: {item.quantity}</span>
                    </div>
                    <strong>₹{item.price * item.quantity}</strong>
                  </li>
                ))}
              </ul>
              <div className="bb-track-grand-row">
                <span>Grand Total ({order?.paymentMethod?.toUpperCase() || 'COD'})</span>
                <strong>₹{order?.pricing?.grandTotal || 0}</strong>
              </div>
            </div>

            <div className="bb-track-box">
              <h3>Delivery Destination</h3>
              <div className="bb-track-addr">
                <p className="bb-track-addr__name">
                  <MapPin size={15} color="#FF7900" />
                  <strong>{order?.deliveryAddress?.fullName}</strong>
                  <span>{order?.deliveryAddress?.tag || 'Home'}</span>
                </p>
                <p>
                  {order?.deliveryAddress?.addressLine}, {order?.deliveryAddress?.area}
                </p>
                <p>
                  {order?.deliveryAddress?.city} – {order?.deliveryAddress?.pincode}
                </p>
                <p>Phone: {order?.deliveryAddress?.phone}</p>
              </div>
              <div className="bb-track-pay-row">
                <span>Payment Status:</span>
                <span className={`bb-pay-pill ${order?.paymentStatus || 'unpaid'}`}>
                  {(order?.paymentStatus || 'unpaid').toUpperCase()}
                </span>
              </div>
            </div>
          </div>

          {/* Demo Simulation Controls */}
          <div className="bb-demo-controls">
            <div className="bb-demo-controls__head">
              <Sliders size={15} color="#FF7900" />
              <strong>Demo Simulation Controls</strong>
              <span>Jump between simulated stages to test the 5-step tracker:</span>
            </div>
            {errorMsg && <p className="bb-inline-alert error">{errorMsg}</p>}
            <div className="bb-demo-controls__btns">
              {[
                { key: 'placed', label: '1. Placed' },
                { key: 'confirmed', label: '2. Confirmed' },
                { key: 'preparing', label: '3. Preparing' },
                { key: 'out_for_delivery', label: '4. Out for Delivery' },
                { key: 'delivered', label: '5. Delivered' },
              ].map((btn, idx) => (
                <button
                  key={btn.key}
                  type="button"
                  className={`bb-filter-pill ${activeStep === idx + 1 ? 'active' : ''}`}
                  onClick={() => handleDemoAdvance(btn.key)}
                  disabled={isDemoAdvancing}
                >
                  {btn.label}
                </button>
              ))}
              <button
                type="button"
                className="bb-filter-pill clear"
                onClick={() => handleDemoAdvance('reset')}
                disabled={isDemoAdvancing}
              >
                <RotateCcw size={13} /> Reset
              </button>
            </div>
          </div>
        </div>
      </div>
      <Footer />
    </main>
  );
}
