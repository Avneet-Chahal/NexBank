import React from "react";
import { Link } from "react-router-dom";
import PublicNavbar from "../../components/common/PublicNavbar";
import PublicFooter from "../../components/common/PublicFooter";
import PageHero from "../../components/public/PageHero";
import "./Security.css";

/**
 * NexBank Security Centre Page
 * 
 * Provides:
 * - Technical explanation of NexBank authentication & encryption architecture
 * - Bcrypt hashing & JWT verification transparency
 * - Phishing & fraud prevention advisories
 * - 6 Golden rules of safe online digital banking
 * - Report suspicious activity CTA with emergency hotline details
 */
export function SecurityPage() {
  const securityPillars = [
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
          <rect x="3" y="11" width="18" height="11" rx="2" ry="2" />
          <path d="M7 11V7a5 5 0 0 1 10 0v4" />
        </svg>
      ),
      title: "JWT Cryptographic Signatures",
      subtitle: "Stateless Session Security",
      desc: "Every authenticated request carries an encrypted JSON Web Token (JWT) signed with a high-entropy secret. Tokens automatically expire after 24 hours to prevent session hijacking."
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
        </svg>
      ),
      title: "Bcrypt Multi-Round Password Hashing",
      subtitle: "Zero Plaintext Credentials",
      desc: "Customer passwords are encrypted using Bcrypt with 10 random salt rounds before reaching the database. Passwords are never stored or logged in human-readable plaintext."
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
          <path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z" />
          <polyline points="3.27 6.96 12 12.01 20.73 6.96" />
          <line x1="12" y1="22.08" x2="12" y2="12" />
        </svg>
      ),
      title: "Strict User-Scoped Authorization",
      subtitle: "Cross-Tenant Data Isolation",
      desc: "Every database query enforces explicit user ownership verification (`req.user._id`). Customers can only read and mutate their own financial ledgers and tickets."
    },
    {
      icon: (
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="24" height="24">
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="8" x2="12" y2="12" />
          <line x1="12" y1="16" x2="12.01" y2="16" />
        </svg>
      ),
      title: "Binary Magic-Byte Inspection",
      subtitle: "Zero Malicious Executables",
      desc: "Avatar image uploads are verified by inspecting the actual binary file header bytes (JPEG, PNG, WebP) in memory via Multer before persisting to storage."
    }
  ];

  const safetyRules = [
    {
      number: "01",
      title: "Never Share OTPs, Passwords, or PINs",
      desc: "NexBank officials will never call, SMS, or email you requesting your One Time Password (OTP), ATM PIN, or NetBanking password. Treat any such request as fraudulent."
    },
    {
      number: "02",
      title: "Verify the Website URL Before Logging In",
      desc: "Always check the address bar in your browser. Ensure the URL begins with HTTPS and points to the official NexBank domain before entering credentials."
    },
    {
      number: "03",
      title: "Beware of Deceptive Phishing Links",
      desc: "Avoid clicking unexpected SMS or email links promising lottery wins, urgent tax refunds, or immediate KYC expiry threats. Access NexBank directly via your browser bookmarks."
    },
    {
      number: "04",
      title: "Avoid Public Wi-Fi for Financial Transactions",
      desc: "Unsecured public networks (cafes, railway stations, airports) are vulnerable to packet sniffing. Use secure private cellular data or trusted VPNs when banking."
    },
    {
      number: "05",
      title: "Freeze Your Debit Card Instantly",
      desc: "If you notice unfamiliar charges or misplace your card, navigate to the Cards tab in NetBanking and toggle 'Freeze Card' immediately to block unauthorized debits."
    },
    {
      number: "06",
      title: "Monitor Real-Time Transaction Alerts",
      desc: "Ensure your registered mobile number and email are up to date. Review in-app notifications and SMS alerts promptly after every fund transfer."
    }
  ];

  return (
    <div className="nex-security-page">
      <PublicNavbar activePage="security" />

      {/* Page Hero */}
      <PageHero
        badge="NexShield™ Cyber Defense"
        title="Security &amp; Fraud Prevention Centre"
        subtitle="Your trust and financial safety are our highest priorities. Explore the multi-layer security architecture protecting your accounts, and learn how to stay secure online."
        breadcrumbs={[{ label: "Security" }]}
        actions={
          <>
            <a href="#report-fraud" className="nex-btn nex-btn--primary">
              Report Suspicious Activity
            </a>
            <a href="#safety-rules" className="nex-btn nex-btn--outline" style={{ borderColor: "rgba(255,255,255,0.3)", color: "white" }}>
              Safe Banking Rules
            </a>
          </>
        }
      />

      <main className="nex-security-content">
        <div className="nex-security-container">

          {/* Golden Creed Warning Banner */}
          <div className="nex-creed-banner">
            <div className="nex-creed-icon">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" width="28" height="28">
                <path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
            </div>
            <div className="nex-creed-body">
              <h3 className="nex-creed-title">The NexBank Security Advisory</h3>
              <p className="nex-creed-text">
                NexBank representatives will <strong>NEVER</strong> contact you via phone, SMS, WhatsApp, or email asking for your password, transaction PIN, card CVV, or one-time verification code. Do not entertain callers asking you to install remote-desktop applications (AnyDesk, TeamViewer) to update your KYC.
              </p>
            </div>
          </div>

          {/* Section 1: Architecture Pillars */}
          <div className="nex-section-header">
            <span className="nex-section-badge">Defense-in-Depth</span>
            <h2 className="nex-section-title">Our Technical Security Architecture</h2>
            <p className="nex-section-desc">
              How NexBank secures your sessions, protects authentication data, and prevents unauthorized access across every API endpoint.
            </p>
          </div>

          <div className="nex-pillars-grid">
            {securityPillars.map((p, idx) => (
              <div key={idx} className="nex-pillar-card">
                <div className="nex-pillar-icon">{p.icon}</div>
                <span className="nex-pillar-sub">{p.subtitle}</span>
                <h3 className="nex-pillar-title">{p.title}</h3>
                <p className="nex-pillar-desc">{p.desc}</p>
              </div>
            ))}
          </div>

          {/* Section 2: Safe Banking Rules */}
          <div className="nex-rules-section" id="safety-rules">
            <div className="nex-section-header">
              <span className="nex-section-badge">Customer Vigilance</span>
              <h2 className="nex-section-title">6 Golden Rules of Safe Digital Banking</h2>
              <p className="nex-section-desc">
                Follow these essential security habits recommended by cybersecurity authorities and banking ombudsman directives.
              </p>
            </div>

            <div className="nex-rules-grid">
              {safetyRules.map((r) => (
                <div key={r.number} className="nex-rule-card">
                  <span className="nex-rule-num">{r.number}</span>
                  <h3 className="nex-rule-title">{r.title}</h3>
                  <p className="nex-rule-desc">{r.desc}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Section 3: Phishing & Scam Spotting Guide */}
          <div className="nex-phishing-guide">
            <div className="nex-phishing-header">
              <h3 className="nex-phishing-title">How to Identify a Phishing Attempt</h3>
              <p className="nex-phishing-desc">
                Cyber fraudsters often create lookalike portals or send alarming messages. Here is how to distinguish authentic NexBank communications:
              </p>
            </div>

            <div className="nex-comparison-boxes">
              <div className="nex-comp-box nex-comp-box--bad">
                <div className="nex-comp-box-tag">❌ Phishing / Fraud Indicator</div>
                <ul className="nex-comp-list">
                  <li>Generic greetings: &quot;Dear Customer&quot; or &quot;Dear User&quot;</li>
                  <li>Suspicious urgency: &quot;Account will be frozen within 2 hours if KYC not updated&quot;</li>
                  <li>Mismatched domain: URLs like <code>nexbank-login-secure.xyz</code> instead of official portal</li>
                  <li>Request to download <code>.apk</code> or screen sharing applications</li>
                </ul>
              </div>

              <div className="nex-comp-box nex-comp-box--good">
                <div className="nex-comp-box-tag">✔️ Authentic NexBank Standard</div>
                <ul className="nex-comp-list">
                  <li>Personalized greeting with your registered first name</li>
                  <li>Clear transaction references (UTR number, timestamp, masked account number)</li>
                  <li>Zero clickable links requesting login credentials or card numbers</li>
                  <li>Instant in-app notification mirroring every email notification</li>
                </ul>
              </div>
            </div>
          </div>

          {/* Section 4: Emergency Assistance & Report Fraud CTA */}
          <div className="nex-report-card" id="report-fraud">
            <div className="nex-report-content">
              <span className="nex-report-badge">Emergency Fraud Desk</span>
              <h3 className="nex-report-title">Suspect Unauthorized Activity on Your Account?</h3>
              <p className="nex-report-desc">
                If you observe unfamiliar debits, believe your password has been compromised, or received suspicious OTP requests, act immediately:
              </p>
              <div className="nex-report-steps">
                <div className="nex-report-step">
                  <strong>1. Freeze Your Card</strong>
                  <span>Lock virtual debit card instantly via the NetBanking portal</span>
                </div>
                <div className="nex-report-step">
                  <strong>2. Change Password</strong>
                  <span>Update your password in the Profile &amp; Security Centre</span>
                </div>
                <div className="nex-report-step">
                  <strong>3. File a Ticket</strong>
                  <span>Report the transaction ID to our 24x7 Fraud Desk</span>
                </div>
              </div>
              <div className="nex-report-actions">
                <Link to="/contact" className="nex-btn nex-btn--primary nex-btn--lg">
                  Submit Security Grievance
                </Link>
                <Link to="/signin" className="nex-btn nex-btn--outline" style={{ background: "white" }}>
                  Sign In to Freeze Card
                </Link>
              </div>
            </div>
          </div>

          {/* Educational Disclaimer */}
          <p className="nex-security-disclaimer">
            *Technical Note: NexBank demonstrates modern security patterns including bcrypt password hashing, JWT stateless authentication, Multer magic-byte validation, and user data scoping. NexBank does not claim external regulatory certification (such as PCI-DSS or ISO 27001) in this academic demonstration environment.
          </p>

        </div>
      </main>

      <PublicFooter />
    </div>
  );
}

export default SecurityPage;
