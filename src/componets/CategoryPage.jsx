import { useState, useMemo } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Search, X, Leaf, Flame, ArrowLeft } from 'lucide-react';
import { products } from '../data/product';
import FoodCard from '../components/common/FoodCard';
import FoodCategories from './FoodCategories';
import Footer from '../components/layout/Footer';

export const CATEGORY_META = {
  biryani: {
    name: 'Biryani',
    tagline: 'Authentic royal dum biryanis layered with aromatic spices and saffron.',
    bannerImg: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=1200&q=80',
  },
  pizza: {
    name: 'Pizzas',
    tagline: 'Hand-tossed sourdough and wood-fired pizzas loaded with fresh mozzarella and toppings.',
    bannerImg: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=1200&q=80',
  },
  burger: {
    name: 'Burgers',
    tagline: 'Flame-grilled smash patties, brioche buns, melted cheddar, and secret sauces.',
    bannerImg: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=1200&q=80',
  },
  sandwich: {
    name: 'Sandwiches',
    tagline: 'Crispy sourdough toasties, deli baguettes, and three-layer club sandwiches.',
    bannerImg: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=1200&q=80',
  },
  beverages: {
    name: 'Beverages',
    tagline: 'Artisanal cold brews, fresh thick shakes, boba teas, and fruit coolers.',
    bannerImg: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=1200&q=80',
  },
  'south-indian': {
    name: 'South Indian',
    tagline: 'Crispy ghee roast dosas, fluffy steamed idlis, and piping hot sambar.',
    bannerImg: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=1200&q=80',
  },
  'north-indian': {
    name: 'North Indian',
    tagline: 'Rich paneer butter masala, slow-cooked dal makhani, and clay-oven tandoori breads.',
    bannerImg: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=1200&q=80',
  },
  healthy: {
    name: 'Healthy Food',
    tagline: 'Fresh protein bowls, crisp Mediterranean salads, and balanced nutrition meals.',
    bannerImg: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',
  },
  cakes: {
    name: 'Cakes',
    tagline: 'Celebration cakes, Belgian chocolate gateaux, and creamy cheesecakes.',
    bannerImg: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=1200&q=80',
  },
  desserts: {
    name: 'Desserts',
    tagline: 'Hot gulab jamuns, rasmalai, sizzling brownies, and waffle sundaes.',
    bannerImg: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=1200&q=80',
  },
  chinese: {
    name: 'Chinese',
    tagline: 'Wok-tossed Hakka noodles, Schezwan fried rice, and steamed dim sum dumplings.',
    bannerImg: 'https://images.unsplash.com/photo-1541696432-82c6da8ce7bf?auto=format&fit=crop&w=1200&q=80',
  },
  pasta: {
    name: 'Pasta',
    tagline: 'Creamy Alfredo, spicy Arrabbiata, basil pesto fusilli, and cheesy lasagna.',
    bannerImg: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=1200&q=80',
  },
  rolls: {
    name: 'Rolls',
    tagline: 'Flaky kathi rolls, juicy shawarmas, and spiced frankies rolled to perfection.',
    bannerImg: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=1200&q=80',
  },
};

const ALIAS_MAP = {
  pizzas: 'pizza',
  burgers: 'burger',
  sandwiches: 'sandwich',
  bevarage: 'beverages',
  beverages: 'beverages',
  dessert: 'desserts',
  desserts: 'desserts',
  cake: 'cakes',
  cakes: 'cakes',
  roll: 'rolls',
  rolls: 'rolls',
};

