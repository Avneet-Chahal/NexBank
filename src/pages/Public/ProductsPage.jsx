import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import ProductCard from "../../components/public/ProductCard";
import { formatCurrency } from "../../services/dashboardService";
import "./Products.css";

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

      {/* Page Hero */}
      <PageHero
        badge="Retail &amp; Business Banking"
        title="Comprehensive Banking Products"
        subtitle="Designed for every stage of your financial life. From zero-balance digital savings accounts to high-yield fixed deposits and flexible loans."
        breadcrumbs={[{ label: "Products" }]}
        actions={
          <>
            <Link to="/register" className="nex-btn nex-btn--primary">
              Open an Account in 3 Mins
            </Link>
            <a href="#calculators" className="nex-btn nex-btn--outline" style={{ borderColor: "rgba(255,255,255,0.3)", color: "white" }}>
              Explore Calculators
            </a>
          </>
        }
      />

      {/* Product Navigation Tabs */}
      <section className="nex-prod-nav-bar">
        <div className="nex-prod-nav-bar__container">
          <button
            type="button"
            className={`nex-prod-tab ${activeTab === "savings" ? "nex-prod-tab--active" : ""}`}
            onClick={() => setActiveTab("savings")}
          >
            Savings Accounts
          </button>
          <button
            type="button"
            className={`nex-prod-tab ${activeTab === "current" ? "nex-prod-tab--active" : ""}`}
            onClick={() => setActiveTab("current")}
          >
            Current Accounts
          </button>
          <button
            type="button"
            className={`nex-prod-tab ${activeTab === "fd" ? "nex-prod-tab--active" : ""}`}
            onClick={() => setActiveTab("fd")}
          >
            Fixed Deposits (FD)
          </button>
          <button
            type="button"
            className={`nex-prod-tab ${activeTab === "rd" ? "nex-prod-tab--active" : ""}`}
            onClick={() => setActiveTab("rd")}
          >
            Recurring Deposits (RD)
          </button>
          <button
            type="button"
            className={`nex-prod-tab ${activeTab === "loans" ? "nex-prod-tab--active" : ""}`}
            onClick={() => setActiveTab("loans")}
          >
            Loans &amp; EMI
          </button>
        </div>
      </section>

      {/* Main Content Area */}
      <main className="nex-products-content">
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
                  Grow your wealth with competitive interest rates, complimentary virtual debit cards, and 24x7 instant fund transfers through IMPS and NEFT.
                </p>
              </div>

              <div className="nex-cards-grid">
                <ProductCard
                  title="Digital Savings Account"
                  tag="Paperless 3-Min Setup"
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
                  ctaText="Open Digital Account"
                  ctaLink="/register"
                  featured
                />

                <ProductCard
                  title="Regular Savings Account"
                  tag="Everyday Banking"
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
                  ctaText="Apply Now"
                  ctaLink="/register"
                />

                <ProductCard
                  title="Premier Privilege Savings"
                  tag="Wealth Tier"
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
                  ctaText="Explore Premier Tier"
                  ctaLink="/register"
                />
              </div>

              {/* Comparison Matrix */}
              <div className="nex-comparison-table-wrap">
                <h3 className="nex-table-heading">Savings Account Feature Comparison</h3>
                <div className="nex-table-scroll">
                  <table className="nex-comparison-table">
                    <thead>
                      <tr>
                        <th>Features &amp; Benefits</th>
                        <th>Digital Savings</th>
                        <th>Regular Savings</th>
                        <th>Premier Privilege</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td>Illustrative Interest Rate</td>
                        <td><strong>4.00% p.a.</strong></td>
                        <td>3.50% - 4.00% p.a.</td>
                        <td><strong>4.75% p.a.</strong></td>
                      </tr>
                      <tr>
                        <td>Minimum Balance Requirement</td>
                        <td><span className="nex-badge-pill nex-badge-pill--green">Zero Balance</span></td>
                        <td>₹2,500 (Metro)</td>
                        <td>₹1,00,000 MRV</td>
                      </tr>
                      <tr>
                        <td>Virtual Debit Card</td>
                        <td>Free Instant Visa</td>
                        <td>Included</td>
                        <td>Visa Infinite Metal Edition</td>
                      </tr>
                      <tr>
                        <td>Daily ATM Withdrawal Limit</td>
                        <td>₹25,000</td>
                        <td>₹50,000</td>
                        <td>₹1,00,000</td>
                      </tr>
                      <tr>
                        <td>IMPS / NEFT / RTGS Online Charges</td>
                        <td>Free 24x7</td>
                        <td>Free 24x7</td>
                        <td>Free 24x7</td>
                      </tr>
                      <tr>
                        <td>Automated Goal Milestones</td>
                        <td>Included</td>
                        <td>Included</td>
                        <td>Priority Alerts</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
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
                <h2 className="nex-section-title">Built for Growing Businesses &amp; Enterprises</h2>
                <p className="nex-section-desc">
                  Seamless cash flow management, multi-user authorizations, instant bulk supplier payouts, and dedicated corporate support.
                </p>
              </div>

              <div className="nex-cards-grid">
                <ProductCard
                  title="NexBusiness Current Account"
                  tag="SMEs &amp; Startups"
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
                  ctaText="Open Business Account"
                  ctaLink="/register"
                  featured
                />

                <ProductCard
                  title="Corporate Advantage Current"
                  tag="Mid &amp; Large Corporates"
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
                  ctaText="Contact Corporate Team"
                  ctaLink="/contact"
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
                <span className="nex-section-badge">Term Deposits</span>
                <h2 className="nex-section-title">Fixed Deposits with Guaranteed Compounding</h2>
                <p className="nex-section-desc">
                  Lock in high returns with safety and quarterly compounding. Choose flexible tenures ranging from 7 days to 10 years.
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
                      <span>Applied Rate: </span>
                      <strong>{fdCalculation.rate.toFixed(2)}% p.a.</strong>
                      <span className="nex-rate-comp"> (Quarterly Compounded)</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Invested Amount</span>
                      <span className="nex-result-num">{formatCurrency(fdCalculation.principal)}</span>
                    </div>

                    <div className="nex-result-row">
                      <span className="nex-result-lbl">Estimated Interest Earned</span>
                      <span className="nex-result-num nex-result-num--green">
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
                        Sign In to Book FD Online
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
                <span className="nex-section-badge">Systematic Savings</span>
                <h2 className="nex-section-title">Recurring Deposits (RD)</h2>
                <p className="nex-section-desc">
                  Build a disciplined savings habit by depositing a fixed amount each month. Enjoy guaranteed returns compounded quarterly.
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
                      <span className="nex-result-num nex-result-num--green">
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
                        Start RD in NetBanking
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
                <span className="nex-section-badge">Credit Solutions</span>
                <h2 className="nex-section-title">Loans &amp; Interactive EMI Calculator</h2>
                <p className="nex-section-desc">
                  Whether buying your dream home, financing higher education, or funding personal milestones, calculate your exact monthly EMI instantly.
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
                        Sign In to Apply for Loan
                      </Link>
                    </div>

                    <p className="nex-calc-disclaimer">
                      *Standard monthly reducing balance calculation formula. Illustrative simulation only.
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
