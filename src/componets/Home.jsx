import { useState, useMemo, useContext, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, ArrowRight, Box, Sparkles } from 'lucide-react';
import { getRestaurantsByCity } from '../data/multiCityRestaurants';
import { useCity } from '../context/CityContext';
import { CartContext } from '../context/cartContext';
import { apiFetch } from '../api/apiConfig';
import HeroBanner from '../components/home/HeroBanner';
import FoodCategories from './FoodCategories';
import RestaurantListing from './RestaurantListing';
import RestaurantCard from '../components/common/RestaurantCard';
import Offer from '../components/common/Offer';
import BiteBox3D from './BiteBox3D';
import Footer from '../components/layout/Footer';

function DiscoveryStrip({ title, subtitle, restaurants = [], cityName = '', viewAllTo = '/search' }) {
  const trackRef = useRef(null);

  if (!restaurants || restaurants.length === 0) return null;

  const scrollTrack = (dir) => {
    if (!trackRef.current) return;
    trackRef.current.scrollBy({ left: dir === 'left' ? -360 : 360, behavior: 'smooth' });
  };

  return (
    <section className="bb-section">
      <div className="bb-section__header">
        <div>
          <h2 className="bb-section__title">{title}</h2>
          {subtitle && (
            <p className="bb-section__sub">
              {subtitle} {cityName ? `• ${cityName}` : ''}
            </p>
          )}
        </div>
        <div className="bb-section__controls">
          <Link to={viewAllTo} className="bb-view-all-link">
            <span>View all</span>
            <ArrowRight size={15} />
          </Link>
          <button
            type="button"
            className="bb-circle-nav-btn"
            onClick={() => scrollTrack('left')}
            aria-label={`Scroll ${title} left`}
          >
            <ChevronLeft size={18} />
          </button>
          <button
            type="button"
            className="bb-circle-nav-btn"
            onClick={() => scrollTrack('right')}
            aria-label={`Scroll ${title} right`}
          >
            <ChevronRight size={18} />
          </button>
        </div>
      </div>

      <div className="bb-horizontal-cards" ref={trackRef}>
        {restaurants.map((restaurant) => (
          <div key={restaurant.id} className="bb-horizontal-cards__item">
            <RestaurantCard restaurant={restaurant} />
          </div>
        ))}
      </div>
    </section>
  );
}

