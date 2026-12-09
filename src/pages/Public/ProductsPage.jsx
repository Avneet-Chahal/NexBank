import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import Breadcrumbs from "../../components/public/Breadcrumbs";
import ProductCard from "../../components/public/ProductCard";
import { formatCurrency } from "../../services/dashboardService";
import "./Products.css";

const productCategories = [
  {
    id: "savings",
    number: "01",
    title: "Savings Accounts",
    description: "Explore simulated account tiers and everyday banking features.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M3 10h18M5 10v9m4-9v9m6-9v9m4-9v9M3 21h18M12 3l9 5H3l9-5Z" />
      </svg>
    )
  },
  {
    id: "current",
    number: "02",
    title: "Current Accounts",
    description: "See example business-account tiers and features.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <rect x="3" y="5" width="18" height="14" rx="2" />
        <path d="M3 10h18M7 15h4" />
      </svg>
    )
  },
  {
    id: "fd",
    number: "03",
    title: "Fixed Deposits",
    description: "Adjust a sample amount and tenure to estimate maturity.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <path d="M12 6v12m3-9.5c0-1.1-1.3-2-3-2s-3 .9-3 2 1.3 2 3 2 3 .9 3 2-1.3 2-3 2-3-.9-3-2" />
      </svg>
    )
  },
  {
    id: "rd",
    number: "04",
    title: "Recurring Deposits",
    description: "Explore example monthly contributions and maturity estimates.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M20 7v5h-5M4 17v-5h5" />
        <path d="M5.5 9A7 7 0 0 1 17 6l3 2M4 16l3 2a7 7 0 0 0 11.5-3" />
      </svg>
    )
  },
  {
    id: "loans",
    number: "05",
    title: "Loans & EMI",
    description: "Adjust example loan scenarios and view estimated repayments.",
    icon: (
      <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M4 19V5m0 14h16" />
        <path d="m7 15 3-4 3 2 5-7" />
      </svg>
    )
  }
];

/**
 * NexBank Products Page
 * 
 * Provides:
 * - Savings Accounts (Regular, Premium, Digital)
 * - Current Accounts (Business, Premium)
 * - Interactive Fixed Deposit (FD) Maturity Calculator
 * - Interactive Recurring Deposit (RD) Calculator
 * - Interactive Loan EMI Calculator (Home, Personal, Education)
 * - Transparent illustrative interest rate disclaimers
 */
