import React, { useState, useMemo } from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import FAQAccordion from "../../components/public/FAQAccordion";
import "./Help.css";

/**
 * NexBank Help Centre & Searchable FAQs Portal
 * 
 * Provides:
 * - Real-time instant FAQ search
 * - Category-based filtering (Accounts, Transfers, Cards, Budgets, Security, etc.)
 * - Expandable accordion questions & answers
 * - Empty state with query reset
 * - Support desk CTA
 */
export function HelpPage() {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState("all");

  const FAQ_DATA = [
    // 1. Accounts
    {
      id: "faq-acc-1",
      category: "Accounts",
      question: "How do I open a new Digital Savings Account with NexBank?",
      answer: "You can open an account in under 3 minutes by clicking 'Open Account' in the top navigation. Provide your full name, email, mobile number, and create a secure password. Your account number and virtual debit card are provisioned immediately upon registration."
    },
    {
      id: "faq-acc-2",
      category: "Accounts",
      question: "Is there a Minimum Average Balance (MAB) required for Digital Accounts?",
      answer: "No. The NexBank Digital Savings Account has zero minimum balance requirements (Zero MAB). You can maintain any balance without incurring maintenance penalties."
    },
    {
      id: "faq-acc-3",
      category: "Accounts",
      question: "Where can I find my NexBank Account Number and IFSC Code?",
      answer: "Once signed in, your Account Number is displayed on your Dashboard balance card and Profile page. The default branch IFSC code for our digital clearing hub is NXBK0001001."
    },
    {
      id: "faq-acc-4",
      category: "Accounts",
      question: "How do I update my registered mobile number or email address?",
      answer: "Navigate to your Profile & Settings tab from the top navigation. Under 'Personal Information', click 'Edit Profile' to update your mobile number. Email updates require security verification with our support desk."
    },

    // 2. Transactions
    {
      id: "faq-tx-1",
      category: "Transactions",
      question: "How quickly are transaction records reflected on my dashboard?",
      answer: "All transactions are synchronized in real-time with the core banking ledger. As soon as an income or expense transaction is recorded, your authoritative balance updates immediately."
    },
    {
      id: "faq-tx-2",
      category: "Transactions",
      question: "How can I filter and download my historical transaction records?",
      answer: "Use the Transaction Explorer on the Dashboard to filter by transaction type (Income/Expense), category, or custom date ranges. You can also visit the Statements tab to stream an RFC-compliant CSV statement export directly to your computer."
    },
    {
      id: "faq-tx-3",
      category: "Transactions",
      question: "What should I do if a transaction is recorded with incorrect details?",
      answer: "You can click the 'Edit' action on any transaction row in your Dashboard to adjust its title, category, or payment method. You can also delete erroneous records with full ledger reconciliation."
    },

    // 3. Fund Transfers
    {
      id: "faq-tr-1",
      category: "Fund Transfers",
      question: "What transfer modes does NexBank support?",
      answer: "NexBank supports Intra-Bank transfers (instant, zero fee between NexBank customers), IMPS (Immediate Payment Service, 24x7 instant settlement), and NEFT/RTGS for scheduled and high-value transfers."
    },
    {
      id: "faq-tr-2",
      category: "Fund Transfers",
      question: "What is a beneficiary cooling period and why is it required?",
      answer: "To prevent unauthorized transfers from newly compromised accounts, newly registered beneficiaries have an automated 30-minute cooling period before maximum transfer limits are unlocked. This adheres to RBI digital banking guidelines."
    },
    {
      id: "faq-tr-3",
      category: "Fund Transfers",
      question: "What is a UTR number?",
      answer: "A Unique Transaction Reference (UTR) is a 16-to-22 character alphanumeric reference code generated for every inter-bank transfer (e.g. UTR-20261101-884219). It serves as legal proof of settlement across banking channels."
    },

    // 4. Cards
    {
      id: "faq-card-1",
      category: "Cards",
      question: "How do I freeze or lock my virtual debit card if misplaced?",
      answer: "Navigate to the 'Cards' page in your NetBanking portal. Toggle the 'Freeze Card' switch. Your card will immediately reject all online and contactless transactions until you choose to unfreeze it."
    },
    {
      id: "faq-card-2",
      category: "Cards",
      question: "Can I adjust daily spending limits on my virtual card?",
      answer: "Yes. In the Cards management console, you can use the interactive Monthly Spending Limit slider to set any custom threshold up to ₹1,00,000. You can also toggle contactless NFC and international permissions individually."
    },
    {
      id: "faq-card-3",
      category: "Cards",
      question: "How do I safely view my Card CVV number?",
      answer: "By default, your virtual card displays masked CVV digits. Click 'View CVV' to reveal the 3-digit security code. For security, never disclose your CVV or PIN to anyone."
    },

    // 5. Savings and Budgets
    {
      id: "faq-sav-1",
      category: "Savings and Budgets",
      question: "How does the 10-day Savings Goal milestone reminder work?",
      answer: "When a goal's target completion date is within 10 days, our automated background scheduler detects the milestone using UTC boundary calculations and posts a persistent in-app notification to keep you on track."
    },
    {
      id: "faq-sav-2",
      category: "Savings and Budgets",
      question: "How are budget spending amounts calculated?",
      answer: "Budgets automatically aggregate actual expenses recorded in that specific category during the selected month. A progress bar visualizes spent percentage with yellow warnings at 80% and red alerts when exceeded."
    },
    {
      id: "faq-sav-3",
      category: "Savings and Budgets",
      question: "Can I make simulated contributions toward my savings goals?",
      answer: "Yes. From the Savings Goals page, click 'Contribute' on any goal card to deposit funds. When the goal reaches 100%, the system triggers a completion badge and celebratory notification."
    },

    // 6. Security
    {
      id: "faq-sec-1",
      category: "Security",
      question: "How are my passwords protected by NexBank?",
      answer: "Passwords are salted and hashed using Bcrypt with 10 random salt rounds before storage. The database never stores plaintext passwords, and password fields are excluded by default from API queries."
    },
    {
      id: "faq-sec-2",
      category: "Security",
      question: "How does JWT authentication keep my session secure?",
      answer: "Upon successful login, a cryptographically signed JSON Web Token (JWT) is issued with a 24-hour expiration. Each request verifies token integrity in Express middleware before granting access."
    },
    {
      id: "faq-sec-3",
      category: "Security",
      question: "What should I do if I suspect an unauthorized login?",
      answer: "Immediately check your notification drawer for recent login events. Go to Profile & Settings, change your password, and contact our 24x7 Security Grievance desk."
    },

    // 7. Login and Registration
    {
      id: "faq-log-1",
      category: "Login and Registration",
      question: "I forgot my NetBanking password. How can I reset it?",
      answer: "On the Sign In page, click 'Forgot Password?'. Enter your registered email address to verify your account identity and follow the reset instructions."
    },
    {
      id: "faq-log-2",
      category: "Login and Registration",
      question: "What is the Demo Login credential for reviewing the platform?",
      answer: "You can sign in using our default verified demo customer: Email: demo@nexbank.com | Password: Demo@123. This account includes populated historical ledgers, budgets, and virtual cards."
    },

    // 8. Support
    {
      id: "faq-sup-1",
      category: "Support",
      question: "How do I raise a formal customer support ticket?",
      answer: "Navigate to the 'Support' tab in your banking portal. Click 'Submit Ticket', select your issue category (e.g. Card Dispute, Technical Bug), enter the details and optional transaction reference. You will receive real-time updates as agents review your ticket."
    },
    {
      id: "faq-sup-2",
      category: "Support",
      question: "How long does it take for a support ticket to be resolved?",
      answer: "High-priority card and transaction queries are evaluated within 2 to 4 hours. General inquiries and verification requests are processed within 24 business hours."
    }
  ];

  // Search and Category Filtering logic
  const filteredFaqs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return FAQ_DATA.filter((item) => {
      const matchesCategory =
        selectedCategory === "all" ||
        item.category.toLowerCase() === selectedCategory.toLowerCase();

      const matchesSearch =
        q === "" ||
        item.question.toLowerCase().includes(q) ||
        item.answer.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q);

      return matchesCategory && matchesSearch;
    });
  }, [searchQuery, selectedCategory]);

  const categories = [
    { key: "all", label: "All Topics" },
    { key: "Accounts", label: "Accounts" },
    { key: "Transactions", label: "Transactions" },
    { key: "Fund Transfers", label: "Fund Transfers" },
    { key: "Cards", label: "Debit Cards" },
    { key: "Savings and Budgets", label: "Savings & Budgets" },
    { key: "Security", label: "Security & Safety" },
    { key: "Login and Registration", label: "Login & Access" },
    { key: "Support", label: "Support Tickets" }
  ];

  return (
    <div className="nex-help-page">
      <PublicNavbar activePage="help" />

      {/* Page Hero */}
      <PageHero
        badge="Self-Service Knowledge Desk"
        title="Frequently Asked Questions"
        subtitle="Find instant answers to common questions about your accounts, virtual cards, fund transfers, security architecture, and digital banking services."
        breadcrumbs={[{ label: "Help & FAQs" }]}
      />

      <main className="nex-help-content">
        <div className="nex-help-container">

          {/* Search Bar */}
          <div className="nex-help-search-card">
            <div className="nex-help-search-box">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="20" height="20" className="nex-search-icon">
                <circle cx="11" cy="11" r="8" />
                <line x1="21" y1="21" x2="16.65" y2="16.65" />
              </svg>
              <input
                type="text"
                className="nex-help-search-input"
                placeholder="Search by keyword (e.g. 'cooling period', 'IFSC', 'freeze card', 'Bcrypt')..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                aria-label="Search FAQs"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="nex-search-clear-btn"
                  onClick={() => setSearchQuery("")}
                  title="Clear search query"
                >
                  ✕
                </button>
              )}
            </div>

            {/* Category Filter Pills */}
            <div className="nex-faq-category-pills">
              {categories.map((cat) => (
                <button
                  key={cat.key}
                  type="button"
                  className={`nex-cat-pill ${selectedCategory === cat.key ? "nex-cat-pill--active" : ""}`}
                  onClick={() => setSelectedCategory(cat.key)}
                >
                  {cat.label}
                </button>
              ))}
            </div>
          </div>

          {/* Search Counter */}
          <div className="nex-help-status-row">
            <span className="nex-help-count">
              Showing <strong>{filteredFaqs.length}</strong> {filteredFaqs.length === 1 ? "result" : "results"}
              {searchQuery ? ` matching "${searchQuery}"` : ""}
            </span>
            {(searchQuery || selectedCategory !== "all") && (
              <button
                type="button"
                className="nex-reset-filters-btn"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedCategory("all");
                }}
              >
                Reset All Filters
              </button>
            )}
          </div>

          {/* FAQs Accordion */}
          <div className="nex-help-accordion-wrap">
            <FAQAccordion items={filteredFaqs} />
          </div>

          {/* Contact Support CTA Card */}
          <div className="nex-help-contact-cta">
            <div className="nex-cta-icon">💬</div>
            <div className="nex-cta-content">
              <h3 className="nex-cta-title">Couldn&apos;t find what you were looking for?</h3>
              <p className="nex-cta-desc">
                Our customer assistance team is available 24/7. Submit a ticket or send an inquiry to get dedicated help.
              </p>
            </div>
            <div className="nex-cta-actions">
              <Link to="/contact" className="nex-btn nex-btn--primary">
                Contact Customer Care
              </Link>
              <Link to="/signin" className="nex-btn nex-btn--outline" style={{ background: "white" }}>
                Sign In to File Ticket
              </Link>
            </div>
          </div>

        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default HelpPage;
