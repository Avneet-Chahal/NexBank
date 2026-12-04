import React, { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import "./PublicNavbar.css";

/**
 * PublicNavbar Component
 * 
 * Master navigation bar across all Public Banking Website pages:
 * 1. Home (/)
 * 2. Products (/products)
 * 3. Services (/services)
 * 4. Security (/security)
 * 5. About Us (/about)
 * 6. Contact (/contact)
 * 7. Help (/help)
 * 
 * Supports both modern React Router declarative navigation and legacy onNavigate callbacks.
 * 
 * @param {object} props
 * @param {string} [props.activePage] - Optional manual override
 * @param {function} [props.onNavigate] - Optional legacy navigation callback
 */
export function PublicNavbar({ activePage, onNavigate }) {
  const [isScrolled, setIsScrolled] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();

  // Determine active path from location.pathname if activePage not explicitly provided
  const currentPath = location?.pathname || "/";
  const activeKey =
    activePage ||
    (currentPath === "/" ? "home" : currentPath.replace(/^\//, ""));

  useEffect(() => {
    const handleScroll = () => {
      setIsScrolled(window.scrollY > 20);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const handleNavClick = (targetPath, pageKey) => {
    setIsMobileMenuOpen(false);
    if (onNavigate) {
      onNavigate(pageKey);
    } else {
      navigate(targetPath);
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const navLinks = [
    { key: "home", label: "Home", to: "/" },
    { key: "products", label: "Products", to: "/products" },
    { key: "services", label: "Services", to: "/services" },
    { key: "security", label: "Security", to: "/security" },
    { key: "about", label: "About Us", to: "/about" },
    { key: "contact", label: "Contact", to: "/contact" },
    { key: "help", label: "Help & FAQs", to: "/help" }
  ];

  return (
    <header className={`landing-nav ${isScrolled ? "landing-nav--scrolled" : ""}`}>
      <div className="landing-nav__container">
        
        {/* Left: Brand Logo & Identity */}
        <div 
          className="landing-nav__brand"
          onClick={() => handleNavClick("/", "home")}
          role="button"
          tabIndex={0}
          aria-label="NexBank Home"
        >
          <BrandLogo size="default" light showTagline />
        </div>

        {/* Center: Desktop Navigation Links */}
        <nav className="landing-nav__links" aria-label="Public Website Navigation">
          {navLinks.map((link) => {
            const isActive = activeKey === link.key || currentPath === link.to;
            return (
              <button
                key={link.key}
                type="button"
                className={`landing-nav__link ${isActive ? "landing-nav__link--active" : ""}`}
                onClick={() => handleNavClick(link.to, link.key)}
                aria-current={isActive ? "page" : undefined}
              >
                <span>{link.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right: Auth Actions (Customer Login & Open Account) */}
        <div className="landing-nav__actions">
          <Link
            to="/signin"
            id="public-customer-login-btn"
            className="landing-nav__login-btn"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            <svg 
              viewBox="0 0 24 24" 
              fill="none" 
              stroke="currentColor" 
              strokeWidth="2" 
              width="16" 
              height="16"
              className="landing-nav__login-icon"
            >
              <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
              <circle cx="12" cy="7" r="4" />
            </svg>
            <span>Customer Login</span>
          </Link>

          <Link
            to="/register"
            id="public-open-account-btn"
            className="landing-nav__register-btn-desktop"
            onClick={() => setIsMobileMenuOpen(false)}
          >
            Open Account
          </Link>

          {/* Mobile Hamburger Toggle Button */}
          <button
            type="button"
            className="landing-nav__mobile-toggle"
            onClick={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
            aria-label={isMobileMenuOpen ? "Close menu" : "Open menu"}
            aria-expanded={isMobileMenuOpen}
          >
            {isMobileMenuOpen ? (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="22" height="22">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="22" height="22">
                <line x1="4" y1="7" x2="20" y2="7" />
                <line x1="4" y1="12" x2="20" y2="12" />
                <line x1="4" y1="17" x2="20" y2="17" />
              </svg>
            )}
          </button>
        </div>

      </div>

      {/* Mobile Drawer Dropdown */}
      {isMobileMenuOpen && (
        <div className="landing-nav__mobile-drawer">
          <div className="landing-nav__mobile-links">
            {navLinks.map((link) => {
              const isActive = activeKey === link.key || currentPath === link.to;
              return (
                <button
                  key={link.key}
                  type="button"
                  className={`landing-nav__mobile-link ${isActive ? "landing-nav__mobile-link--active" : ""}`}
                  onClick={() => handleNavClick(link.to, link.key)}
                  aria-current={isActive ? "page" : undefined}
                >
                  {link.label}
                </button>
              );
            })}
          </div>

          <div className="landing-nav__mobile-actions">
            <Link
              to="/signin"
              className="landing-nav__mobile-login-btn"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Customer Login
            </Link>

            <Link
              to="/register"
              className="landing-nav__mobile-register-btn"
              onClick={() => setIsMobileMenuOpen(false)}
            >
              Create Account
            </Link>
          </div>
        </div>
      )}
    </header>
  );
}

export default PublicNavbar;
