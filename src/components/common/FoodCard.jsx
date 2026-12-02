import { useState, useContext } from 'react';
import { Plus, Minus, ShoppingBag, Star } from 'lucide-react';
import { CartContext } from '../../context/cartContext';

const FALLBACK_FOOD_IMG =
  'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?auto=format&fit=crop&w=400&q=80';

/**
 * Reusable Light Mode FoodCard supporting 'grid' (category/search) and 'row' (restaurant menu) layouts.
 */
export default function FoodCard({
  dish,
  variant = 'grid',
  onAddOverride = null,
  onDecreaseOverride = null,
}) {
  const { cart, setCart } = useContext(CartContext);
  const [pulse, setPulse] = useState(false);

  if (!dish) return null;

  const cartItem = cart.find((item) => item.id === dish.id);
  const quantity = cartItem ? cartItem.qty || 1 : 0;

  const triggerPulse = () => {
    setPulse(true);
    setTimeout(() => setPulse(false), 380);
  };

  const handleAdd = () => {
    triggerPulse();
    if (onAddOverride) {
      onAddOverride(dish);
      return;
    }
    if (cartItem) {
      setCart(cart.map((item) => (item.id === dish.id ? { ...item, qty: (item.qty || 1) + 1 } : item)));
    } else {
      setCart([...cart, { ...dish, qty: 1 }]);
    }
  };

  const handleDecrease = () => {
    if (onDecreaseOverride) {
      onDecreaseOverride(dish.id);
      return;
    }
    if (!cartItem) return;
    if ((cartItem.qty || 1) <= 1) {
      setCart(cart.filter((item) => item.id !== dish.id));
    } else {
      setCart(cart.map((item) => (item.id === dish.id ? { ...item, qty: item.qty - 1 } : item)));
    }
  };

  const isUnavailable = dish.isAvailable === false;

  if (variant === 'row') {
    return (
      <article className={`bb-food-row ${pulse ? 'bb-pulse' : ''} ${isUnavailable ? 'is-unavailable' : ''}`}>
        <div className="bb-food-row__info">
          <div className="bb-food-row__badges">
            <span
              className={`bb-diet-mark ${dish.isVeg ? 'veg' : 'non-veg'}`}
              title={dish.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
            >
              <span className="bb-diet-mark__dot" />
            </span>
            {dish.bestseller && <span className="bb-bestseller-tag">Bestseller</span>}
            {isUnavailable && <span className="bb-unavailable-tag">Currently Unavailable</span>}
          </div>

          <h3 className="bb-food-row__title">{dish.name}</h3>
          <div className="bb-food-row__price-row">
            <span className="bb-food-row__price">₹{dish.price}</span>
            {dish.rating && (
              <span className="bb-food-row__rating">
                <Star size={12} fill="#16A34A" color="#16A34A" />
                <span>{dish.rating}</span>
              </span>
            )}
          </div>
          <p className="bb-food-row__desc">{dish.desc}</p>
        </div>

        <div className="bb-food-row__media">
          <img
            src={dish.img || FALLBACK_FOOD_IMG}
            alt={dish.name}
            loading="lazy"
            onError={(e) => {
              e.currentTarget.onerror = null;
              e.currentTarget.src = FALLBACK_FOOD_IMG;
            }}
          />
          <div className="bb-food-row__cta-wrap">
            {isUnavailable ? (
              <span className="bb-sold-out-pill">Unavailable</span>
            ) : quantity > 0 ? (
              <div className="bb-qty-pill">
                <button type="button" onClick={handleDecrease} aria-label="Decrease quantity">
                  <Minus size={14} strokeWidth={2.5} />
                </button>
                <span>{quantity}</span>
                <button type="button" onClick={handleAdd} aria-label="Increase quantity">
                  <Plus size={14} strokeWidth={2.5} />
                </button>
              </div>
            ) : (
              <button type="button" className="bb-add-btn" onClick={handleAdd}>
                ADD
              </button>
            )}
          </div>
        </div>
      </article>
    );
  }

  return (
    <article className={`bb-food-card ${pulse ? 'bb-pulse' : ''}`}>
      <div className="bb-food-card__media">
        <img
          src={dish.img || FALLBACK_FOOD_IMG}
          alt={dish.name}
          loading="lazy"
          onError={(e) => {
            e.currentTarget.onerror = null;
            e.currentTarget.src = FALLBACK_FOOD_IMG;
          }}
        />
        <span
          className={`bb-diet-mark bb-diet-mark--floating ${dish.isVeg ? 'veg' : 'non-veg'}`}
          title={dish.isVeg ? 'Vegetarian' : 'Non-Vegetarian'}
        >
          <span className="bb-diet-mark__dot" />
        </span>
      </div>

      <div className="bb-food-card__body">
        <div className="bb-food-card__header">
          <h3 title={dish.name}>{dish.name}</h3>
          <span className="bb-food-card__price">₹{dish.price}</span>
        </div>

        <p className="bb-food-card__desc">{dish.desc}</p>

        <div className="bb-food-card__actions">
          {quantity > 0 ? (
            <div className="bb-qty-pill bb-qty-pill--full">
              <button type="button" onClick={handleDecrease} aria-label="Decrease quantity">
                <Minus size={15} strokeWidth={2.5} />
              </button>
              <span>{quantity} in cart</span>
              <button type="button" onClick={handleAdd} aria-label="Increase quantity">
                <Plus size={15} strokeWidth={2.5} />
              </button>
            </div>
          ) : (
            <button type="button" className="bb-food-card__add-btn" onClick={handleAdd}>
              <ShoppingBag size={15} strokeWidth={2.2} />
              <span>Add to Cart</span>
            </button>
          )}
        </div>
      </div>
    </article>
  );
}
