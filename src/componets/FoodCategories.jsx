import { useState, useRef } from 'react';
import { ChevronLeft, ChevronRight, Grid3X3 } from 'lucide-react';
import CuisineCard from '../components/common/CuisineCard';

export const FOOD_CATEGORIES = [
  {
    id: 'biryani',
    name: 'Biryani',
    img: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?auto=format&fit=crop&w=300&q=80',
    route: '/biryani',
  },
  {
    id: 'pizza',
    name: 'Pizza',
    img: 'https://images.unsplash.com/photo-1513104890138-7c749659a591?auto=format&fit=crop&w=300&q=80',
    route: '/pizza',
  },
  {
    id: 'burger',
    name: 'Burger',
    img: 'https://images.unsplash.com/photo-1568901346375-23c9450c58cd?auto=format&fit=crop&w=300&q=80',
    route: '/burger',
  },
  {
    id: 'chinese',
    name: 'Chinese',
    img: 'https://images.unsplash.com/photo-1541696432-82c6da8ce7bf?auto=format&fit=crop&w=300&q=80',
    route: '/chinese',
  },
  {
    id: 'north-indian',
    name: 'North Indian',
    img: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?auto=format&fit=crop&w=300&q=80',
    route: '/north-indian',
  },
  {
    id: 'south-indian',
    name: 'South Indian',
    img: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?auto=format&fit=crop&w=300&q=80',
    route: '/south-indian',
  },
  {
    id: 'beverages',
    name: 'Beverages',
    img: 'https://images.unsplash.com/photo-1517701604599-bb29b565090c?auto=format&fit=crop&w=300&q=80',
    route: '/beverages',
  },
  {
    id: 'healthy',
    name: 'Healthy Food',
    img: 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=300&q=80',
    route: '/category/healthy',
  },
  {
    id: 'sandwich',
    name: 'Sandwiches',
    img: 'https://images.unsplash.com/photo-1528735602780-2552fd46c7af?auto=format&fit=crop&w=300&q=80',
    route: '/sandwich',
  },
  {
    id: 'cakes',
    name: 'Cakes',
    img: 'https://images.unsplash.com/photo-1578985545062-69928b1d9587?auto=format&fit=crop&w=300&q=80',
    route: '/cakes',
  },
  {
    id: 'desserts',
    name: 'Desserts',
    img: 'https://images.unsplash.com/photo-1551024709-8f23befc6f87?auto=format&fit=crop&w=300&q=80',
    route: '/desserts',
  },
  {
    id: 'pasta',
    name: 'Pasta',
    img: 'https://images.unsplash.com/photo-1551183053-bf91a1d81141?auto=format&fit=crop&w=300&q=80',
    route: '/pasta',
  },
  {
    id: 'rolls',
    name: 'Rolls',
    img: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?auto=format&fit=crop&w=300&q=80',
    route: '/rolls',
  },
];

export default function FoodCategories({
  selectedCategory = null,
  onSelectCategory = null,
}) {
  const scrollRef = useRef(null);
  const [showAll, setShowAll] = useState(false);

  const visibleCategories = showAll ? FOOD_CATEGORIES : FOOD_CATEGORIES.slice(0, 8);

  const handleScroll = (direction) => {
    if (scrollRef.current) {
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -340 : 340,
        behavior: 'smooth',
      });
    }
  };

  return (
    <section className="bb-section" aria-label="Cuisine Categories">
      <div className="bb-section__header">
        <div>
          <h2 className="bb-section__title">What&apos;s on your mind?</h2>
          <p className="bb-section__sub">Explore fresh flavors curated by cuisine</p>
        </div>

        <div className="bb-section__controls">
          <button
            type="button"
            className="bb-circle-nav-btn"
            onClick={() => handleScroll('left')}
            aria-label="Scroll cuisines left"
          >
            <ChevronLeft size={18} strokeWidth={2.3} />
          </button>
          <button
            type="button"
            className="bb-circle-nav-btn"
            onClick={() => handleScroll('right')}
            aria-label="Scroll cuisines right"
          >
            <ChevronRight size={18} strokeWidth={2.3} />
          </button>
        </div>
      </div>

      <div className="bb-cuisine-row" ref={scrollRef}>
        {visibleCategories.map((cat) => (
          <CuisineCard
            key={cat.id}
            category={cat}
            isActive={selectedCategory === cat.id}
            onClick={onSelectCategory}
          />
        ))}

        {/* "More" toggle pill card */}
        <button
          type="button"
          className="bb-cuisine-card bb-cuisine-more-card"
          onClick={() => setShowAll((prev) => !prev)}
          aria-expanded={showAll}
        >
          <div className="bb-cuisine-card__more-circle">
            <Grid3X3 size={24} strokeWidth={2} />
          </div>
          <span className="bb-cuisine-card__label">{showAll ? 'Show Less' : 'More'}</span>
        </button>
      </div>
    </section>
  );
}
