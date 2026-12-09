import React from "react";
import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import "./PublicFooter.css";

export function PublicFooter() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="nex-pub-footer">
      <div className="nex-pub-footer__container">
        <div className="nex-pub-footer__main">
          <div className="nex-pub-footer__brand">
            <Link
              to="/"
              className="nex-pub-footer__logo-link"
              aria-label="NexBank home"
              onClick={scrollToTop}
            >
              <BrandLogo size="default" light showTagline />
            </Link>
            <p className="nex-pub-footer__desc">A clear, modern way to explore everyday digital banking.</p>
          </div>

          <nav className="nex-pub-footer__navigation" aria-label="Footer">
            <div className="nex-pub-footer__group">
              <h2 className="nex-pub-footer__heading">Explore</h2>
              <ul className="nex-pub-footer__links">
                <li><Link to="/products" onClick={scrollToTop}>Products</Link></li>
                <li><Link to="/services" onClick={scrollToTop}>Services</Link></li>
                <li><Link to="/security" onClick={scrollToTop}>Security</Link></li>
                <li><Link to="/about" onClick={scrollToTop}>About us</Link></li>
              </ul>
            </div>
            <div className="nex-pub-footer__group">
              <h2 className="nex-pub-footer__heading">Support</h2>
              <ul className="nex-pub-footer__links">
                <li><Link to="/contact" onClick={scrollToTop}>Contact</Link></li>
                <li><Link to="/help" onClick={scrollToTop}>Help &amp; FAQs</Link></li>
              </ul>
            </div>
          </nav>
        </div>

        <div className="nex-pub-footer__notice" aria-label="Project disclosure">
          NexBank is an educational banking project. No real funds or banking transactions are involved.
        </div>

        <div className="nex-pub-footer__bottom">
          <p className="nex-pub-footer__copy">
            &copy; {new Date().getFullYear()} NexBank
          </p>
          <Link className="nex-pub-footer__legal-link" to="/terms" onClick={scrollToTop}>
            Terms &amp; Conditions
          </Link>
        </div>
      </div>
    </footer>
  );
}

export default PublicFooter;
