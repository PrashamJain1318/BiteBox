import { useState, useContext, useEffect, useMemo } from 'react';
import { Link, NavLink, useNavigate, useLocation } from 'react-router-dom';
import {
  MapPin,
  ChevronDown,
  Search,
  Tag,
  HelpCircle,
  Bell,
  ShoppingBag,
  User,
  Home,
  Compass,
  Package,
  LogOut,
  Heart,
  LayoutDashboard,
  Store,
  X,
  Crosshair,
  Check,
  Copy,
  AlertCircle,
  Sparkles,
} from 'lucide-react';
import { CartContext } from '../../context/cartContext';
import { useAuth } from '../../context/AuthContext';
import { useCity } from '../../context/CityContext';
import { getRestaurantsByCity } from '../../data/multiCityRestaurants';
import { products } from '../../data/product';
import { apiFetch } from '../../api/apiConfig';
import CartCityConflictModal from '../CartCityConflictModal';

export default function Navbar() {
  const { cart, setCart, isSqueezing } = useContext(CartContext);
  const { user, isAuthenticated, logout } = useAuth();
  const {
    selectedCity,
    supportedCities,
    popularCities,
    detectCurrentLocation,
    changeCityWithCartCheck,
    cartConflict,
    isDetectingLocation,
    locationError,
    setLocationError,
  } = useCity();
  const navigate = useNavigate();
  const location = useLocation();

  const [isLocationOpen, setIsLocationOpen] = useState(false);
  const [citySearchQuery, setCitySearchQuery] = useState('');
  const [isOffersOpen, setIsOffersOpen] = useState(false);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [copiedCode, setCopiedCode] = useState('');

  // Dynamic backend offers & notifications
  const [backendOffers, setBackendOffers] = useState([]);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const totalCartItems = cart.reduce((total, item) => total + (item.qty || 1), 0);

  // Fetch configured offers for active city
  useEffect(() => {
    const citySlug = selectedCity?.slug || 'bengaluru';
    apiFetch(`/coupons/available?city=${encodeURIComponent(citySlug)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.coupons)) {
          setBackendOffers(data.coupons);
        } else {
          setBackendOffers([]);
        }
      })
      .catch(() => {
        setBackendOffers([]);
      });
  }, [selectedCity]);

  // Build real-time notifications from active orders & active city offers
  useEffect(() => {
    const cityAlerts = [];
    if (isAuthenticated) {
      apiFetch('/orders/my-orders')
        .then((res) => res.json())
        .then((data) => {
          const orderNotifs =
            data.success && Array.isArray(data.orders)
              ? data.orders.slice(0, 3).map((ord) => ({
                  id: `ord-${ord.orderId}`,
                  title: `Order ${ord.orderId} • ${ord.orderStatus.replace(/_/g, ' ').toUpperCase()}`,
                  subtitle: `${ord.items?.[0]?.name || 'Order'} (${ord.items?.length || 1} items)`,
                  to: `/track-order/${ord.orderId}`,
                  time: new Date(ord.placedAt || ord.createdAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  }),
                }))
              : [];
          const offerNotifs = backendOffers.slice(0, 2).map((c) => ({
            id: `offer-${c.code}`,
            title: `Promo Code: ${c.code}`,
            subtitle: c.description,
            to: '/cart',
            time: selectedCity?.name || 'Live',
          }));
          const combined = [...orderNotifs, ...offerNotifs];
          setNotifications(combined);
          setUnreadCount(orderNotifs.length || (offerNotifs.length > 0 ? 1 : 0));
        })
        .catch(() => {
          setNotifications(cityAlerts);
        });
    } else {
      const offerNotifs = backendOffers.slice(0, 2).map((c) => ({
        id: `offer-${c.code}`,
        title: `Promo Code: ${c.code}`,
        subtitle: c.description,
        to: '/search',
        time: selectedCity?.name || 'Offer',
      }));
      setNotifications(offerNotifs);
      setUnreadCount(offerNotifs.length > 0 ? 1 : 0);
    }
  }, [isAuthenticated, backendOffers, selectedCity]);

  const handleCopyCode = (code) => {
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2200);
  };

  const cityRestaurants = useMemo(() => {
    return getRestaurantsByCity(selectedCity?.slug || 'bengaluru');
  }, [selectedCity]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return { matchedRestaurants: [], matchedDishes: [] };

    const matchedRestaurants = cityRestaurants
      .filter(
        (r) =>
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q)
      )
      .slice(0, 5);

    const matchedDishes = products
      .filter(
        (p) =>
          p.name.toLowerCase().includes(q) ||
          p.category.toLowerCase().includes(q) ||
          p.desc.toLowerCase().includes(q)
      )
      .slice(0, 6);

    return { matchedRestaurants, matchedDishes };
  }, [searchQuery, cityRestaurants]);

  const filteredCities = useMemo(() => {
    const q = citySearchQuery.trim().toLowerCase();
    if (!q) return supportedCities;
    return supportedCities.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.state.toLowerCase().includes(q) ||
        (c.popularAreas && c.popularAreas.some((a) => a.toLowerCase().includes(q)))
    );
  }, [citySearchQuery, supportedCities]);

  const handleSelectCity = async (city) => {
    setLocationError(null);
    const res = await changeCityWithCartCheck(city, cart, () => {
      setCart([]);
      localStorage.removeItem('bitebox_cart');
    });
    if (res && res.success && !res.cancelled) {
      setIsLocationOpen(false);
      setCitySearchQuery('');
    }
  };

  const handleDetectLocation = async () => {
    setLocationError(null);
    const res = await detectCurrentLocation();
    if (res && res.success && res.city) {
      const changeRes = await changeCityWithCartCheck(res.city, cart, () => {
        setCart([]);
        localStorage.removeItem('bitebox_cart');
      });
      if (changeRes && changeRes.success && !changeRes.cancelled) {
        setIsLocationOpen(false);
        setCitySearchQuery('');
      }
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        setIsLocationOpen(false);
        setIsOffersOpen(false);
        setIsHelpOpen(false);
        setIsNotificationsOpen(false);
        setIsProfileOpen(false);
        setIsSearchOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close dropdowns on route change
  useEffect(() => {
    setIsNotificationsOpen(false);
    setIsProfileOpen(false);
    setIsSearchOpen(false);
  }, [location.pathname]);

  const handleLogout = async () => {
    await logout();
    setIsProfileOpen(false);
    navigate('/');
  };

  const userInitials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .slice(0, 2)
        .join('')
        .toUpperCase()
    : 'U';

  const userFirstName = user?.name ? user.name.split(' ')[0] : 'Account';

  return (
    <>
      <header className="bb-navbar" role="banner">
        <div className="bb-navbar__inner">
          {/* Left: BiteBox Brand + City & State Selector */}
          <div className="bb-navbar__left">
            <Link to="/" className="bb-logo" aria-label="BiteBox Home">
              <span className="bb-logo__mark" aria-hidden="true">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="m7.5 4.27 9 5.15" />
                  <path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z" />
                  <path d="m3.3 7 8.7 5 8.7-5" />
                  <path d="M12 22V12" />
                </svg>
              </span>
              <span className="bb-logo__text">
                Bite<span className="bb-logo__accent">Box</span>
              </span>
            </Link>

            <button
              type="button"
              className="bb-location-btn"
              onClick={() => setIsLocationOpen(true)}
              aria-label="Select delivery city"
            >
              <MapPin size={16} className="bb-location-btn__pin" strokeWidth={2.3} />
              <span className="bb-location-btn__text">
                <strong>{selectedCity?.name || 'Bengaluru'}</strong>
                <span className="bb-location-btn__state">
                  , {selectedCity?.state || 'Karnataka'}
                </span>
              </span>
              <ChevronDown size={15} className="bb-location-btn__caret" strokeWidth={2.4} />
            </button>
          </div>

          {/* Center Search Bar (Desktop) */}
          <div className="bb-navbar__search-wrap">
            <button
              type="button"
              className="bb-navbar__search-trigger"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search restaurants and dishes"
            >
              <Search size={16} strokeWidth={2.2} />
              <span>Search restaurants, biryani, pizza, burgers...</span>
            </button>
          </div>

          {/* Right Actions */}
          <nav className="bb-navbar__right" aria-label="Main navigation">
            {/* Mobile Quick Search Button */}
            <button
              type="button"
              className="bb-nav-icon-btn bb-mobile-only"
              onClick={() => setIsSearchOpen(true)}
              aria-label="Search"
            >
              <Search size={19} strokeWidth={2.2} />
            </button>

            <button
              type="button"
              className="bb-nav-item bb-desktop-only"
              onClick={() => setIsOffersOpen(true)}
            >
              <Tag size={17} strokeWidth={2.1} />
              <span>Offers</span>
              {backendOffers.length > 0 && (
                <span className="bb-nav-badge">{backendOffers.length}</span>
              )}
            </button>

            <button
              type="button"
              className="bb-nav-item bb-desktop-only"
              onClick={() => setIsHelpOpen(true)}
            >
              <HelpCircle size={17} strokeWidth={2.1} />
              <span>Help</span>
            </button>

            {/* Notifications Bell */}
            <div className="bb-nav-dropdown-wrap bb-desktop-only">
              <button
                type="button"
                className="bb-nav-icon-btn"
                onClick={() => {
                  setIsNotificationsOpen((prev) => !prev);
                  setUnreadCount(0);
                  setIsProfileOpen(false);
                }}
                aria-label="Notifications"
                aria-expanded={isNotificationsOpen}
              >
                <Bell size={18} strokeWidth={2.1} />
                {unreadCount > 0 && <span className="bb-notif-dot">{unreadCount}</span>}
              </button>

              {isNotificationsOpen && (
                <div className="bb-dropdown-panel bb-notif-panel" role="menu">
                  <div className="bb-dropdown-panel__header">
                    <strong>Notifications</strong>
                    <Link to="/profile?tab=notifications" onClick={() => setIsNotificationsOpen(false)}>
                      View all
                    </Link>
                  </div>
                  <div className="bb-dropdown-panel__list">
                    {notifications.length > 0 ? (
                      notifications.map((n) => (
                        <Link
                          key={n.id}
                          to={n.to}
                          className="bb-notif-item"
                          onClick={() => setIsNotificationsOpen(false)}
                        >
                          <div className="bb-notif-item__title">
                            <strong>{n.title}</strong>
                            <span>{n.time}</span>
                          </div>
                          <p>{n.subtitle}</p>
                        </Link>
                      ))
                    ) : (
                      <p className="bb-dropdown-empty">You are all caught up!</p>
                    )}
                  </div>
                </div>
              )}
            </div>

            {/* User Profile / Auth */}
            {isAuthenticated && user ? (
              <div className="bb-nav-dropdown-wrap bb-desktop-only">
                <button
                  type="button"
                  className="bb-nav-user-btn"
                  onClick={() => {
                    setIsProfileOpen((prev) => !prev);
                    setIsNotificationsOpen(false);
                  }}
                  aria-expanded={isProfileOpen}
                >
                  {user.profileImage ? (
                    <img src={user.profileImage} alt={user.name} className="bb-nav-user-avatar" />
                  ) : (
                    <span className="bb-nav-user-initials">{userInitials}</span>
                  )}
                  <span className="bb-nav-user-name">{userFirstName}</span>
                  <ChevronDown size={14} strokeWidth={2.2} />
                </button>

                {isProfileOpen && (
                  <div className="bb-dropdown-panel bb-profile-dropdown" role="menu">
                    <div className="bb-profile-dropdown__user">
                      <strong>{user.name}</strong>
                      <span>{user.email}</span>
                    </div>
                    <div className="bb-dropdown-divider" />
                    <Link to="/profile" className="bb-dropdown-link" onClick={() => setIsProfileOpen(false)}>
                      <User size={16} /> <span>My Profile</span>
                    </Link>
                    <Link to="/my-orders" className="bb-dropdown-link" onClick={() => setIsProfileOpen(false)}>
                      <Package size={16} /> <span>My Orders & Tracking</span>
                    </Link>
                    <Link to="/profile?tab=favorites" className="bb-dropdown-link" onClick={() => setIsProfileOpen(false)}>
                      <Heart size={16} /> <span>Saved Favorites</span>
                    </Link>
                    <div className="bb-dropdown-divider" />
                    <Link to="/admin" className="bb-dropdown-link" onClick={() => setIsProfileOpen(false)}>
                      <LayoutDashboard size={16} /> <span>Admin Dashboard</span>
                    </Link>
                    <Link to="/partner" className="bb-dropdown-link" onClick={() => setIsProfileOpen(false)}>
                      <Store size={16} /> <span>Partner Console</span>
                    </Link>
                    <div className="bb-dropdown-divider" />
                    <button type="button" className="bb-dropdown-link danger" onClick={handleLogout}>
                      <LogOut size={16} /> <span>Sign Out</span>
                    </button>
                  </div>
                )}
              </div>
            ) : (
              <div className="bb-auth-actions bb-desktop-only">
                <Link to="/login" className="bb-btn bb-btn-ghost bb-btn-sm">
                  Sign In
                </Link>
                <Link to="/signup" className="bb-btn bb-btn-primary bb-btn-sm">
                  Sign Up
                </Link>
              </div>
            )}

            {/* Cart Button */}
            <NavLink
              to="/cart"
              className={({ isActive }) =>
                `bb-cart-btn ${isActive ? 'active' : ''} ${isSqueezing ? 'squeeze' : ''}`
              }
              aria-label={`View shopping cart (${totalCartItems} items)`}
            >
              <span className="bb-cart-btn__icon">
                <ShoppingBag size={19} strokeWidth={2.2} />
                {totalCartItems > 0 && <span className="bb-cart-badge">{totalCartItems}</span>}
              </span>
              <span className="bb-cart-btn__label">Cart</span>
            </NavLink>
          </nav>
        </div>
      </header>

      {/* MOBILE BOTTOM NAVIGATION BAR */}
      <nav className="bb-mobile-bottom-nav" aria-label="Mobile bottom navigation">
        <NavLink to="/" end className={({ isActive }) => `bb-bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Home size={20} strokeWidth={2.1} />
          <span>Home</span>
        </NavLink>
        <NavLink to="/search" className={({ isActive }) => `bb-bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Compass size={20} strokeWidth={2.1} />
          <span>Explore</span>
        </NavLink>
        <NavLink to="/my-orders" className={({ isActive }) => `bb-bottom-nav-item ${isActive ? 'active' : ''}`}>
          <Package size={20} strokeWidth={2.1} />
          <span>Orders</span>
        </NavLink>
        <NavLink
          to={isAuthenticated ? '/profile' : '/login'}
          className={({ isActive }) => `bb-bottom-nav-item ${isActive ? 'active' : ''}`}
        >
          <User size={20} strokeWidth={2.1} />
          <span>{isAuthenticated ? 'Profile' : 'Sign In'}</span>
        </NavLink>
      </nav>

      {/* CITY SELECTION MODAL */}
      {isLocationOpen && (
        <div className="bb-modal-backdrop" onClick={() => setIsLocationOpen(false)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ maxWidth: '480px' }}>
            <div className="bb-modal__header">
              <div>
                <h3>Choose Your City</h3>
                <p>Currently serving {supportedCities.length} major Indian cities</p>
              </div>
              <button type="button" className="bb-modal__close" onClick={() => setIsLocationOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="bb-modal__body">
              <button
                type="button"
                className="bb-detect-btn"
                onClick={handleDetectLocation}
                disabled={isDetectingLocation}
              >
                <Crosshair size={16} strokeWidth={2.2} />
                <span>{isDetectingLocation ? 'Detecting your location...' : 'Detect My Current Location'}</span>
              </button>

              {locationError && (
                <div className="bb-inline-alert error">
                  <AlertCircle size={16} />
                  <span>{locationError}</span>
                  <button type="button" onClick={() => setLocationError(null)} aria-label="Dismiss">
                    <X size={14} />
                  </button>
                </div>
              )}

              <div className="bb-modal-search">
                <Search size={16} />
                <input
                  type="text"
                  placeholder="Search city (e.g. Indore, Ahmedabad, Mumbai)..."
                  value={citySearchQuery}
                  onChange={(e) => setCitySearchQuery(e.target.value)}
                  autoFocus
                />
              </div>

              <div className="bb-modal-section">
                <span className="bb-modal-label">Popular Cities</span>
                <div className="bb-chip-row">
                  {popularCities.map((city) => {
                    const active = selectedCity?.slug === city.slug;
                    return (
                      <button
                        key={city.slug}
                        type="button"
                        className={`bb-chip-btn ${active ? 'active' : ''}`}
                        onClick={() => handleSelectCity(city)}
                      >
                        {active && <Check size={13} strokeWidth={2.5} />}
                        <span>{city.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="bb-modal-section">
                <span className="bb-modal-label">All Supported Cities ({filteredCities.length})</span>
                <div className="bb-city-list">
                  {filteredCities.map((city) => {
                    const active = selectedCity?.slug === city.slug;
                    return (
                      <button
                        key={city.slug}
                        type="button"
                        className={`bb-city-row ${active ? 'selected' : ''}`}
                        onClick={() => handleSelectCity(city)}
                      >
                        <div className="bb-city-row__left">
                          <MapPin size={16} color={active ? '#FF7900' : '#6B7280'} />
                          <div>
                            <strong>{city.name}</strong>
                            <small>{city.state}, {city.country}</small>
                          </div>
                        </div>
                        {active && (
                          <span className="bb-city-row__check">
                            <Check size={14} strokeWidth={2.5} /> Active
                          </span>
                        )}
                      </button>
                    );
                  })}
                  {filteredCities.length === 0 && (
                    <div className="bb-empty-mini">
                      <p>BiteBox is not available in &quot;{citySearchQuery}&quot; yet.</p>
                      <small>We are expanding to more Indian cities soon.</small>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* OFFERS MODAL */}
      {isOffersOpen && (
        <div className="bb-modal-backdrop" onClick={() => setIsOffersOpen(false)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ maxWidth: '580px' }}>
            <div className="bb-modal__header">
              <div>
                <h3>Configured Offers in {selectedCity?.name || 'India'}</h3>
                <p>Apply valid promo codes at Cart or Checkout</p>
              </div>
              <button type="button" className="bb-modal__close" onClick={() => setIsOffersOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="bb-modal__body">
              {backendOffers.length > 0 ? (
                <div className="bb-offers-modal-grid">
                  {backendOffers.map((offer) => (
                    <div key={offer.code} className="bb-offer-modal-card">
                      <div className="bb-offer-modal-card__top">
                        <span className="bb-offer-tag">
                          <Sparkles size={12} /> ACTIVE OFFER
                        </span>
                        {offer.minOrderValue > 0 && <small>Min. ₹{offer.minOrderValue}</small>}
                      </div>
                      <h4>
                        {offer.discountType === 'free_delivery'
                          ? 'Free Delivery'
                          : offer.discountType === 'flat'
                          ? `Flat ₹${offer.discountValue} OFF`
                          : `${offer.discountValue}% OFF`}
                      </h4>
                      <p>{offer.description}</p>
                      <div className="bb-offer-modal-card__footer">
                        <code>{offer.code}</code>
                        <button type="button" className="bb-btn bb-btn-secondary bb-btn-sm" onClick={() => handleCopyCode(offer.code)}>
                          {copiedCode === offer.code ? <Check size={14} /> : <Copy size={14} />}
                          <span>{copiedCode === offer.code ? 'Copied' : 'Copy'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              ) : (
                <div className="bb-empty-mini">
                  <p>No promo coupons configured for {selectedCity?.name} right now.</p>
                  <small>Check back later or enjoy orders above ₹500 with free delivery.</small>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SEARCH MODAL */}
      {isSearchOpen && (
        <div className="bb-modal-backdrop" onClick={() => setIsSearchOpen(false)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ maxWidth: '640px' }}>
            <div className="bb-search-modal-bar">
              <Search size={18} color="#6B7280" />
              <input
                type="text"
                autoFocus
                placeholder={`Search restaurants or dishes in ${selectedCity?.name || 'Bengaluru'}...`}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && searchQuery.trim()) {
                    setIsSearchOpen(false);
                    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
                  }
                }}
              />
              {searchQuery && (
                <button type="button" className="bb-icon-clear" onClick={() => setSearchQuery('')} aria-label="Clear">
                  <X size={15} />
                </button>
              )}
              <Link
                to={searchQuery ? `/search?q=${encodeURIComponent(searchQuery)}` : '/search'}
                className="bb-btn bb-btn-primary bb-btn-sm"
                onClick={() => setIsSearchOpen(false)}
              >
                Full Search
              </Link>
              <button type="button" className="bb-modal__close" onClick={() => setIsSearchOpen(false)} aria-label="Close">
                <X size={18} />
              </button>
            </div>

            <div className="bb-modal__body">
              {!searchQuery ? (
                <div>
                  <span className="bb-modal-label">Popular Searches in {selectedCity?.name}</span>
                  <div className="bb-chip-row">
                    {['Biryani', 'Pizza', 'Burger', 'Sandwich', 'Beverages', 'North Indian', 'South Indian', 'Chinese'].map((tag) => (
                      <button key={tag} type="button" className="bb-chip-btn" onClick={() => setSearchQuery(tag)}>
                        {tag}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="bb-search-modal-results">
                  {searchResults.matchedRestaurants.length > 0 && (
                    <div className="bb-modal-section">
                      <span className="bb-modal-label">Restaurants in {selectedCity?.name}</span>
                      <div className="bb-search-rows">
                        {searchResults.matchedRestaurants.map((r) => (
                          <button
                            key={r.id}
                            type="button"
                            className="bb-search-row-item"
                            onClick={() => {
                              setIsSearchOpen(false);
                              navigate(`/restaurant/${r.id}`);
                            }}
                          >
                            <img src={r.image} alt={r.name} />
                            <div>
                              <strong>{r.name}</strong>
                              <small>{r.cuisine} • {r.location} • ★ {r.rating}</small>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.matchedDishes.length > 0 && (
                    <div className="bb-modal-section">
                      <span className="bb-modal-label">Matching Dishes</span>
                      <div className="bb-search-dish-pills">
                        {searchResults.matchedDishes.map((d) => (
                          <button
                            key={d.id}
                            type="button"
                            className="bb-search-dish-chip"
                            onClick={() => {
                              setIsSearchOpen(false);
                              navigate(`/${d.category}`);
                            }}
                          >
                            <img src={d.img} alt={d.name} />
                            <div>
                              <strong>{d.name}</strong>
                              <span>₹{d.price}</span>
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>
                  )}

                  {searchResults.matchedRestaurants.length === 0 && searchResults.matchedDishes.length === 0 && (
                    <div className="bb-empty-mini">
                      <p>No results found for &quot;{searchQuery}&quot; in {selectedCity?.name}.</p>
                      <button type="button" className="bb-btn bb-btn-secondary bb-btn-sm" onClick={() => setSearchQuery('')}>
                        Reset Search
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* HELP MODAL */}
      {isHelpOpen && (
        <div className="bb-modal-backdrop" onClick={() => setIsHelpOpen(false)}>
          <div className="bb-modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-modal="true" style={{ maxWidth: '520px' }}>
            <div className="bb-modal__header">
              <div>
                <h3>BiteBox Help & Support</h3>
                <p>24x7 Customer Assistance</p>
              </div>
              <button type="button" className="bb-modal__close" onClick={() => setIsHelpOpen(false)}>
                <X size={18} />
              </button>
            </div>
            <div className="bb-modal__body">
              <div className="help-faqs">
                <details className="faq-item" open>
                  <summary>How do I track my order?</summary>
                  <p>Open My Orders from your profile or bottom bar to view live status progression and courier telemetry.</p>
                </details>
                <details className="faq-item">
                  <summary>What payment modes are accepted?</summary>
                  <p>UPI QR, UPI Apps, Credit & Debit Cards, NetBanking via Razorpay, and Cash on Delivery (COD).</p>
                </details>
                <details className="faq-item">
                  <summary>How do I switch cities?</summary>
                  <p>Click the city selector next to the BiteBox logo in the top navbar to browse across 11 Indian cities.</p>
                </details>
                <details className="faq-item">
                  <summary>Need direct assistance?</summary>
                  <p>Email: support@bitebox.food • Visit the Support tab in your Profile for ticket creation.</p>
                </details>
              </div>
              <div style={{ marginTop: '14px', display: 'flex', justifyContent: 'flex-end' }}>
                <Link
                  to="/profile?tab=support"
                  className="bb-btn bb-btn-primary bb-btn-sm"
                  onClick={() => setIsHelpOpen(false)}
                >
                  Open Support Center
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Cart City Conflict Modal */}
      <CartCityConflictModal conflict={cartConflict} />
    </>
  );
}
