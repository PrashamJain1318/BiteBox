import { useState } from 'react';
import { Tag, Copy, Check, Sparkles, Truck, Gift } from 'lucide-react';

/**
 * Reusable Light Mode Promotional Offer card consuming backend-configured coupon data.
 */
export default function Offer({ coupon, onApply = null }) {
  const [copied, setCopied] = useState(false);

  if (!coupon) return null;

  const getVisualStyle = (code = '', discountType = '') => {
    const upper = code.toUpperCase();
    if (discountType === 'free_delivery' || upper.includes('FREE')) {
      return {
        icon: Truck,
        eyebrow: 'FREE DELIVERY',
        accentClass: 'offer-accent-green',
      };
    }
    if (upper.includes('WELCOME') || coupon.firstOrderOnly) {
      return {
        icon: Sparkles,
        eyebrow: 'FIRST ORDER DEAL',
        accentClass: 'offer-accent-orange',
      };
    }
    if (upper.includes('BOGO') || upper.includes('GET1')) {
      return {
        icon: Gift,
        eyebrow: 'BUY 1 GET 1',
        accentClass: 'offer-accent-amber',
      };
    }
    return {
      icon: Tag,
      eyebrow: 'BITEBOX REWARD',
      accentClass: 'offer-accent-orange',
    };
  };

  const { icon: IconComp, eyebrow, accentClass } = getVisualStyle(
    coupon.code,
    coupon.discountType
  );

  const handleCopy = (e) => {
    e.stopPropagation();
    try {
      navigator.clipboard?.writeText(coupon.code);
    } catch {
      // ignore clipboard restrictions
    }
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
    if (onApply) onApply(coupon.code);
  };

  const headline =
    coupon.discountType === 'free_delivery'
      ? 'Zero Delivery Fee'
      : coupon.discountType === 'flat'
      ? `Flat ₹${coupon.discountValue} OFF`
      : `${coupon.discountValue}% OFF${coupon.maxDiscount ? ` up to ₹${coupon.maxDiscount}` : ''}`;

  return (
    <div className={`bb-offer-card ${accentClass}`}>
      <div className="bb-offer-card__top">
        <span className="bb-offer-card__eyebrow">
          <IconComp size={14} strokeWidth={2.2} />
          <span>{eyebrow}</span>
        </span>
        {coupon.minOrderValue > 0 && (
          <span className="bb-offer-card__min">Min. ₹{coupon.minOrderValue}</span>
        )}
      </div>

      <h3 className="bb-offer-card__title">{headline}</h3>
      <p className="bb-offer-card__desc">{coupon.description}</p>

      <div className="bb-offer-card__bottom">
        <span className="bb-offer-card__code">{coupon.code}</span>
        <button
          type="button"
          className={`bb-offer-card__copy-btn ${copied ? 'copied' : ''}`}
          onClick={handleCopy}
        >
          {copied ? <Check size={14} strokeWidth={2.5} /> : <Copy size={14} strokeWidth={2.2} />}
          <span>{copied ? 'Copied!' : 'Copy Code'}</span>
        </button>
      </div>
    </div>
  );
}