export default function Home() {
  const { selectedCity, changeCityWithCartCheck } = useCity();
  const { cart, setCart } = useContext(CartContext);
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [show3DBox, setShow3DBox] = useState(false);
  const [offers, setOffers] = useState([]);

  // Strictly filter restaurants by active city slug
  const cityRestaurants = useMemo(() => {
    return getRestaurantsByCity(selectedCity?.slug || 'bengaluru');
  }, [selectedCity]);

  // Fetch configured offers for selected city from backend
  useEffect(() => {
    const citySlug = selectedCity?.slug || 'bengaluru';
    apiFetch(`/coupons/available?city=${encodeURIComponent(citySlug)}`)
      .then((res) => res.json())
      .then((data) => {
        if (data.success && Array.isArray(data.coupons)) {
          setOffers(data.coupons);
        } else {
          setOffers([]);
        }
      })
      .catch(() => setOffers([]));
  }, [selectedCity]);

  // Discovery slices from city-scoped restaurants
  const topRestaurants = useMemo(
    () => [...cityRestaurants].sort((a, b) => (b.rating || 0) - (a.rating || 0)).slice(0, 8),
    [cityRestaurants]
  );

  const recommendedRestaurants = useMemo(
    () => [...cityRestaurants].reverse().slice(0, 8),
    [cityRestaurants]
  );

  const fastDeliveryRestaurants = useMemo(
    () =>
      [...cityRestaurants]
        .filter((r) => (r.deliveryMinutes || 30) <= 28)
        .sort((a, b) => (a.deliveryMinutes || 30) - (b.deliveryMinutes || 30)),
    [cityRestaurants]
  );

  const topRatedRestaurants = useMemo(
    () =>
      cityRestaurants
        .filter((r) => (r.rating || 0) >= 4.5)
        .sort((a, b) => (b.rating || 0) - (a.rating || 0)),
    [cityRestaurants]
  );

  const exclusiveOfferRestaurants = useMemo(
    () => cityRestaurants.filter((r) => Boolean(r.offer)),
    [cityRestaurants]
  );

  const handleSelectCategory = (categoryId) => {
    setSelectedCategory((prev) => (prev === categoryId ? null : categoryId));
    const listingEl = document.getElementById('restaurants');
    if (listingEl) {
      listingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleOrderNowScroll = () => {
    const listingEl = document.getElementById('restaurants');
    if (listingEl) {
      listingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const handleSelectCity = async (cityName) => {
    await changeCityWithCartCheck(cityName, cart, () => {
      setCart([]);
      localStorage.removeItem('bitebox_cart');
    });
    const listingEl = document.getElementById('restaurants');
    if (listingEl) {
      listingEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        {/* 1. HERO SECTION */}
        <HeroBanner
          cityName={selectedCity?.name || 'Bengaluru'}
          offers={offers}
          onOrderNowClick={handleOrderNowScroll}
        />

        {/* 2. CUISINE CATEGORIES */}
        <FoodCategories
          selectedCategory={selectedCategory}
          onSelectCategory={handleSelectCategory}
        />

        {/* 3. PROMOTIONAL BANNERS (Only configured backend offers) */}
        {offers.length > 0 && (
          <section className="bb-section" aria-label="Configured Offers">
            <div className="bb-section__header">
              <div>
                <h2 className="bb-section__title">Offers &amp; BiteBox Rewards</h2>
                <p className="bb-section__sub">
                  Verified promo codes available in {selectedCity?.name || 'your city'}
                </p>
              </div>
              <Link to="/cart" className="bb-view-all-link">
                <span>Apply in Cart</span>
                <ArrowRight size={15} />
              </Link>
            </div>
            <div className="bb-offers-grid">
              {offers.slice(0, 4).map((coupon) => (
                <Offer key={coupon.code} coupon={coupon} />
              ))}
            </div>
          </section>
        )}

        {/* 4. RESTAURANT DISCOVERY STRIPS */}
        <DiscoveryStrip
          title="Top Restaurants"
          subtitle="Most loved kitchens right now"
          restaurants={topRestaurants}
          cityName={selectedCity?.name}
        />

        <DiscoveryStrip
          title="Recommended for You"
          subtitle="Handpicked dishes & curated eateries"
          restaurants={recommendedRestaurants}
          cityName={selectedCity?.name}
        />

        <DiscoveryStrip
          title="Fast Delivery"
          subtitle="Delivered in under 28 minutes"
          restaurants={fastDeliveryRestaurants}
          cityName={selectedCity?.name}
        />

        <DiscoveryStrip
          title="Top Rated"
          subtitle="Rated 4.5★ and above by BiteBox diners"
          restaurants={topRatedRestaurants}
          cityName={selectedCity?.name}
        />

        <DiscoveryStrip
          title="Exclusive Offers"
          subtitle="Great savings from local partner restaurants"
          restaurants={exclusiveOfferRestaurants}
          cityName={selectedCity?.name}
        />

        {/* 5. NEARBY RESTAURANTS (Full Filterable & Sortable Grid) */}
        <RestaurantListing
          restaurants={cityRestaurants}
          activeCategory={selectedCategory}
          onClearCategory={() => setSelectedCategory(null)}
          activeCity={selectedCity?.name}
          onClearCity={() => {}}
        />

        {/* 6. LIGHT MODE 3D PACKAGING PREVIEW BANNER */}
        <section className="bb-section">
          <div className="bb-3d-banner">
            <div className="bb-3d-banner__text">
              <span className="bb-pill-badge">
                <Sparkles size={13} /> TAMPER-PROOF PACKAGING
              </span>
              <h3>Inspect BiteBox Smart Delivery Pack in 3D</h3>
              <p>
                Insulated thermal lining and eco-friendly sealing built to keep your food
                piping hot from kitchen to doorstep.
              </p>
              <button
                type="button"
                className="bb-btn bb-btn-secondary"
                onClick={() => setShow3DBox((prev) => !prev)}
              >
                <Box size={16} />
                <span>{show3DBox ? 'Close 3D Preview' : 'Launch 3D Preview'}</span>
              </button>
            </div>
            {show3DBox && (
              <div className="bb-3d-banner__canvas">
                <BiteBox3D />
              </div>
            )}
          </div>
        </section>
      </div>

      {/* 7. LIGHT MODE FOOTER */}
      <Footer onSelectCity={handleSelectCity} />
    </main>
  );
}