export function ProductsPage() {
  const [activeTab, setActiveTab] = useState("savings"); // "savings" | "current" | "fd" | "rd" | "loans"

  // =========================================================================
  // Fixed Deposit (FD) Interactive Calculator State
  // =========================================================================
  const [fdPrincipal, setFdPrincipal] = useState(100000);
  const [fdTenureMonths, setFdTenureMonths] = useState(12);
  const [isSeniorCitizen, setIsSeniorCitizen] = useState(false);

  // Illustrative FD rate ladder
  const fdBaseRate = useMemo(() => {
    let rate = 6.5;
    if (fdTenureMonths >= 36) rate = 7.25;
    else if (fdTenureMonths >= 24) rate = 7.1;
    else if (fdTenureMonths >= 12) rate = 6.85;
    else if (fdTenureMonths >= 6) rate = 6.0;

    return isSeniorCitizen ? rate + 0.5 : rate;
  }, [fdTenureMonths, isSeniorCitizen]);

  // Quarterly Compounding: A = P * (1 + r/4)^(4*t)
  const fdCalculation = useMemo(() => {
    const P = Number(fdPrincipal) || 0;
    const t = fdTenureMonths / 12;
    const r = fdBaseRate / 100;
    const maturity = P * Math.pow(1 + r / 4, 4 * t);
    const interest = Math.max(0, maturity - P);

    return {
      principal: P,
      rate: fdBaseRate,
      interestEarned: Math.round(interest),
      maturityAmount: Math.round(maturity)
    };
  }, [fdPrincipal, fdTenureMonths, fdBaseRate]);

  // =========================================================================
  // Recurring Deposit (RD) Interactive Calculator State
  // =========================================================================
  const [rdMonthlyDeposit, setRdMonthlyDeposit] = useState(5000);
  const [rdTenureMonths, setRdTenureMonths] = useState(24);

  const rdRate = useMemo(() => {
    if (rdTenureMonths >= 36) return 7.0;
    if (rdTenureMonths >= 24) return 6.85;
    return 6.5;
  }, [rdTenureMonths]);

  // RD Maturity Calculation with quarterly compounding
  const rdCalculation = useMemo(() => {
    const P = Number(rdMonthlyDeposit) || 0;
    const n = Number(rdTenureMonths) || 12;
    const r = rdRate / 100;

    let totalMaturity = 0;
    for (let i = 1; i <= n; i++) {
      // Each installment compounds for (n - i + 1) months
      const monthsCompounded = n - i + 1;
      const t = monthsCompounded / 12;
      totalMaturity += P * Math.pow(1 + r / 4, 4 * t);
    }

    const totalInvested = P * n;
    const interestEarned = Math.max(0, totalMaturity - totalInvested);

    return {
      totalInvested,
      interestEarned: Math.round(interestEarned),
      maturityAmount: Math.round(totalMaturity)
    };
  }, [rdMonthlyDeposit, rdTenureMonths, rdRate]);

  // =========================================================================
  // Loan EMI Interactive Calculator State
  // =========================================================================
  const [loanType, setLoanType] = useState("home"); // "home" | "personal" | "education"
  const [loanAmount, setLoanAmount] = useState(2500000);
  const [loanInterestRate, setLoanInterestRate] = useState(8.65);
  const [loanTenureYears, setLoanTenureYears] = useState(20);

  const handleLoanTypeChange = (type) => {
    setLoanType(type);
    if (type === "home") {
      setLoanAmount(3500000);
      setLoanInterestRate(8.5);
      setLoanTenureYears(20);
    } else if (type === "personal") {
      setLoanAmount(500000);
      setLoanInterestRate(11.25);
      setLoanTenureYears(5);
    } else if (type === "education") {
      setLoanAmount(1200000);
      setLoanInterestRate(9.15);
      setLoanTenureYears(8);
    }
  };

  // EMI Formula: E = P * r * (1+r)^n / ((1+r)^n - 1)
  const emiCalculation = useMemo(() => {
    const P = Number(loanAmount) || 0;
    const annualRate = Number(loanInterestRate) || 0;
    const n = (Number(loanTenureYears) || 1) * 12;
    const r = annualRate / (12 * 100);

    if (P <= 0 || r <= 0 || n <= 0) {
      return { monthlyEmi: 0, totalInterest: 0, totalPayment: 0, principalPercent: 100, interestPercent: 0 };
    }

    const factor = Math.pow(1 + r, n);
    const emi = (P * r * factor) / (factor - 1);
    const totalPayment = emi * n;
    const totalInterest = totalPayment - P;

    const principalPercent = Math.round((P / totalPayment) * 100);
    const interestPercent = 100 - principalPercent;

    return {
      monthlyEmi: Math.round(emi),
      totalInterest: Math.round(totalInterest),
      totalPayment: Math.round(totalPayment),
      principalPercent,
      interestPercent
    };
  }, [loanAmount, loanInterestRate, loanTenureYears]);

  return (
    <div className="nex-products-page">
      <PublicNavbar activePage="products" />

      <section className="nex-products-hero">
        <div className="nex-products-hero__container">
          <div className="nex-products-hero__copy">
            <Breadcrumbs items={[{ label: "Products" }]} />
            <span className="nex-products-hero__eyebrow">
              <span aria-hidden="true" />
              Product explorer
            </span>
            <h1 className="nex-products-hero__title">
              Explore banking products, <span>built for learning.</span>
            </h1>
            <p className="nex-products-hero__subtitle">
              Browse account examples and interactive deposit and EMI calculators. Every product detail and rate is illustrative.
            </p>
            <div className="nex-products-hero__actions">
              <a href="#product-categories" className="nex-btn nex-btn--primary nex-btn--lg">
                Explore categories <span aria-hidden="true">↓</span>
              </a>
              <a href="#product-details" className="nex-products-hero__text-link">
                View examples &amp; calculators
              </a>
            </div>
          </div>

          <div className="nex-products-hero__visual" aria-label="Illustration of the product explorer">
            <div className="nex-products-preview">
              <div className="nex-products-preview__header">
                <span className="nex-products-preview__mark" aria-hidden="true">N</span>
                <span className="nex-products-preview__brand">NexBank <small>PRODUCT EXPLORER</small></span>
              </div>
              <div className="nex-products-preview__intro">
                <span>Explore at your pace</span>
                <strong>Five product categories</strong>
                <small>Examples, comparisons, and calculators</small>
              </div>
              <div className="nex-products-preview__rows">
                <div><span>01</span><strong>Accounts</strong><small>Savings &amp; current</small></div>
                <div><span>02</span><strong>Deposits</strong><small>FD &amp; RD estimates</small></div>
                <div><span>03</span><strong>Loans</strong><small>Illustrative EMI</small></div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="nex-product-categories" id="product-categories" aria-labelledby="nex-product-categories-title">
        <div className="nex-products-container">
          <div className="nex-products-section-heading">
            <span className="nex-products-section-heading__eyebrow">Product categories</span>
            <h2 id="nex-product-categories-title">Choose a product category</h2>
            <p>Select a category to view its examples, comparisons, or interactive calculator.</p>
          </div>
          <div className="nex-product-categories__grid">
            {productCategories.map((category) => (
              <button
                type="button"
                key={category.id}
                className={`nex-product-category ${activeTab === category.id ? "nex-product-category--active" : ""}`}
                aria-pressed={activeTab === category.id}
                aria-controls="product-details"
                onClick={() => setActiveTab(category.id)}
              >
                <span className="nex-product-category__top">
                  <span className="nex-product-category__icon">{category.icon}</span>
                  <span className="nex-product-category__number">{category.number}</span>
                </span>
                <span className="nex-product-category__title">{category.title}</span>
                <span className="nex-product-category__description">{category.description}</span>
                <span className="nex-product-category__action">Explore <span aria-hidden="true">↗</span></span>
              </button>
            ))}
          </div>
        </div>
      </section>

      <main className="nex-products-content" id="product-details">
        <div className="nex-products-container">

          {/* =================================================================
              1. SAVINGS ACCOUNTS
             ================================================================= */}
          {activeTab === "savings" && (
            <div className="nex-section-block">
              <div className="nex-section-header">
                <span className="nex-section-badge">Personal Banking</span>
                <h2 className="nex-section-title">Savings Accounts Tailored for You</h2>
                <p className="nex-section-desc">
                  Explore fictional account tiers and the everyday features represented in this banking simulation.
                </p>
              </div>

              <div className="nex-cards-grid">
                <ProductCard
                  title="Digital Savings Account"
                  highlight="Up to 4.00% p.a. • Zero MAB"
                  description="Instant digital onboarding for tech-savvy individuals. Generates virtual debit card immediately upon verification."
                  features={[
                    "Zero Minimum Average Balance (MAB) requirement",
                    "Complimentary Virtual Visa Infinite Debit Card",
                    "Unlimited free IMPS, NEFT & RTGS transfers",
                    "Integrated Budgets and 10-day milestone goal tracker",
                    "Download monthly statements in CSV and PDF"
                  ]}
                  eligibility="Indian Resident, Age 18+ with PAN and Aadhaar"
                  ctaText="Explore account"
                  ctaLink="/register"
                  featured
                />

                <ProductCard
                  title="Regular Savings Account"
                  highlight="3.50% - 4.00% p.a."
                  description="Our flagship day-to-day savings account with complete checkbook, locker discounts, and full mobile NetBanking suite."
                  features={[
                    "Low quarterly average balance of ₹2,500 (Metro) / ₹1,000 (Semi-Urban)",
                    "Free personalized International Debit Card",
                    "Free SMS and email alerts for every debit and credit",
                    "Dedicated branch assistance nationwide",
                    "Annual interest credited quarterly directly to ledger"
                  ]}
                  eligibility="Indian Resident individual or joint applicants"
                  ctaText="Explore account"
                  ctaLink="/register"
                />

                <ProductCard
                  title="Premier Privilege Savings"
                  highlight="4.75% p.a. • Priority Service"
                  description="Exclusive banking designed for high-net-worth professionals with family banking benefits and lifestyle privileges."
                  features={[
                    "Personal Relationship Manager assigned to your account",
                    "Complimentary domestic & international airport lounge visits",
                    "Zero charges on Demand Drafts and RTGS transfers",
                    "Higher daily ATM cash withdrawal limit of ₹1,00,000",
                    "50% discount on safe deposit locker rentals"
                  ]}
                  eligibility="Minimum Relationship Value (MRV) of ₹1,00,000+"
                  ctaText="Explore account"
                  ctaLink="/register"
                />
              </div>

            </div>
          )}

          {/* =================================================================
              2. CURRENT ACCOUNTS
             ================================================================= */}
          {activeTab === "current" && (
            <div className="nex-section-block">
              <div className="nex-section-header">
                <span className="nex-section-badge">Business Banking</span>
                <h2 className="nex-section-title">Current Account Examples</h2>
                <p className="nex-section-desc">
                  Review sample business-account features for this educational product simulation.
                </p>
              </div>

              <div className="nex-cards-grid">
                <ProductCard
                  title="NexBusiness Current Account"
                  highlight="Monthly Avg Balance ₹10,000"
                  description="Engineered for small enterprises, freelancers, and retail merchants needing smooth digital payment clearing."
                  features={[
                    "150 free transactions per month across all digital rails",
                    "Zero fee on inward IMPS/NEFT collections from buyers",
                    "Free Business Visa Platinum Debit Card with ₹2L daily limit",
                    "Export transaction data formatted for Tally &amp; Excel accounting",
                    "Integrated QR code generation for counter collections"
                  ]}
                  eligibility="Sole Proprietorships, Partnerships, LLPs"
                  ctaText="Explore account"
                  ctaLink="/register"
                  featured
                />

                <ProductCard
                  title="Corporate Advantage Current"
                  highlight="High Volume Liquidity"
                  description="Comprehensive enterprise liquidity solution with multi-tier approval workflows and customized credit arrangements."
                  features={[
                    "Unlimited free digital transactions and chequebook issuance",
                    "Direct API integration for automatic vendor reconciliation",
                    "Dedicated Corporate Relationship Executive",
                    "Competitive Forex conversion margins for import/export",
                    "Overdraft (OD) facility against verified receivables"
                  ]}
                  eligibility="Private Limited, Public Limited &amp; Trust entities"
                  ctaText="Explore account"
                  ctaLink="/register"
                />
              </div>
            </div>
          )}

          {/* =================================================================
              3. FIXED DEPOSITS (FD) & INTERACTIVE CALCULATOR
             ================================================================= */}
          {activeTab === "fd" && (
            <div className="nex-section-block" id="calculators">
              <div className="nex-section-header">
                <span className="nex-section-badge">Illustrative calculator</span>
                <h2 className="nex-section-title">Fixed Deposit Calculator</h2>
                <p className="nex-section-desc">
                  Adjust a sample deposit amount and tenure to explore an estimated maturity value using illustrative rates.
                </p>
              </div>

              {/* Interactive FD Calculator */}
              <div className="nex-calc-container">
                <div className="nex-calc-inputs">
                  <h3 className="nex-calc-title">Fixed Deposit Maturity Calculator</h3>
                  <p className="nex-calc-desc">
                    Adjust the deposit amount, tenure, and customer category to see your maturity value.
                  </p>

                  {/* Principal Slider & Input */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="fd-amount" className="nex-calc-label">Total Principal Deposit</label>
                      <span className="nex-calc-val">{formatCurrency(fdPrincipal)}</span>
                    </div>
                    <input
                      id="fd-amount"
                      type="range"
                      min="10000"
                      max="2000000"
                      step="5000"
                      value={fdPrincipal}
                      onChange={(e) => setFdPrincipal(Number(e.target.value))}
                      className="nex-calc-slider"
                    />
                    <div className="nex-calc-chips">
                      {[25000, 50000, 100000, 500000, 1000000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          className={`nex-calc-chip ${fdPrincipal === amt ? "nex-calc-chip--active" : ""}`}
                          onClick={() => setFdPrincipal(amt)}
                        >
                          {formatCurrency(amt)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Tenure Selection */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="fd-tenure" className="nex-calc-label">Tenure Duration</label>
                      <span className="nex-calc-val">
                        {fdTenureMonths >= 12
                          ? `${fdTenureMonths / 12} Year${fdTenureMonths > 12 ? "s" : ""}`
                          : `${fdTenureMonths} Months`}
                      </span>
                    </div>
                    <div className="nex-tenure-grid">
                      {[
                        { label: "6 Months", months: 6 },
                        { label: "1 Year", months: 12 },
                        { label: "2 Years", months: 24 },
                        { label: "3 Years", months: 36 },
                        { label: "5 Years", months: 60 }
                      ].map((t) => (
                        <button
                          key={t.months}
                          type="button"
                          className={`nex-tenure-btn ${fdTenureMonths === t.months ? "nex-tenure-btn--active" : ""}`}
                          onClick={() => setFdTenureMonths(t.months)}
                        >
                          {t.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Senior Citizen Checkbox */}
                  <div className="nex-calc-checkbox-field">
                    <label className="nex-checkbox-label">
                      <input
                        type="checkbox"
                        checked={isSeniorCitizen}
                        onChange={(e) => setIsSeniorCitizen(e.target.checked)}
                      />
                      <span>Senior Citizen Category (+0.50% extra interest rate)</span>
                    </label>
                  </div>
                </div>

                {/* Calculation Output Card */}
                <div className="nex-calc-results">
                  <div className="nex-result-card">
                    <div className="nex-result-rate-badge">
                      <span>Illustrative Rate: </span>
                      <strong>{fdCalculation.rate.toFixed(2)}% p.a.</strong>
                      <span className="nex-rate-comp"> (Quarterly Compounded)</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Invested Amount</span>
                      <span className="nex-result-num">{formatCurrency(fdCalculation.principal)}</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Estimated Interest Earned</span>
                      <span className="nex-result-num nex-result-num--primary">
                        +{formatCurrency(fdCalculation.interestEarned)}
                      </span>
                    </div>

                    <div className="nex-result-divider" />

                    <div className="nex-result-row nex-result-row--total">
                      <div>
                        <span className="nex-total-lbl">Total Maturity Amount</span>
                        <span className="nex-total-sub">At end of {fdTenureMonths} months</span>
                      </div>
                      <span className="nex-total-val">{formatCurrency(fdCalculation.maturityAmount)}</span>
                    </div>

                    <div className="nex-result-actions">
                      <Link to="/signin" className="nex-btn nex-btn--primary nex-btn--full">
                        Sign in to explore
                      </Link>
                    </div>

                    <p className="nex-calc-disclaimer">
                      *Illustrative calculation using quarterly compounding as per Indian banking conventions. Simulated sandbox rates.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              4. RECURRING DEPOSITS (RD) & CALCULATOR
             ================================================================= */}
          {activeTab === "rd" && (
            <div className="nex-section-block">
              <div className="nex-section-header">
                <span className="nex-section-badge">Illustrative calculator</span>
                <h2 className="nex-section-title">Recurring Deposits (RD)</h2>
                <p className="nex-section-desc">
                  Explore sample monthly contributions and estimated maturity values with this educational calculator.
                </p>
              </div>

              <div className="nex-calc-container">
                <div className="nex-calc-inputs">
                  <h3 className="nex-calc-title">Recurring Deposit Calculator</h3>
                  <p className="nex-calc-desc">Calculate total accumulated wealth from your monthly systematic deposits.</p>

                  {/* Monthly Deposit Slider */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="rd-monthly" className="nex-calc-label">Monthly Deposit Amount</label>
                      <span className="nex-calc-val">{formatCurrency(rdMonthlyDeposit)}/mo</span>
                    </div>
                    <input
                      id="rd-monthly"
                      type="range"
                      min="1000"
                      max="100000"
                      step="1000"
                      value={rdMonthlyDeposit}
                      onChange={(e) => setRdMonthlyDeposit(Number(e.target.value))}
                      className="nex-calc-slider"
                    />
                    <div className="nex-calc-chips">
                      {[2000, 5000, 10000, 20000, 50000].map((amt) => (
                        <button
                          key={amt}
                          type="button"
                          className={`nex-calc-chip ${rdMonthlyDeposit === amt ? "nex-calc-chip--active" : ""}`}
                          onClick={() => setRdMonthlyDeposit(amt)}
                        >
                          {formatCurrency(amt)}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* RD Tenure */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label className="nex-calc-label">Investment Period</label>
                      <span className="nex-calc-val">{rdTenureMonths} Months ({rdTenureMonths / 12} Yrs)</span>
                    </div>
                    <div className="nex-tenure-grid">
                      {[12, 24, 36, 48, 60].map((m) => (
                        <button
                          key={m}
                          type="button"
                          className={`nex-tenure-btn ${rdTenureMonths === m ? "nex-tenure-btn--active" : ""}`}
                          onClick={() => setRdTenureMonths(m)}
                        >
                          {m} Mo
                        </button>
                      ))}
                    </div>
                  </div>
                </div>

                {/* RD Results */}
                <div className="nex-calc-results">
                  <div className="nex-result-card">
                    <div className="nex-result-rate-badge">
                      <span>Interest Rate: </span>
                      <strong>{rdRate.toFixed(2)}% p.a.</strong>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Total Amount Deposited</span>
                      <span className="nex-result-num">{formatCurrency(rdCalculation.totalInvested)}</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Total Interest Earned</span>
                      <span className="nex-result-num nex-result-num--primary">
                        +{formatCurrency(rdCalculation.interestEarned)}
                      </span>
                    </div>

                    <div className="nex-result-divider" />

                    <div className="nex-result-row nex-result-row--total">
                      <div>
                        <span className="nex-total-lbl">Expected Maturity Value</span>
                        <span className="nex-total-sub">Total accumulated returns</span>
                      </div>
                      <span className="nex-total-val">{formatCurrency(rdCalculation.maturityAmount)}</span>
                    </div>

                    <div className="nex-result-actions">
                      <Link to="/signin" className="nex-btn nex-btn--primary nex-btn--full">
                        Sign in to explore
                      </Link>
                    </div>

                    <p className="nex-calc-disclaimer">
                      *Quarterly compounding based on RBI circular on Term Deposits. Figures illustrative for academic testing.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* =================================================================
              5. LOANS & INTERACTIVE EMI CALCULATOR
             ================================================================= */}
          {activeTab === "loans" && (
            <div className="nex-section-block">
              <div className="nex-section-header">
                <span className="nex-section-badge">Illustrative calculator</span>
                <h2 className="nex-section-title">Loans &amp; EMI Calculator</h2>
                <p className="nex-section-desc">
                  Adjust sample loan scenarios and view estimated repayments using the illustrative rate shown.
                </p>
              </div>

              {/* Loan Category Selector */}
              <div className="nex-loan-type-pills">
                <button
                  type="button"
                  className={`nex-loan-pill ${loanType === "home" ? "nex-loan-pill--active" : ""}`}
                  onClick={() => handleLoanTypeChange("home")}
                >
                  Home Loan (8.50% p.a.)
                </button>
                <button
                  type="button"
                  className={`nex-loan-pill ${loanType === "personal" ? "nex-loan-pill--active" : ""}`}
                  onClick={() => handleLoanTypeChange("personal")}
                >
                  Personal Loan (11.25% p.a.)
                </button>
                <button
                  type="button"
                  className={`nex-loan-pill ${loanType === "education" ? "nex-loan-pill--active" : ""}`}
                  onClick={() => handleLoanTypeChange("education")}
                >
                  Education Loan (9.15% p.a.)
                </button>
              </div>

              {/* EMI Calculator */}
              <div className="nex-calc-container">
                <div className="nex-calc-inputs">
                  <h3 className="nex-calc-title">Loan EMI Calculator</h3>
                  <p className="nex-calc-desc">Calculate your equated monthly installment, total interest, and amortized repayment.</p>

                  {/* Loan Amount */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="loan-amount" className="nex-calc-label">Loan Amount</label>
                      <span className="nex-calc-val">{formatCurrency(loanAmount)}</span>
                    </div>
                    <input
                      id="loan-amount"
                      type="range"
                      min={loanType === "personal" ? "50000" : "500000"}
                      max={loanType === "personal" ? "2000000" : "15000000"}
                      step={loanType === "personal" ? "25000" : "100000"}
                      value={loanAmount}
                      onChange={(e) => setLoanAmount(Number(e.target.value))}
                      className="nex-calc-slider"
                    />
                  </div>

                  {/* Interest Rate */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="loan-rate" className="nex-calc-label">Interest Rate (% p.a.)</label>
                      <span className="nex-calc-val">{loanInterestRate}%</span>
                    </div>
                    <input
                      id="loan-rate"
                      type="range"
                      min="7.0"
                      max="18.0"
                      step="0.1"
                      value={loanInterestRate}
                      onChange={(e) => setLoanInterestRate(Number(e.target.value))}
                      className="nex-calc-slider"
                    />
                  </div>

                  {/* Tenure in Years */}
                  <div className="nex-calc-field">
                    <div className="nex-calc-label-row">
                      <label htmlFor="loan-tenure" className="nex-calc-label">Loan Tenure</label>
                      <span className="nex-calc-val">{loanTenureYears} Years ({loanTenureYears * 12} Months)</span>
                    </div>
                    <input
                      id="loan-tenure"
                      type="range"
                      min="1"
                      max={loanType === "home" ? "30" : loanType === "personal" ? "7" : "15"}
                      step="1"
                      value={loanTenureYears}
                      onChange={(e) => setLoanTenureYears(Number(e.target.value))}
                      className="nex-calc-slider"
                    />
                  </div>
                </div>

                {/* EMI Results */}
                <div className="nex-calc-results">
                  <div className="nex-result-card">
                    <div className="nex-result-rate-badge">
                      <span>Monthly Installment: </span>
                      <strong>{formatCurrency(emiCalculation.monthlyEmi)}/mo</strong>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Principal Loan Amount</span>
                      <span className="nex-result-num">{formatCurrency(loanAmount)}</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Total Interest Payable</span>
                      <span className="nex-result-num nex-result-num--primary">
                        {formatCurrency(emiCalculation.totalInterest)}
                      </span>
                    </div>

                    {/* Progress Bar of Principal vs Interest */}
                    <div className="nex-emi-breakdown-bar">
                      <div
                        className="nex-emi-bar--principal"
                        style={{ width: `${emiCalculation.principalPercent}%` }}
                        title={`Principal: ${emiCalculation.principalPercent}%`}
                      />
                      <div
                        className="nex-emi-bar--interest"
                        style={{ width: `${emiCalculation.interestPercent}%` }}
                        title={`Interest: ${emiCalculation.interestPercent}%`}
                      />
                    </div>
                    <div className="nex-emi-bar-labels">
                      <span>Principal ({emiCalculation.principalPercent}%)</span>
                      <span>Interest ({emiCalculation.interestPercent}%)</span>
                    </div>

                    <div className="nex-result-divider" />

                    <div className="nex-result-row nex-result-row--total">
                      <div>
                        <span className="nex-total-lbl">Total Repayment Amount</span>
                        <span className="nex-total-sub">Principal + Total Interest</span>
                      </div>
                      <span className="nex-total-val">{formatCurrency(emiCalculation.totalPayment)}</span>
                    </div>

                    <div className="nex-result-actions">
                      <Link to="/signin" className="nex-btn nex-btn--primary nex-btn--full">
                        Sign in to explore
                      </Link>
                    </div>

                    <p className="nex-calc-disclaimer">
                      *Estimated using the standard monthly reducing-balance formula.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          )}

        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default ProductsPage;