export default function CategoryPage({ categoryId: propCategory }) {
  const params = useParams();
  const rawId = (propCategory || params.categoryId || 'pizza').toLowerCase();
  const resolvedCategory = ALIAS_MAP[rawId] || rawId;

  const meta = CATEGORY_META[resolvedCategory] || {
    name: resolvedCategory.toUpperCase(),
    tagline: 'Explore our delicious selection prepared fresh for you.',
    bannerImg: 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=1200&q=80',
  };

  const [dietFilter, setDietFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortBy, setSortBy] = useState('popular');

  const categoryProducts = useMemo(() => {
    let list =
      resolvedCategory === 'healthy'
        ? products.filter((p) => p.isVeg && (p.category === 'sandwich' || p.category === 'south-indian' || p.category === 'beverages'))
        : products.filter((p) => p.category === resolvedCategory);

    if (dietFilter === 'veg') list = list.filter((p) => p.isVeg);
    if (dietFilter === 'non-veg') list = list.filter((p) => !p.isVeg);

    const q = searchQuery.trim().toLowerCase();
    if (q) {
      list = list.filter(
        (p) => p.name.toLowerCase().includes(q) || p.desc.toLowerCase().includes(q)
      );
    }

    if (sortBy === 'price_asc') list = [...list].sort((a, b) => a.price - b.price);
    if (sortBy === 'price_desc') list = [...list].sort((a, b) => b.price - a.price);

    return list;
  }, [resolvedCategory, dietFilter, searchQuery, sortBy]);

  return (
    <main className="bb-page-shell">
      <div className="bb-container">
        <div className="bb-category-hero">
          <div className="bb-category-hero__text">
            <Link to="/" className="bb-back-link">
              <ArrowLeft size={15} /> Back to Home
            </Link>
            <h1>{meta.name}</h1>
            <p>{meta.tagline}</p>
            <span className="bb-pill-badge">{categoryProducts.length} dishes available</span>
          </div>
          <div className="bb-category-hero__img">
            <img src={meta.bannerImg} alt={meta.name} />
          </div>
        </div>

        <FoodCategories selectedCategory={resolvedCategory} />

        <div className="bb-toolbar">
          <div className="bb-toolbar__pills">
            <button
              type="button"
              className={`bb-filter-pill ${dietFilter === 'all' ? 'active' : ''}`}
              onClick={() => setDietFilter('all')}
            >
              All ({products.filter((p) => p.category === resolvedCategory).length || categoryProducts.length})
            </button>
            <button
              type="button"
              className={`bb-filter-pill ${dietFilter === 'veg' ? 'active veg' : ''}`}
              onClick={() => setDietFilter(dietFilter === 'veg' ? 'all' : 'veg')}
            >
              <Leaf size={14} /> Pure Veg
            </button>
            <button
              type="button"
              className={`bb-filter-pill ${dietFilter === 'non-veg' ? 'active' : ''}`}
              onClick={() => setDietFilter(dietFilter === 'non-veg' ? 'all' : 'non-veg')}
            >
              <Flame size={14} /> Non-Veg
            </button>
            <select
              className="bb-select-pill"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              aria-label="Sort dishes"
            >
              <option value="popular">Sort: Popular</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
            </select>
          </div>

          <div className="bb-toolbar__search">
            <Search size={16} color="#6B7280" />
            <input
              type="text"
              placeholder={`Search inside ${meta.name}...`}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
            {searchQuery && (
              <button type="button" onClick={() => setSearchQuery('')} aria-label="Clear">
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {categoryProducts.length > 0 ? (
          <div className="bb-food-grid" style={{ marginBottom: '48px' }}>
            {categoryProducts.map((item) => (
              <FoodCard key={item.id} dish={item} variant="grid" />
            ))}
          </div>
        ) : (
          <div className="bb-empty-state" style={{ marginBottom: '48px' }}>
            <h3>No dishes match your filter</h3>
            <p>Try resetting your search or dietary filters to view all {meta.name} options.</p>
            <button
              type="button"
              className="bb-btn bb-btn-primary"
              onClick={() => {
                setDietFilter('all');
                setSearchQuery('');
              }}
            >
              Reset Filters
            </button>
          </div>
        )}
      </div>
      <Footer />
    </main>
  );
}
