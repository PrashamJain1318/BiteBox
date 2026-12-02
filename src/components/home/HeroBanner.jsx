import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronLeft, ChevronRight, Sparkles, Tag, Check, Copy, Compass } from 'lucide-react';
import bannerBurger from '../../assets/banners/banner-burger-20off.jpg';
import bannerPizza from '../../assets/banners/banner-pizza-bogo.jpg';
import bannerBiryani from '../../assets/banners/banner-biryani-100off.jpg';

const SLIDE_IMAGES = [
  {
    image: bannerBurger,
    alt: 'Crispy gourmet burger, seasoned fries and chilled beverage combo on BiteBox',
    categoryLabel: 'Burgers & Combos',
    categoryLink: '/burger',
  },
  {
    image: bannerPizza,
    alt: 'Wood-fired cheesy pizza slices prepared hot and fresh on BiteBox',
    categoryLabel: 'Artisan Pizzas',
    categoryLink: '/pizza',
  },
  {
    image: bannerBiryani,
    alt: 'Slow-cooked royal dum biryani with aromatic spices on BiteBox',
    categoryLabel: 'Royal Biryani & Curries',
    categoryLink: '/biryani',
  },
];

/**
 * Light Mode Homepage Hero section pairing clean BiteBox typography with backend-configured promotional offers.
 */
export default function HeroBanner({
  cityName = 'Bengaluru',
  offers = [],
  onExploreClick = () => {},
  onOrderNowClick = () => {},
}) {
  const [currentSlide, setCurrentSlide] = useState(0);
  const [isPaused, setIsPaused] = useState(false);
  const [copiedCode, setCopiedCode] = useState('');

  // Pair photography slides strictly with actual offers returned from backend API
  const slides = SLIDE_IMAGES.map((photo, idx) => {
    const matchedOffer = offers[idx] || offers[0] || null;
    return {
      ...photo,
      id: `hero-slide-${idx}`,
      offer: matchedOffer,
    };
  });

  const nextSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev + 1) % slides.length);
  }, [slides.length]);

  const prevSlide = useCallback(() => {
    setCurrentSlide((prev) => (prev - 1 + slides.length) % slides.length);
  }, [slides.length]);

  useEffect(() => {
    if (isPaused) return;
    const timer = setInterval(nextSlide, 4000);
    return () => clearInterval(timer);
  }, [isPaused, nextSlide]);

  const handleCopyCode = (code) => {
    if (!code) return;
    try {
      navigator.clipboard?.writeText(code);
    } catch {
      // ignore
    }
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(''), 2000);
  };

  const activeSlide = slides[currentSlide];

  return (
    <section
      className="bb-hero-section"
      aria-label="BiteBox Hero Showcase"
      onMouseEnter={() => setIsPaused(true)}
      onMouseLeave={() => setIsPaused(false)}
    >
      <div className="bb-hero-card">
        {/* Left: Brand Identity, Headline, Supporting Copy & CTAs */}
        <div className="bb-hero-content">
          <div className="bb-hero-eyebrow">
            <Sparkles size={14} strokeWidth={2.2} />
            <span>BiteBox Express • Delivering across {cityName}</span>
          </div>

          <h1 className="bb-hero-title">
            Hungry? Order Your Favorite Food on{' '}
            <span className="bb-hero-title-accent">BiteBox</span>
          </h1>

          <p className="bb-hero-subtitle">
            Fresh meals from top-rated neighborhood kitchens, artisan burger joints,
            and legendary local eateries delivered hot to your doorstep in minutes.
          </p>

          {/* Configured Offer Pill (only shown if backend offers exist) */}
          {activeSlide?.offer && (
            <div className="bb-hero-offer-strip">
              <div className="bb-hero-offer-left">
                <span className="bb-hero-offer-icon">
                  <Tag size={15} strokeWidth={2.2} />
                </span>
                <div>
                  <strong>{activeSlide.offer.code}</strong>
                  <span>{activeSlide.offer.description}</span>
                </div>
              </div>
              <button
                type="button"
                className="bb-hero-copy-btn"
                onClick={() => handleCopyCode(activeSlide.offer.code)}
              >
                {copiedCode === activeSlide.offer.code ? (
                  <>
                    <Check size={13} strokeWidth={2.5} />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy size={13} strokeWidth={2.2} />
                    <span>Copy</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Primary & Secondary CTAs */}
          <div className="bb-hero-actions">
            <button
              type="button"
              className="bb-btn bb-btn-primary bb-btn-lg"
              onClick={onOrderNowClick}
            >
              <span>Order Now</span>
              <ArrowRight size={18} strokeWidth={2.2} />
            </button>

            <Link
              to="/search"
              className="bb-btn bb-btn-secondary bb-btn-lg"
              onClick={onExploreClick}
            >
              <Compass size={18} strokeWidth={2.1} />
              <span>Explore Restaurants</span>
            </Link>
          </div>

          {/* Quick Trust Highlights */}
          <div className="bb-hero-stats">
            <div>
              <strong>20–30 min</strong>
              <span>Avg. Delivery</span>
            </div>
            <span className="bb-hero-stat-sep" />
            <div>
              <strong>11 Cities</strong>
              <span>Across India</span>
            </div>
            <span className="bb-hero-stat-sep" />
            <div>
              <strong>Live Map</strong>
              <span>Order Tracking</span>
            </div>
          </div>
        </div>

        {/* Right: Responsive Visual Carousel */}
        <div className="bb-hero-visual">
          <div className="bb-hero-carousel-frame">
            <div
              className="bb-hero-carousel-track"
              style={{ transform: `translateX(-${currentSlide * 100}%)` }}
            >
              {slides.map((slide, index) => (
                <div key={slide.id} className="bb-hero-slide">
                  <img
                    src={slide.image}
                    alt={slide.alt}
                    loading={index === 0 ? 'eager' : 'lazy'}
                  />
                  <Link to={slide.categoryLink} className="bb-hero-slide-pill">
                    <span>{slide.categoryLabel}</span>
                    <ArrowRight size={14} />
                  </Link>
                </div>
              ))}
            </div>

            <button
              type="button"
              className="bb-carousel-arrow prev"
              onClick={prevSlide}
              aria-label="Previous slide"
            >
              <ChevronLeft size={18} strokeWidth={2.4} />
            </button>
            <button
              type="button"
              className="bb-carousel-arrow next"
              onClick={nextSlide}
              aria-label="Next slide"
            >
              <ChevronRight size={18} strokeWidth={2.4} />
            </button>
          </div>

          {/* Carousel Indicators */}
          <div className="bb-hero-dots" role="tablist" aria-label="Hero slide selector">
            {slides.map((slide, idx) => (
              <button
                key={slide.id}
                type="button"
                role="tab"
                aria-selected={currentSlide === idx}
                aria-label={`Slide ${idx + 1}`}
                className={`bb-hero-dot ${currentSlide === idx ? 'active' : ''}`}
                onClick={() => setCurrentSlide(idx)}
              />
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
