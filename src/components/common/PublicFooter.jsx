import React from "react";
import { Link } from "react-router-dom";
import BrandLogo from "./BrandLogo";
import "./PublicFooter.css";

/**
 * NexBank – Corporate Public Footer Component
 * Inspired by HDFC Bank and SBI modern digital banking portals.
 */
export function PublicFooter() {
  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  return (
    <footer className="nex-pub-footer">
      <div className="nex-pub-footer__container">
        
        {/* Main 4-Column Grid */}
        <div className="nex-pub-footer__grid">
          
          {/* Brand & Overview */}
          <div className="nex-pub-footer__col nex-pub-footer__col--brand">
            <div className="nex-pub-footer__brand" onClick={scrollToTop}>
              <BrandLogo size="default" light showTagline />
            </div>
            <p className="nex-pub-footer__desc">
              India&apos;s next-generation digital banking experience. Engineered with modern financial ledger technology, 256-bit encryption architecture, and instant paperless self-service banking.
            </p>
            <div className="nex-pub-footer__cert-badge">
              <span className="nex-pub-footer__badge-dot" />
              <span>NexShield™ Secured Banking Environment</span>
            </div>
          </div>

          {/* Column 1: Products */}
          <div className="nex-pub-footer__col">
            <h4 className="nex-pub-footer__heading">Banking Products</h4>
            <ul className="nex-pub-footer__links">
              <li><Link to="/products" onClick={scrollToTop}>Regular Savings Account</Link></li>
              <li><Link to="/products" onClick={scrollToTop}>Digital Savings Account</Link></li>
              <li><Link to="/products" onClick={scrollToTop}>Business Current Account</Link></li>
              <li><Link to="/products" onClick={scrollToTop}>Fixed Deposits (FD) Calculator</Link></li>
              <li><Link to="/products" onClick={scrollToTop}>Recurring Deposits (RD)</Link></li>
              <li><Link to="/products" onClick={scrollToTop}>Personal &amp; Home Loans EMI</Link></li>
            </ul>
          </div>

          {/* Column 2: Digital Services */}
          <div className="nex-pub-footer__col">
            <h4 className="nex-pub-footer__heading">Digital Services</h4>
            <ul className="nex-pub-footer__links">
              <li><Link to="/services" onClick={scrollToTop}>Internet Banking (NetBanking)</Link></li>
              <li><Link to="/services" onClick={scrollToTop}>Instant Fund Transfers (IMPS/NEFT)</Link></li>
              <li><Link to="/services" onClick={scrollToTop}>Beneficiary Management</Link></li>
              <li><Link to="/services" onClick={scrollToTop}>Utility Bill Payments</Link></li>
              <li><Link to="/services" onClick={scrollToTop}>Virtual Debit Cards</Link></li>
              <li><Link to="/services" onClick={scrollToTop}>Digital Account Statements</Link></li>
            </ul>
          </div>

          {/* Column 3: Security & Support */}
          <div className="nex-pub-footer__col">
            <h4 className="nex-pub-footer__heading">Security &amp; Support</h4>
            <ul className="nex-pub-footer__links">
              <li><Link to="/security" onClick={scrollToTop}>Security Centre</Link></li>
              <li><Link to="/security" onClick={scrollToTop}>Phishing &amp; Fraud Advisory</Link></li>
              <li><Link to="/help" onClick={scrollToTop}>Help Centre &amp; FAQs</Link></li>
              <li><Link to="/contact" onClick={scrollToTop}>Contact Customer Care</Link></li>
              <li><Link to="/contact" onClick={scrollToTop}>Sample Branch &amp; ATM Locator</Link></li>
              <li><Link to="/about" onClick={scrollToTop}>About NexBank</Link></li>
            </ul>
          </div>

        </div>

        {/* Demo Helpline & Regulatory Strip */}
        <div className="nex-pub-footer__disclaimer-bar">
          <div className="nex-pub-footer__helpline">
            <span className="nex-pub-footer__helpline-label">24x7 Customer Care (Demo):</span>
            <span className="nex-pub-footer__helpline-val">1800-NEX-BANK (1800-639-2265)</span>
            <span className="nex-pub-footer__sep">•</span>
            <span>support@nexbank.com</span>
          </div>
          <p className="nex-pub-footer__disclaimer">
            <strong>Educational &amp; Simulation Notice:</strong> NexBank is an enterprise digital banking web application engineered for full-stack architecture demonstration. All interest rates, terms, loan calculations, and transactions operate in an academic sandbox environment. NexBank does not claim real-world banking license or external banking network connectivity.
          </p>
        </div>

        {/* Copyright & Sub-links */}
        <div className="nex-pub-footer__bottom">
          <p className="nex-pub-footer__copy">
            &copy; {new Date().getFullYear()} NexBank Digital Banking Ltd. All rights reserved.
          </p>
          <div className="nex-pub-footer__legal-links">
            <Link to="/security" onClick={scrollToTop}>Privacy Policy</Link>
            <Link to="/security" onClick={scrollToTop}>Terms of Service</Link>
            <Link to="/security" onClick={scrollToTop}>Security Architecture</Link>
            <Link to="/help" onClick={scrollToTop}>Sitemap</Link>
          </div>
        </div>

      </div>
    </footer>
  );
}

export default PublicFooter;
