import { useState, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import {
  Search,
  X,
  Star,
  Zap,
  Leaf,
  Tag,
  UtensilsCrossed,
  RotateCcw,
  MapPin,
} from 'lucide-react';
import { useCity } from '../context/CityContext';
import { getRestaurantsByCity } from '../data/multiCityRestaurants';
import RestaurantCard from '../components/common/RestaurantCard';
import FoodCard from '../components/common/FoodCard';
import Footer from '../components/layout/Footer';

const CUISINE_FILTERS = [
  'All',
  'Biryani',
  'Pizza',
  'Burger',
  'North Indian',
  'South Indian',
  'Chinese',
  'Street Food',
  'Italian',
  'Beverages',
];

export default function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const { selectedCity } = useCity();

  const [query, setQuery] = useState(searchParams.get('q') || '');
  const [selectedCuisine, setSelectedCuisine] = useState('All');
  const [priceRange, setPriceRange] = useState('all'); // 'all' | 'under200' | '200to350' | 'above350'
  const [minRating, setMinRating] = useState(0); // 0 | 4.0 | 4.5
  const [maxDeliveryTime, setMaxDeliveryTime] = useState(0); // 0 | 25 | 35
  const [vegOnly, setVegOnly] = useState(false);
  const [offersOnly, setOffersOnly] = useState(false);
  const [activeTab, setActiveTab] = useState('restaurants'); // 'restaurants' | 'dishes'

  const cityRestaurants = useMemo(
    () => getRestaurantsByCity(selectedCity?.slug || 'bengaluru'),
    [selectedCity]
  );

  // Build city-scoped dishes from all restaurants in selected city
  const cityDishes = useMemo(() => {
    const items = [];
    cityRestaurants.forEach((rest) => {
      (rest.menu || []).forEach((dish) => {
        items.push({
          ...dish,
          restaurantId: rest.id,
          restaurantName: rest.name,
          restaurantCity: rest.city,
          restaurantCitySlug: rest.citySlug,
          restaurantCoords: rest.coordinates,
          restaurantRating: rest.rating,
          deliveryMinutes: rest.deliveryMinutes,
        });
      });
    });
    return items;
  }, [cityRestaurants]);

  const filteredRestaurants = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cityRestaurants.filter((r) => {
      if (q) {
        const hitBasic =
          r.name.toLowerCase().includes(q) ||
          r.cuisine.toLowerCase().includes(q) ||
          r.location.toLowerCase().includes(q);
        const hitMenu = r.menu?.some(
          (m) => m.name.toLowerCase().includes(q) || (m.category && m.category.toLowerCase().includes(q))
        );
        if (!hitBasic && !hitMenu) return false;
      }

      if (selectedCuisine !== 'All') {
        const cLow = selectedCuisine.toLowerCase();
        const cuisineMatch = r.cuisine.toLowerCase().includes(cLow);
        const menuMatch = r.menu?.some((m) => (m.category || '').toLowerCase().includes(cLow));
        if (!cuisineMatch && !menuMatch) return false;
      }

      if (priceRange === 'under200' && r.startingPrice > 150) return false;
      if (priceRange === '200to350' && (r.startingPrice <= 150 || r.startingPrice > 250)) return false;
      if (priceRange === 'above350' && r.startingPrice <= 250) return false;

      if (minRating > 0 && r.rating < minRating) return false;
      if (maxDeliveryTime > 0 && (r.deliveryMinutes || 30) > maxDeliveryTime) return false;
      if (vegOnly && !r.isPureVeg) return false;
      if (offersOnly && !r.offer) return false;

      return true;
    });
  }, [cityRestaurants, query, selectedCuisine, priceRange, minRating, maxDeliveryTime, vegOnly, offersOnly]);

  const filteredDishes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return cityDishes
      .filter((d) => {
        if (q) {
          const hit =
            d.name.toLowerCase().includes(q) ||
            (d.desc && d.desc.toLowerCase().includes(q)) ||
            (d.category && d.category.toLowerCase().includes(q)) ||
            d.restaurantName.toLowerCase().includes(q);
          if (!hit) return false;
        }
        if (selectedCuisine !== 'All') {
          if (!(d.category || '').toLowerCase().includes(selectedCuisine.toLowerCase().replace(' ', '-'))) {
            return false;
          }
        }
        if (vegOnly && !d.isVeg) return false;
        if (priceRange === 'under200' && d.price >= 200) return false;
        if (priceRange === '200to350' && (d.price < 200 || d.price > 350)) return false;
        if (priceRange === 'above350' && d.price <= 350) return false;
        if (minRating > 0 && (d.restaurantRating || 4.4) < minRating) return false;
        if (maxDeliveryTime > 0 && (d.deliveryMinutes || 30) > maxDeliveryTime) return false;
        return true;
      })
      .slice(0, 36);
  }, [cityDishes, query, selectedCuisine, vegOnly, priceRange, minRating, maxDeliveryTime]);

  const handleReset = () => {
    setQuery('');
    setSelectedCuisine('All');
    setPriceRange('all');
    setMinRating(0);
    setMaxDeliveryTime(0);
    setVegOnly(false);
    setOffersOnly(false);
    setSearchParams({});
  };

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        <section className="bb-search-hero">
          <div className="bb-search-hero__top">
            <div>
              <span className="bb-city-pill">
                <MapPin size={14} /> Searching inside {selectedCity?.name || 'Bengaluru'}, {selectedCity?.state}
              </span>
              <h1>Search Restaurants &amp; Dishes</h1>
            </div>
            <Link to="/" className="bb-btn bb-btn-secondary bb-btn-sm">
              Back to Home
            </Link>
          </div>

          <div className="bb-search-input-bar">
            <Search size={20} color="#6B7280" />
            <input
              type="text"
              placeholder={`Search biryani, pizza, burgers, or restaurants in ${selectedCity?.name}...`}
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchParams(e.target.value ? { q: e.target.value } : {});
              }}
              aria-label="Search food and restaurants"
            />
            {query && (
              <button type="button" onClick={() => setQuery('')} aria-label="Clear search">
                <X size={18} />
              </button>
            )}
          </div>

          {/* Cuisine Chips */}
          <div className="bb-chip-scroll">
            {CUISINE_FILTERS.map((c) => (
              <button
                key={c}
                type="button"
                className={`bb-chip-btn ${selectedCuisine === c ? 'active' : ''}`}
                onClick={() => setSelectedCuisine(c)}
              >
                {c}
              </button>
            ))}
          </div>

          {/* Advanced Filter Controls */}
          <div className="bb-advanced-filters">
            <select
              className="bb-select-pill"
              value={priceRange}
              onChange={(e) => setPriceRange(e.target.value)}
              aria-label="Filter by price range"
            >
              <option value="all">All Prices</option>
              <option value="under200">Under ₹200</option>
              <option value="200to350">₹200 – ₹350</option>
              <option value="above350">Above ₹350</option>
            </select>

            <button
              type="button"
              className={`bb-filter-pill ${minRating === 4.5 ? 'active' : ''}`}
              onClick={() => setMinRating(minRating === 4.5 ? 0 : 4.5)}
            >
              <Star size={14} />
              <span>4.5+ Rated</span>
            </button>

            <button
              type="button"
              className={`bb-filter-pill ${maxDeliveryTime === 28 ? 'active' : ''}`}
              onClick={() => setMaxDeliveryTime(maxDeliveryTime === 28 ? 0 : 28)}
            >
              <Zap size={14} />
              <span>Under 28 mins</span>
            </button>

            <button
              type="button"
              className={`bb-filter-pill ${vegOnly ? 'active veg' : ''}`}
              onClick={() => setVegOnly((p) => !p)}
            >
              <Leaf size={14} />
              <span>Vegetarian Only</span>
            </button>

            <button
              type="button"
              className={`bb-filter-pill ${offersOnly ? 'active' : ''}`}
              onClick={() => setOffersOnly((p) => !p)}
            >
              <Tag size={14} />
              <span>Active Offers</span>
            </button>

            <button type="button" className="bb-filter-pill clear" onClick={handleReset}>
              <RotateCcw size={14} />
              <span>Reset</span>
            </button>
          </div>
        </section>

        {/* Results Switch Tabs */}
        <div className="bb-tabs-row">
          <button
            type="button"
            className={`bb-tab-btn ${activeTab === 'restaurants' ? 'active' : ''}`}
            onClick={() => setActiveTab('restaurants')}
          >
            Restaurants ({filteredRestaurants.length})
          </button>
          <button
            type="button"
            className={`bb-tab-btn ${activeTab === 'dishes' ? 'active' : ''}`}
            onClick={() => setActiveTab('dishes')}
          >
            Dishes ({filteredDishes.length})
          </button>
        </div>

        {/* Results Area */}
        {activeTab === 'restaurants' ? (
          filteredRestaurants.length > 0 ? (
            <div className="bb-rest-grid" style={{ marginBottom: '48px' }}>
              {filteredRestaurants.map((rest) => (
                <RestaurantCard key={rest.id} restaurant={rest} />
              ))}
            </div>
          ) : (
            <div className="bb-empty-state" style={{ marginBottom: '48px' }}>
              <div className="bb-empty-state__icon">
                <UtensilsCrossed size={28} />
              </div>
              <h3>No restaurants found in {selectedCity?.name}</h3>
              <p>Try clearing your filters or searching for another cuisine or dish.</p>
              <button type="button" className="bb-btn bb-btn-primary" onClick={handleReset}>
                Reset Filters
              </button>
            </div>
          )
        ) : filteredDishes.length > 0 ? (
          <div className="bb-food-grid" style={{ marginBottom: '48px' }}>
            {filteredDishes.map((dish, idx) => (
              <FoodCard key={`${dish.restaurantId}-${dish.id}-${idx}`} dish={dish} />
            ))}
          </div>
        ) : (
          <div className="bb-empty-state" style={{ marginBottom: '48px' }}>
            <div className="bb-empty-state__icon">
              <UtensilsCrossed size={28} />
            </div>
            <h3>No matching dishes in {selectedCity?.name}</h3>
            <p>We couldn&apos;t find any dishes matching these filters in {selectedCity?.name}.</p>
            <button type="button" className="bb-btn bb-btn-primary" onClick={handleReset}>
              Reset Filters
            </button>
          </div>
        )}
      </div>

      <Footer />
    </main>
  );
}
