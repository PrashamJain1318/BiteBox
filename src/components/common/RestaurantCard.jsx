import { Link } from 'react-router-dom';
import { Star, Clock, MapPin, Heart, Tag } from 'lucide-react';
import { useFavorites } from '../../context/FavoritesContext';

const FALLBACK_IMG =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=600&q=80';

/**
 * Reusable Light Mode Restaurant Card displaying photography, rating, time, distance, price range, offer badge & favorite action.
 */
export default function RestaurantCard({ restaurant, compact = false }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  if (!restaurant) return null;

  const restId = restaurant.id || restaurant.restaurantId;
  const favorited = isFavorite(restId);

  const handleFavoriteClick = (e) => {
    e.preventDefault();
    e.stopPropagation();
    toggleFavorite(restId);
  };

  return (
    <Link
      to={`/restaurant/${restId}`}
      className={`bb-rest-card ${compact ? 'bb-rest-card--compact' : ''}`}
    >
      <div className="bb-rest-card__media">
        <img
          src={restaurant.image || FALLBACK_IMG}
          alt={restaurant.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_IMG;
          }}
        />

        {/* Offer Badge */}
        {restaurant.offer && (
          <span className="bb-rest-card__offer">
            <Tag size={12} strokeWidth={2.3} />
            <span>{restaurant.offer}</span>
          </span>
        )}

        {/* Pure Veg Pill */}
        {restaurant.isPureVeg && (
          <span className="bb-rest-card__veg-pill">Pure Veg</span>
        )}

        {/* Favorite Heart Button */}
        <button
          type="button"
          className={`bb-rest-card__fav-btn ${favorited ? 'favorited' : ''}`}
          onClick={handleFavoriteClick}
          aria-label={favorited ? `Remove ${restaurant.name} from favorites` : `Save ${restaurant.name} to favorites`}
          title={favorited ? 'Saved in Favorites' : 'Add to Favorites'}
        >
          <Heart
            size={16}
            strokeWidth={2.2}
            fill={favorited ? '#FF5A00' : 'none'}
            color={favorited ? '#FF5A00' : '#202124'}
          />
        </button>
      </div>

      <div className="bb-rest-card__body">
        <div className="bb-rest-card__top-row">
          <h3 className="bb-rest-card__title" title={restaurant.name}>
            {restaurant.name}
          </h3>
          <span className="bb-rating-pill">
            <Star size={12} fill="currentColor" strokeWidth={2} />
            <span>{Number(restaurant.rating || 4.4).toFixed(1)}</span>
          </span>
        </div>

        <p className="bb-rest-card__cuisine" title={restaurant.cuisine}>
          {restaurant.cuisine}
        </p>

        <div className="bb-rest-card__meta">
          <span className="bb-meta-chip">
            <Clock size={13} strokeWidth={2.1} />
            <span>{restaurant.deliveryTime || '25-30 mins'}</span>
          </span>
          {restaurant.distance && (
            <span className="bb-meta-chip">
              <MapPin size={13} strokeWidth={2.1} />
              <span>{restaurant.distance}</span>
            </span>
          )}
        </div>

        <div className="bb-rest-card__footer">
          <span className="bb-rest-card__area" title={restaurant.location}>
            {restaurant.location}
          </span>
          <span className="bb-rest-card__price">
            {restaurant.costForTwo || `From ₹${restaurant.startingPrice || 149}`}
          </span>
        </div>
      </div>
    </Link>
  );
}
