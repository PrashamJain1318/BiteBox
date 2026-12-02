import { Link } from 'react-router-dom';

/**
 * Reusable Light Mode Sidebar component for Admin, Partner, Profile, and Menu sections.
 */
export default function Sidebar({
  brandTitle = 'BiteBox',
  brandSubtitle = '',
  brandIcon = null,
  items = [],
  activeId = '',
  onSelect = () => {},
  footerContent = null,
  className = '',
}) {
  return (
    <aside className={`bb-sidebar ${className}`} aria-label={brandTitle}>
      {(brandTitle || brandIcon) && (
        <div className="bb-sidebar__brand">
          {brandIcon && <div className="bb-sidebar__brand-icon">{brandIcon}</div>}
          <div className="bb-sidebar__brand-meta">
            <strong>{brandTitle}</strong>
            {brandSubtitle && <span>{brandSubtitle}</span>}
          </div>
        </div>
      )}

      <nav className="bb-sidebar__nav">
        {items.map((item) => {
          const isActive = item.id === activeId;
          const IconComponent = item.icon;
          const content = (
            <>
              <span className="bb-sidebar__item-left">
                {IconComponent && <IconComponent size={18} strokeWidth={2} />}
                <span>{item.label}</span>
              </span>
              {item.badge !== undefined && item.badge !== null && item.badge !== 0 && (
                <span className={`bb-sidebar__badge ${isActive ? 'active' : ''}`}>
                  {item.badge}
                </span>
              )}
            </>
          );

          if (item.to) {
            return (
              <Link
                key={item.id}
                to={item.to}
                className={`bb-sidebar__item ${isActive ? 'active' : ''}`}
              >
                {content}
              </Link>
            );
          }

          return (
            <button
              key={item.id}
              type="button"
              className={`bb-sidebar__item ${isActive ? 'active' : ''}`}
              onClick={() => onSelect(item.id)}
            >
              {content}
            </button>
          );
        })}
      </nav>

      {footerContent && <div className="bb-sidebar__footer">{footerContent}</div>}
    </aside>
  );
}
