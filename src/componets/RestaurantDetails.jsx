import { useMemo, useState, useContext, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Star,
  Clock,
  MapPin,
  Search,
  X,
  Tag,
  ShoppingBag,
  ArrowRight,
  CheckCircle2,
  Utensils,
  Leaf,
  Flame,
  Heart,
} from 'lucide-react';
import { getRestaurantById } from '../data/multiCityRestaurants';
import { restaurants as fallbackRestaurants } from '../data/restaurants';
import { CartContext } from '../context/cartContext';
import { useCity } from '../context/CityContext';
import { useFavorites } from '../context/FavoritesContext';
import { apiFetch } from '../api/apiConfig';
import Sidebar from '../components/layout/Sidebar';
import FoodCard from '../components/common/FoodCard';
import Footer from '../components/layout/Footer';

const FALLBACK_COVER =
  'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80';

export default function RestaurantDetails() {
  const { restaurantId } = useParams();
  const { cart, setCart } = useContext(CartContext);
  const { selectedCity, changeCityWithCartCheck } = useCity();
  const { isFavorite, toggleFavorite } = useFavorites();

  const staticRestaurant = useMemo(() => {
    return (
      getRestaurantById(restaurantId) ||
      fallbackRestaurants.find((item) => item.id === restaurantId)
    );
  }, [restaurantId]);

  const [liveRestaurant, setLiveRestaurant] = useState(null);
  const [cityOffers, setCityOffers] = useState([]);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [dietFilter, setDietFilter] = useState('all'); // 'all' | 'veg' | 'non-veg'
  const [searchQuery, setSearchQuery] = useState('');

  // Fetch live restaurant state (reflects Partner Dashboard menu & availability changes)
  useEffect(() => {
    let mounted = true;
    apiFetch(`/restaurants/${encodeURIComponent(restaurantId)}`)
      .then((res) => res.json())
      .then((data) => {
        if (mounted && data.success && data.restaurant) {
          setLiveRestaurant(data.restaurant);
        }
      })
      .catch(() => {});

    return () => {
      mounted = false;
    };
  }, [restaurantId]);

  const restaurant = liveRestaurant || staticRestaurant;

  // Fetch configured offers for restaurant's city
  useEffect(() => {
    const slug = restaurant?.citySlug || selectedCity?.slug || 'bengaluru';
    apiFetch(`/coupons/available?city=${encodeURIComponent(slug)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.coupons)) {
          setCityOffers(data.coupons);
        }
      })
      .catch(() => {});
  }, [restaurant?.citySlug, selectedCity?.slug]);

  const menuList = useMemo(() => restaurant?.menu || [], [restaurant]);

  // Build dynamic category sidebar items from restaurant's actual menu
  const categoryItems = useMemo(() => {
    const counts = {};
    menuList.forEach((item) => {
      const cat = (item.category || 'specials').toLowerCase();
      counts[cat] = (counts[cat] || 0) + 1;
    });
    const dynamicCats = Object.entries(counts).map(([cat, count]) => ({
      id: cat,
      label: cat.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
      badge: count,
      icon: Utensils,
    }));
    return [
      { id: 'all', label: 'All Menu Items', badge: menuList.length, icon: Utensils },
      ...dynamicCats,
    ];
  }, [menuList]);

  const recommendedDishes = useMemo(() => {
    return menuList.slice(0, 4);
  }, [menuList]);

  const filteredMenu = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return menuList.filter((item) => {
      const matchesCat =
        selectedCategory === 'all' || (item.category || '').toLowerCase() === selectedCategory;
      const matchesDiet =
        dietFilter === 'all' || (dietFilter === 'veg' ? item.isVeg : !item.isVeg);
      const matchesSearch =
        !q ||
        item.name.toLowerCase().includes(q) ||
        (item.desc && item.desc.toLowerCase().includes(q)) ||
        (item.category && item.category.toLowerCase().includes(q));
      return matchesCat && matchesDiet && matchesSearch;
    });
  }, [menuList, selectedCategory, dietFilter, searchQuery]);

  if (!restaurant) {
    return (
      <main className="bb-page-shell">
        <div className="bb-container">
          <div className="bb-empty-state" style={{ marginTop: '40px' }}>
            <h2>Restaurant not found</h2>
            <p>We couldn&apos;t locate this restaurant in our directory.</p>
            <Link to="/" className="bb-btn bb-btn-primary">
              Back to Restaurants
            </Link>
          </div>
        </div>
      </main>
    );
  }

  const restId = restaurant.id || restaurant.restaurantId;
  const favorited = isFavorite(restId);
  const isOpen = restaurant.isAvailable !== false;

  const handleAddToCart = async (product) => {
    const itemWithRestaurant = {
      ...product,
      restaurantId: restId,
      restaurantName: restaurant.name,
      restaurantCity: restaurant.city,
      restaurantCitySlug:
        restaurant.citySlug || (restaurant.city ? restaurant.city.toLowerCase() : 'bengaluru'),
      restaurantCoords: restaurant.coordinates,
    };

    if (cart.length > 0) {
      const existingItem = cart[0];
      const cartCity =
        existingItem.restaurantCitySlug ||
        (existingItem.restaurantCity ? existingItem.restaurantCity.toLowerCase() : null);
      const thisCity =
        restaurant.citySlug || (restaurant.city ? restaurant.city.toLowerCase() : null);

      if (cartCity && thisCity && cartCity !== thisCity) {
        const proceed = await changeCityWithCartCheck(
          restaurant.citySlug || restaurant.city,
          cart,
          () => {
            setCart([]);
            localStorage.removeItem('bitebox_cart');
          }
        );
        if (!proceed || !proceed.success || proceed.cancelled) {
          return;
        }
      }
    }

    const existing = cart.find((i) => i.id === product.id);
    if (existing) {
      setCart(cart.map((i) => (i.id === product.id ? { ...i, qty: (i.qty || 1) + 1 } : i)));
    } else {
      setCart([...cart, { ...itemWithRestaurant, qty: 1 }]);
    }
  };

  const handleDecreaseQty = (itemId) => {
    const existing = cart.find((i) => i.id === itemId);
    if (!existing) return;
    if ((existing.qty || 1) <= 1) {
      setCart(cart.filter((i) => i.id !== itemId));
    } else {
      setCart(cart.map((i) => (i.id === itemId ? { ...i, qty: i.qty - 1 } : i)));
    }
  };

  const cartItemCount = cart.reduce((acc, i) => acc + (i.qty || 1), 0);
  const cartSubtotal = cart.reduce((acc, i) => acc + Number(i.price || 0) * (i.qty || 1), 0);

  const isCityMismatch =
    restaurant.citySlug &&
    selectedCity?.slug &&
    restaurant.citySlug.toLowerCase() !== selectedCity.slug.toLowerCase();

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        {/* City Mismatch Alert */}
        {isCityMismatch && (
          <div className="bb-inline-alert warning" style={{ marginBottom: '16px' }}>
            <span>
              This restaurant serves <strong>{restaurant.city}</strong> (your navbar city is{' '}
              <strong>{selectedCity.name}</strong>).
            </span>
            <button
              type="button"
              className="bb-btn bb-btn-primary bb-btn-sm"
              onClick={() =>
                changeCityWithCartCheck(restaurant.citySlug || restaurant.city, cart, () => {
                  setCart([]);
                  localStorage.removeItem('bitebox_cart');
                })
              }
            >
              Switch City to {restaurant.city}
            </button>
          </div>
        )}

        {/* Breadcrumb */}
        <nav className="bb-breadcrumb" aria-label="Breadcrumb">
          <Link to="/">Home</Link>
          <span>/</span>
          <span>{restaurant.city || 'Bengaluru'}</span>
          <span>/</span>
          <span>{restaurant.location}</span>
          <span>/</span>
          <strong>{restaurant.name}</strong>
        </nav>

        {/* TOP RESTAURANT HERO BANNER */}
        <section className="bb-rest-hero">
          <div className="bb-rest-hero__cover">
            <img
              src={restaurant.image || FALLBACK_COVER}
              alt={restaurant.name}
              onError={(e) => {
                e.currentTarget.onerror = null;
                e.currentTarget.src = FALLBACK_COVER;
              }}
            />
            <span className={`bb-open-status ${isOpen ? 'open' : 'closed'}`}>
              <CheckCircle2 size={14} />
              <span>{isOpen ? 'Open Now' : 'Currently Paused'}</span>
            </span>

            <button
              type="button"
              className={`bb-rest-hero__fav ${favorited ? 'favorited' : ''}`}
              onClick={() => toggleFavorite(restId)}
              aria-label="Toggle favorite restaurant"
            >
              <Heart
                size={18}
                fill={favorited ? '#FF5A00' : 'none'}
                color={favorited ? '#FF5A00' : '#202124'}
              />
            </button>
          </div>

          <div className="bb-rest-hero__body">
            <div className="bb-rest-hero__logo" aria-hidden="true">
              {restaurant.name.slice(0, 2).toUpperCase()}
            </div>

            <div className="bb-rest-hero__main">
              <div className="bb-rest-hero__title-row">
                <div>
                  <h1>{restaurant.name}</h1>
                  <p className="bb-rest-hero__cuisine">{restaurant.cuisine}</p>
                </div>

                <div className="bb-rest-hero__rating-box">
                  <div className="bb-rating-pill bb-rating-pill--lg">
                    <Star size={14} fill="currentColor" />
                    <span>{Number(restaurant.rating || 4.4).toFixed(1)}</span>
                  </div>
                  <small>{restaurant.totalRatings || '1K+ ratings'}</small>
                </div>
              </div>

              <div className="bb-rest-hero__meta-row">
                <span>
                  <MapPin size={15} /> {restaurant.location}, {restaurant.city} •{' '}
                  {restaurant.distance || '2.0 km'}
                </span>
                <span>
                  <Clock size={15} /> {restaurant.deliveryTime || '25-30 mins'}
                </span>
                <span>{restaurant.costForTwo || '₹400 for two'}</span>
              </div>

              {/* Offers Strip */}
              <div className="bb-rest-hero__offers">
                {restaurant.offer && (
                  <div className="bb-rest-offer-pill">
                    <Tag size={14} color="#FF7900" />
                    <div>
                      <strong>{restaurant.offer}</strong>
                      <small>Automatically eligible on qualified orders</small>
                    </div>
                  </div>
                )}
                {cityOffers.slice(0, 2).map((offer) => (
                  <div key={offer.code} className="bb-rest-offer-pill">
                    <Tag size={14} color="#FF7900" />
                    <div>
                      <strong>USE {offer.code}</strong>
                      <small>{offer.description}</small>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* MENU WORKSPACE (Sidebar + Menu List + Desktop Cart Preview) */}
        <section className={`bb-menu-workspace ${cart.length > 0 ? 'has-cart-preview' : ''}`}>
          {/* Left Menu Categories Sidebar (Desktop) */}
          <div className="bb-menu-sidebar-col">
            <Sidebar
              brandTitle="Menu Categories"
              brandSubtitle={`${menuList.length} dishes`}
              items={categoryItems}
              activeId={selectedCategory}
              onSelect={setSelectedCategory}
            />
          </div>

          {/* Center Dish Catalog */}
          <div className="bb-menu-main-col">
            {/* Search & Diet Controls */}
            <div className="bb-menu-controls">
              <div className="bb-toolbar__search" style={{ flex: 1 }}>
                <Search size={16} color="#6B7280" />
                <input
                  type="text"
                  placeholder={`Search dishes in ${restaurant.name}...`}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                />
                {searchQuery && (
                  <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear search">
                    <X size={14} />
                  </button>
                )}
              </div>

              <div className="bb-diet-switch">
                <button
                  type="button"
                  className={`bb-filter-pill ${dietFilter === 'all' ? 'active' : ''}`}
                  onClick={() => setDietFilter('all')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`bb-filter-pill ${dietFilter === 'veg' ? 'active veg' : ''}`}
                  onClick={() => setDietFilter(dietFilter === 'veg' ? 'all' : 'veg')}
                >
                  <Leaf size={13} /> Veg
                </button>
                <button
                  type="button"
                  className={`bb-filter-pill ${dietFilter === 'non-veg' ? 'active' : ''}`}
                  onClick={() => setDietFilter(dietFilter === 'non-veg' ? 'all' : 'non-veg')}
                >
                  <Flame size={13} /> Non-Veg
                </button>
              </div>
            </div>

            {/* Mobile Horizontal Category Tabs */}
            <div className="bb-mobile-cat-tabs">
              {categoryItems.map((cat) => (
                <button
                  key={cat.id}
                  type="button"
                  className={`bb-chip-btn ${selectedCategory === cat.id ? 'active' : ''}`}
                  onClick={() => setSelectedCategory(cat.id)}
                >
                  {cat.label} ({cat.badge})
                </button>
              ))}
            </div>

            {/* Recommended Highlight (when showing All & no search) */}
            {selectedCategory === 'all' && !searchQuery && dietFilter === 'all' && recommendedDishes.length > 0 && (
              <div className="bb-menu-group">
                <div className="bb-menu-group__header">
                  <h2>Recommended Items</h2>
                  <span>{recommendedDishes.length} chef favorites</span>
                </div>
                <div className="bb-food-rows-list">
                  {recommendedDishes.map((dish) => (
                    <FoodCard
                      key={`rec-${dish.id}`}
                      dish={{ ...dish, bestseller: true }}
                      variant="row"
                      onAddOverride={handleAddToCart}
                      onDecreaseOverride={handleDecreaseQty}
                    />
                  ))}
                </div>
              </div>
            )}

            {/* Full Filtered Menu List */}
            <div className="bb-menu-group">
              <div className="bb-menu-group__header">
                <h2>
                  {selectedCategory === 'all'
                    ? 'Full Menu'
                    : selectedCategory.replace(/-/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase())}
                </h2>
                <span>{filteredMenu.length} dishes</span>
              </div>

              {filteredMenu.length > 0 ? (
                <div className="bb-food-rows-list">
                  {filteredMenu.map((dish) => (
                    <FoodCard
                      key={dish.id}
                      dish={dish}
                      variant="row"
                      onAddOverride={handleAddToCart}
                      onDecreaseOverride={handleDecreaseQty}
                    />
                  ))}
                </div>
              ) : (
                <div className="bb-empty-state">
                  <p>No dishes found matching your current filter inside this restaurant.</p>
                  <button
                    type="button"
                    className="bb-btn bb-btn-secondary bb-btn-sm"
                    onClick={() => {
                      setSelectedCategory('all');
                      setDietFilter('all');
                      setSearchQuery('');
                    }}
                  >
                    Reset Menu Filters
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Right: Desktop Sticky Cart Preview Panel */}
          {cart.length > 0 && (
            <aside className="bb-rest-cart-preview" aria-label="Cart Preview">
              <div className="bb-cart-preview-card">
                <div className="bb-cart-preview-card__header">
                  <div>
                    <h3>Your Cart</h3>
                    <small>{cartItemCount} {cartItemCount === 1 ? 'item' : 'items'}</small>
                  </div>
                  <ShoppingBag size={20} color="#FF7900" />
                </div>

                <div className="bb-cart-preview-card__items">
                  {cart.map((item) => (
                    <div key={item.id} className="bb-cart-preview-row">
                      <span className="bb-cart-preview-row__name">
                        {item.name} × {item.qty || 1}
                      </span>
                      <strong>₹{(item.price || 0) * (item.qty || 1)}</strong>
                    </div>
                  ))}
                </div>

                <div className="bb-cart-preview-card__total">
                  <span>Item Subtotal</span>
                  <strong>₹{cartSubtotal}</strong>
                </div>

                <Link to="/cart" className="bb-btn bb-btn-primary bb-btn-full">
                  <span>View Cart &amp; Checkout</span>
                  <ArrowRight size={16} />
                </Link>
              </div>
            </aside>
          )}
        </section>
      </div>

      <Footer />
    </main>
  );
}
