import { Link } from 'react-router-dom';

const FALLBACK_CUISINE_IMG =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=300&q=80';

/**
 * Reusable Light Mode CuisineCard with circular food photography and interactive selection ring.
 */
export default function CuisineCard({
  category,
  isActive = false,
  onClick = null,
}) {
  if (!category) return null;

  const inner = (
    <>
      <div className={`bb-cuisine-card__img-wrap ${isActive ? 'active' : ''}`}>
        <img
          src={category.img || FALLBACK_CUISINE_IMG}
          alt={category.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_CUISINE_IMG;
          }}
        />
      </div>
      <span className="bb-cuisine-card__label">{category.name}</span>
    </>
  );

  if (onClick) {
    return (
      <button
        type="button"
        className={`bb-cuisine-card ${isActive ? 'active' : ''}`}
        onClick={() => onClick(category.id)}
        title={`Filter by ${category.name}`}
      >
        {inner}
      </button>
    );
  }

  return (
    <Link
      to={category.route || `/category/${category.id}`}
      className={`bb-cuisine-card ${isActive ? 'active' : ''}`}
      title={`Explore ${category.name}`}
    >
      {inner}
    </Link>
  );
}
