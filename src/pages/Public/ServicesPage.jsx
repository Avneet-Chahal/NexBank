import React, { useState } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import ServiceCard from "../../components/public/ServiceCard";
import "./Services.css";

/**
 * NexBank Services Page
 * 
 * Provides:
 * - Internet Banking (NetBanking)
 * - Mobile Banking
 * - Fund Transfers (IMPS / NEFT / RTGS)
 * - Beneficiary Management & Cooling Periods
 * - Utility Bill Payments
 * - Scheduled Payments & Standing Instructions
 * - Streamed Account Statements
 * - Forex & International Remittances
 * - Interactive Simulated Forex Rates Table
 */
export function ServicesPage() {
  const [forexAmount, setForexAmount] = useState(1000);
  const [selectedCurrency, setSelectedCurrency] = useState("USD");

  // Illustrative Forex Exchange Rates
  const FOREX_RATES = {
    USD: { rate: 83.45, name: "US Dollar", flag: "🇺🇸" },
    EUR: { rate: 90.15, name: "Euro", flag: "🇪🇺" },
    GBP: { rate: 105.8, name: "British Pound", flag: "🇬🇧" },
    AED: { rate: 22.72, name: "UAE Dirham", flag: "🇦🇪" },
    SGD: { rate: 61.85, name: "Singapore Dollar", flag: "🇸🇬" },
    CAD: { rate: 61.25, name: "Canadian Dollar", flag: "🇨🇦" }
  };

  const selectedRate = FOREX_RATES[selectedCurrency]?.rate || 83.45;
  const inrEquivalent = Math.round(forexAmount * selectedRate);

  return (
    <div className="nex-services-page">
      <PublicNavbar activePage="services" />

      {/* Page Hero */}
      <PageHero
        badge="Digital Financial Rails"
        title="Next-Generation Banking Services"
        subtitle="Experience frictionless digital banking with instant 24x7 fund transfers, automated bill clearance, virtual card controls, and real-time ledger intelligence."
        breadcrumbs={[{ label: "Services" }]}
        actions={
          <>
            <Link to="/signin" className="nex-btn nex-btn--primary">
              Access Internet Banking
            </Link>
            <a href="#services-grid" className="nex-btn nex-btn--outline" style={{ borderColor: "rgba(255,255,255,0.3)", color: "white" }}>
              Explore All Services
            </a>
          </>
        }
      />

      <main className="nex-services-content" id="services-grid">
        <div className="nex-services-container">

          {/* Section 1: Core Digital Channels */}
          <div className="nex-section-header">
            <span className="nex-section-badge">Everyday Channels</span>
            <h2 className="nex-section-title">Seamless Digital Channels</h2>
            <p className="nex-section-desc">
              Bank anytime, anywhere with institutional security and zero friction across desktop and mobile devices.
            </p>
          </div>

          <div className="nex-services-grid">
            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <rect x="2" y="3" width="20" height="14" rx="2" />
                  <line x1="8" y1="21" x2="16" y2="21" />
                  <line x1="12" y1="17" x2="12" y2="21" />
                </svg>
              }
              title="Internet Banking (NetBanking)"
              description="Full-featured web portal with live balance metrics, interactive spending trends, and 1-click transaction vouchers."
              capabilities={[
                "Comprehensive account dashboard with balance sync",
                "Transaction history explorer with multi-parameter filter",
                "Self-service virtual debit card controls and PIN setup",
                "Automated monthly budget and savings goal trackers"
              ]}
              speed="24x7 Available"
              portalLink="/dashboard"
              portalText="Open NetBanking"
            />

            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <rect x="5" y="2" width="14" height="20" rx="2" />
                  <line x1="12" y1="18" x2="12.01" y2="18" />
                </svg>
              }
              title="Mobile Responsive Portal"
              description="A fluid, progressive web app engineered for smartphone viewports. Instant push notification drawer with real-time alerts."
              capabilities={[
                "Touch-first drawer menus and quick actions",
                "Instant biometric / mobile PIN simulation",
                "Real-time notifications for every credit and debit",
                "Zero installation required — runs on all mobile browsers"
              ]}
              speed="Instant Web PWA"
              portalLink="/dashboard"
              portalText="Try Mobile View"
            />

            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <polyline points="17 1 21 5 17 9" />
                  <path d="M3 11V9a4 4 0 0 1 4-4h14" />
                  <polyline points="7 23 3 19 7 15" />
                  <path d="M21 13v2a4 4 0 0 1-4 4H3" />
                </svg>
              }
              title="Instant Fund Transfers"
              description="Send and receive money within NexBank or across Indian banks via IMPS, NEFT, and RTGS payment rails."
              capabilities={[
                "Intra-Bank: Zero fees & instant balance clearance",
                "IMPS: 24x7 immediate settlement up to ₹5,00,000",
                "NEFT & RTGS: High-value wholesale inter-bank clearing",
                "Unique Transaction Reference (UTR) generated for every transfer"
              ]}
              speed="Immediate Settlement"
              portalLink="/dashboard"
              portalText="Transfer Money"
            />

            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                  <path d="M23 21v-2a4 4 0 0 0-3-3.87" />
                  <path d="M16 3.13a4 4 0 0 1 0 7.75" />
                </svg>
              }
              title="Beneficiary Management"
              description="Add, manage, and verify payees with bank IFSC code validation and automated anti-fraud cooling protection."
              capabilities={[
                "Save intra-bank and other bank beneficiaries",
                "Automated 30-minute security cooling period",
                "Set individual daily transfer limits per payee",
                "Quick 1-click transfer triggers directly from payee card"
              ]}
              speed="30-Min Cooling Guard"
              portalLink="/dashboard"
              portalText="Manage Beneficiaries"
            />

            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <rect x="2" y="4" width="20" height="16" rx="2" />
                  <line x1="6" y1="8" x2="6" y2="8" />
                  <line x1="10" y1="8" x2="18" y2="8" />
                  <line x1="6" y1="12" x2="6" y2="12" />
                  <line x1="10" y1="12" x2="18" y2="12" />
                  <line x1="6" y1="16" x2="6" y2="16" />
                  <line x1="10" y1="16" x2="18" y2="16" />
                </svg>
              }
              title="Utility Bill Payments"
              description="One-stop clearance for electricity, mobile recharge, broadband fiber, piped gas, and water bills."
              capabilities={[
                "Over 200+ simulated municipal and private utility billers",
                "Consumer number validation and instant ledger deduction",
                "Downloadable digital payment vouchers with tax IDs",
                "Automatic bill due date reminder notifications"
              ]}
              speed="Instant Clearance"
              portalLink="/dashboard"
              portalText="Pay Utilities"
            />

            <ServiceCard
              icon={
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="16" y1="13" x2="8" y2="13" />
                  <line x1="16" y1="17" x2="8" y2="17" />
                  <polyline points="10 9 9 9 8 9" />
                </svg>
              }
              title="Streamed Account Statements"
              description="High-throughput Node.js stream pipeline delivering historical bank statements formatted for Excel and accounting software."
              capabilities={[
                "Node.js stream.pipeline architecture prevents memory spikes",
                "Date range presets: Last 30 Days, Current Month, 90 Days",
                "Export complete transaction ledger as clean RFC-compliant CSV",
                "Individual transaction receipt vouchers with QR codes"
              ]}
              speed="Instant Download"
              portalLink="/statements"
              portalText="Download Statements"
            />
          </div>

          {/* Section 2: Interactive Forex Exchange Rates Widget */}
          <div className="nex-forex-section">
            <div className="nex-forex-header">
              <div>
                <span className="nex-section-badge">Global Currency</span>
                <h3 className="nex-forex-title">Forex &amp; Outward Remittance Rates</h3>
                <p className="nex-forex-desc">
                  Live illustrative exchange rates for international remittances, business imports, and overseas education.
                </p>
              </div>

              {/* Currency Converter Calculator */}
              <div className="nex-forex-calc">
                <div className="nex-forex-calc-row">
                  <div className="nex-forex-input-wrap">
                    <label className="nex-forex-lbl">Foreign Currency Amount</label>
                    <input
                      type="number"
                      min="1"
                      value={forexAmount}
                      onChange={(e) => setForexAmount(Math.max(1, Number(e.target.value)))}
                      className="nex-forex-input"
                    />
                  </div>
                  <div className="nex-forex-select-wrap">
                    <label className="nex-forex-lbl">Currency</label>
                    <select
                      value={selectedCurrency}
                      onChange={(e) => setSelectedCurrency(e.target.value)}
                      className="nex-forex-select"
                    >
                      {Object.keys(FOREX_RATES).map((curr) => (
                        <option key={curr} value={curr}>
                          {FOREX_RATES[curr].flag} {curr} — {FOREX_RATES[curr].name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="nex-forex-result-box">
                  <span className="nex-forex-approx">Estimated INR Value:</span>
                  <span className="nex-forex-inr-val">₹{inrEquivalent.toLocaleString("en-IN")}</span>
                  <span className="nex-forex-rate-note">
                    1 {selectedCurrency} = ₹{selectedRate} INR (Illustrative indicative rate)
                  </span>
                </div>
              </div>
            </div>

            {/* Rates Table */}
            <div className="nex-forex-table-wrap">
              <table className="nex-forex-table">
                <thead>
                  <tr>
                    <th>Currency</th>
                    <th>Country / Region</th>
                    <th>Bank Buying Rate</th>
                    <th>Bank Selling Rate</th>
                    <th>Settlement Speed</th>
                  </tr>
                </thead>
                <tbody>
                  {Object.keys(FOREX_RATES).map((code) => {
                    const item = FOREX_RATES[code];
                    const buyRate = (item.rate * 0.995).toFixed(2);
                    const sellRate = (item.rate * 1.005).toFixed(2);
                    return (
                      <tr key={code}>
                        <td>
                          <div className="nex-curr-cell">
                            <span className="nex-curr-flag">{item.flag}</span>
                            <strong>{code}</strong>
                          </div>
                        </td>
                        <td>{item.name}</td>
                        <td>₹{buyRate}</td>
                        <td><strong>₹{sellRate}</strong></td>
                        <td><span className="nex-badge-pill nex-badge-pill--green">T+1 Business Day</span></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <p className="nex-forex-disclaimer">
              *Disclaimer: Foreign exchange rates shown are indicative benchmark rates for educational simulation within the NexBank test environment. External remittance clearing requires live SWIFT/RBI regulatory connectivity.
            </p>
          </div>

        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default ServicesPage;
