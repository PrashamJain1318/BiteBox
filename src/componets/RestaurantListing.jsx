import { useState, useMemo } from 'react';
import { Link } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  ChevronDown,
  Zap,
  Star,
  Leaf,
  Tag,
  X,
  UtensilsCrossed,
  Check,
  Compass,
} from 'lucide-react';
import RestaurantCard from '../components/common/RestaurantCard';

export default function RestaurantListing({
  restaurants = [],
  activeCategory = null,
  onClearCategory = () => {},
  activeCity = null,
  onClearCity = () => {},
}) {
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState('relevance');
  const [isFastDeliveryOnly, setIsFastDeliveryOnly] = useState(false);
  const [isRating4Plus, setIsRating4Plus] = useState(false);
  const [isPureVegOnly, setIsPureVegOnly] = useState(false);
  const [hasOffersOnly, setHasOffersOnly] = useState(false);
  const [priceFilter, setPriceFilter] = useState('all');
  const [isSortDropdownOpen, setIsSortDropdownOpen] = useState(false);

  const filteredAndSortedRestaurants = useMemo(() => {
    let list = [...restaurants];

    const query = search.trim().toLowerCase();
    if (query) {
      list = list.filter((r) => {
        const matchesBasic =
          r.name.toLowerCase().includes(query) ||
          r.cuisine.toLowerCase().includes(query) ||
          r.location.toLowerCase().includes(query) ||
          (r.description && r.description.toLowerCase().includes(query));

        const matchesMenu = r.menu?.some(
          (m) =>
            m.name.toLowerCase().includes(query) ||
            (m.desc && m.desc.toLowerCase().includes(query)) ||
            (m.category && m.category.toLowerCase().includes(query))
        );

        return matchesBasic || matchesMenu;
      });
    }

    if (activeCategory) {
      list = list.filter((r) => {
        const cuisine = (r.cuisine || '').toLowerCase();
        const desc = (r.description || '').toLowerCase();
        const menuCats = r.menu?.map((m) => (m.category || '').toLowerCase()) || [];

        if (activeCategory === 'healthy') {
          return cuisine.includes('healthy') || cuisine.includes('salad') || r.isPureVeg;
        }
        return (
          cuisine.includes(activeCategory.replace('-', ' ')) ||
          cuisine.includes(activeCategory) ||
          desc.includes(activeCategory) ||
          menuCats.includes(activeCategory)
        );
      });
    }

    if (isFastDeliveryOnly) {
      list = list.filter((r) => (r.deliveryMinutes || 30) <= 28);
    }

    if (isRating4Plus) {
      list = list.filter((r) => r.rating >= 4.5);
    }

    if (isPureVegOnly) {
      list = list.filter((r) => r.isPureVeg);
    }

    if (hasOffersOnly) {
      list = list.filter((r) => Boolean(r.offer));
    }

    if (priceFilter === 'under200') {
      list = list.filter((r) => r.startingPrice <= 150);
    } else if (priceFilter === '200to350') {
      list = list.filter((r) => r.startingPrice > 150 && r.startingPrice <= 250);
    } else if (priceFilter === 'above350') {
      list = list.filter((r) => r.startingPrice > 250);
    }

    list.sort((a, b) => {
      if (sortBy === 'rating') return b.rating - a.rating;
      if (sortBy === 'delivery') return (a.deliveryMinutes || 30) - (b.deliveryMinutes || 30);
      if (sortBy === 'cost_asc') return a.startingPrice - b.startingPrice;
      if (sortBy === 'cost_desc') return b.startingPrice - a.startingPrice;
      return 0;
    });

    return list;
  }, [
    restaurants,
    search,
    activeCategory,
    isFastDeliveryOnly,
    isRating4Plus,
    isPureVegOnly,
    hasOffersOnly,
    priceFilter,
    sortBy,
  ]);

  const activeFiltersCount = [
    isFastDeliveryOnly,
    isRating4Plus,
    isPureVegOnly,
    hasOffersOnly,
    priceFilter !== 'all',
    activeCategory !== null,
    search.trim() !== '',
    sortBy !== 'relevance',
  ].filter(Boolean).length;

  const handleClearAllFilters = () => {
    setSearch('');
    setSortBy('relevance');
    setIsFastDeliveryOnly(false);
    setIsRating4Plus(false);
    setIsPureVegOnly(false);
    setHasOffersOnly(false);
    setPriceFilter('all');
    onClearCategory();
    onClearCity();
  };

  const sortLabels = {
    relevance: 'Relevance',
    rating: 'Rating: High to Low',
    delivery: 'Delivery Time: Fastest',
    cost_asc: 'Cost: Low to High',
    cost_desc: 'Cost: High to Low',
  };

  return (
    <section id="restaurants" className="bb-section">
      <div className="bb-section__header">
        <div>
          <h2 className="bb-section__title">
            {activeCity
              ? `Nearby Restaurants in ${activeCity}`
              : 'Nearby Restaurants'}
          </h2>
          <p className="bb-section__sub">
            {filteredAndSortedRestaurants.length} verified places open now {activeCity ? `serving ${activeCity}` : ''}
          </p>
        </div>

        <Link to="/search" className="bb-btn bb-btn-secondary bb-btn-sm">
          <Compass size={15} />
          <span>Advanced Search</span>
        </Link>
      </div>

      {/* FILTER & SORT TOOLBAR */}
      <div className="bb-toolbar">
        <div className="bb-toolbar__pills">
          <div className="bb-sort-wrap">
            <button
              type="button"
              className={`bb-filter-pill ${sortBy !== 'relevance' ? 'active' : ''}`}
              onClick={() => setIsSortDropdownOpen((prev) => !prev)}
            >
              <SlidersHorizontal size={14} />
              <span>Sort: {sortLabels[sortBy]}</span>
              <ChevronDown size={14} />
            </button>

            {isSortDropdownOpen && (
              <div className="bb-sort-menu">
                {Object.entries(sortLabels).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    className={`bb-sort-menu__item ${sortBy === key ? 'selected' : ''}`}
                    onClick={() => {
                      setSortBy(key);
                      setIsSortDropdownOpen(false);
                    }}
                  >
                    <span>{label}</span>
                    {sortBy === key && <Check size={14} color="#FF7900" />}
                  </button>
                ))}
              </div>
            )}
          </div>

          <button
            type="button"
            className={`bb-filter-pill ${isFastDeliveryOnly ? 'active' : ''}`}
            onClick={() => setIsFastDeliveryOnly((p) => !p)}
          >
            <Zap size={14} />
            <span>Fast Delivery</span>
          </button>

          <button
            type="button"
            className={`bb-filter-pill ${isRating4Plus ? 'active' : ''}`}
            onClick={() => setIsRating4Plus((p) => !p)}
          >
            <Star size={14} />
            <span>Ratings 4.5+</span>
          </button>

          <button
            type="button"
            className={`bb-filter-pill ${isPureVegOnly ? 'active veg' : ''}`}
            onClick={() => setIsPureVegOnly((p) => !p)}
          >
            <Leaf size={14} />
            <span>Pure Veg</span>
          </button>

          <button
            type="button"
            className={`bb-filter-pill ${hasOffersOnly ? 'active' : ''}`}
            onClick={() => setHasOffersOnly((p) => !p)}
          >
            <Tag size={14} />
            <span>Offers</span>
          </button>

          <button
            type="button"
            className={`bb-filter-pill ${priceFilter === 'under200' ? 'active' : ''}`}
            onClick={() => setPriceFilter(priceFilter === 'under200' ? 'all' : 'under200')}
          >
            <span>Under ₹150</span>
          </button>

          <button
            type="button"
            className={`bb-filter-pill ${priceFilter === '200to350' ? 'active' : ''}`}
            onClick={() => setPriceFilter(priceFilter === '200to350' ? 'all' : '200to350')}
          >
            <span>₹150 – ₹250</span>
          </button>

          {activeFiltersCount > 0 && (
            <button
              type="button"
              className="bb-filter-pill clear"
              onClick={handleClearAllFilters}
            >
              <X size={14} />
              <span>Reset ({activeFiltersCount})</span>
            </button>
          )}
        </div>

        <div className="bb-toolbar__search">
          <Search size={16} color="#6B7280" />
          <input
            type="text"
            placeholder="Filter by name, cuisine or dish..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
          {search && (
            <button type="button" onClick={() => setSearch('')} aria-label="Clear filter">
              <X size={14} />
            </button>
          )}
        </div>
      </div>

      {activeCategory && (
        <div className="bb-active-chip-banner">
          <span>
            Active Cuisine Filter: <strong>{activeCategory.toUpperCase()}</strong>
          </span>
          <button type="button" onClick={onClearCategory}>
            Clear Filter <X size={14} />
          </button>
        </div>
      )}

      {/* RESTAURANT GRID */}
      {filteredAndSortedRestaurants.length > 0 ? (
        <div className="bb-rest-grid">
          {filteredAndSortedRestaurants.map((restaurant) => (
            <RestaurantCard key={restaurant.id} restaurant={restaurant} />
          ))}
        </div>
      ) : (
        <div className="bb-empty-state">
          <div className="bb-empty-state__icon">
            <UtensilsCrossed size={28} />
          </div>
          <h3>No matching restaurants in {activeCity || 'this area'}</h3>
          <p>
            Try adjusting your filters or clearing your search query to explore more dishes.
          </p>
          <button type="button" className="bb-btn bb-btn-primary" onClick={handleClearAllFilters}>
            Reset All Filters
          </button>
        </div>
      )}
    </section>
  );
}
