import TopNavbar from "../../components/common/TopNavbar";
import React, { useState, useEffect } from "react";
import {
  previewStatement,
  confirmStatementImport,
  fetchImportBatches,
  fetchImportBatchDetails,
  deleteImportBatch,
  fetchFinancialAccounts
} from "../../services/importService";
import "./ImportManagement.css";

const STANDARD_CATEGORIES = [
  "Food",
  "Shopping",
  "Bills & Utilities",
  "Transport",
  "Education",
  "Healthcare",
  "Utilities",
  "Entertainment",
  "Travel",
  "Subscriptions",
  "Salary",
  "Transfers",
  "Other"
];

const SAMPLE_CSV_CONTENT = `Date,Narration,Chq_Ref_No,Withdrawal_Amt,Deposit_Amt,Closing_Balance
12/04/2026,UPI/SWIGGY/ORDER_9812/HDFC,UPI-98120391,450.00,,45210.50
14/04/2026,SALARY CREDIT ACME CORP,NEFT-002931,,125000.00,170210.50
16/04/2026,NETFLIX COM SUBSCRIPTION,POS-448291,649.00,,169561.50
18/04/2026,ELECTRICITY BESCOM BANGALORE,BILL-88301,2340.00,,167221.50
20/04/2026,TRANSFER TO SISTER A/C,IMPS-774019,5000.00,,162221.50`;

export function ImportManagementPage({ user, onNavigate, onLogout }) {
  const [activeTab, setActiveTab] = useState("wizard"); // "wizard" | "history"
  const [wizardStep, setWizardStep] = useState(1); // 1: Upload, 2: Map, 3: Preview, 4: Confirmed

  // Accounts
  const [accounts, setAccounts] = useState([]);
  const [selectedAccountId, setSelectedAccountId] = useState("");
  const [isLoadingAccounts, setIsLoadingAccounts] = useState(true);

  // File Upload State
  const [selectedFile, setSelectedFile] = useState(null);
  const [fileError, setFileError] = useState("");
  const [isParsing, setIsParsing] = useState(false);
  const [showSampleCsv, setShowSampleCsv] = useState(false);

  // Parsed Preview Data from Server
  const [previewResult, setPreviewResult] = useState(null);
  const [editedTransactions, setEditedTransactions] = useState([]);
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [columnMapping, setColumnMapping] = useState({});
  const [rawHeaders, setRawHeaders] = useState([]);

  // Import Confirmation State
  const [isConfirming, setIsConfirming] = useState(false);
  const [confirmResult, setConfirmResult] = useState(null);
  const [errorMessage, setErrorMessage] = useState("");

  // History / Batches State
  const [batches, setBatches] = useState([]);
  const [isLoadingBatches, setIsLoadingBatches] = useState(false);
  const [selectedBatchDetails, setSelectedBatchDetails] = useState(null);
  const [batchToDelete, setBatchToDelete] = useState(null);
  const [isDeletingBatch, setIsDeletingBatch] = useState(false);

  // Load Accounts on Mount
  useEffect(() => {
    loadAccounts();
  }, []);

  // Load Batches when History tab is selected
  useEffect(() => {
    if (activeTab === "history") {
      loadBatches();
    }
  }, [activeTab]);

  const loadAccounts = async () => {
    setIsLoadingAccounts(true);
    try {
      const data = await fetchFinancialAccounts();
      const accountList = data.accounts || [];
      setAccounts(accountList);
      if (accountList.length > 0) {
        setSelectedAccountId(accountList[0]._id);
      }
    } catch (err) {
      console.warn("Could not load accounts:", err);
    } finally {
      setIsLoadingAccounts(false);
    }
  };

  const loadBatches = async () => {
    setIsLoadingBatches(true);
    try {
      const data = await fetchImportBatches();
      setBatches(data.batches || []);
    } catch (err) {
      console.error("Could not load import batches:", err);
    } finally {
      setIsLoadingBatches(false);
    }
  };

  // Step 1: File selection
  const handleFileChange = (e) => {
    const file = e.target.files?.[0];
    validateAndSetFile(file);
  };

  const validateAndSetFile = (file) => {
    setFileError("");
    if (!file) return;

    if (!file.name.match(/\.(csv|txt)$/i)) {
      setFileError("Invalid file type. Please upload a .csv or .txt statement file.");
      return;
    }

    if (file.size > 5 * 1024 * 1024) {
      setFileError("File size exceeds 5MB limit. Please upload a smaller file.");
      return;
    }

    setSelectedFile(file);
  };

  const handleStartParsing = async () => {
    if (!selectedFile) {
      setFileError("Please select a CSV statement file first.");
      return;
    }
    if (!selectedAccountId) {
      setFileError("Please select a target account for this statement.");
      return;
    }

    setIsParsing(true);
    setErrorMessage("");

    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("accountId", selectedAccountId);

      const result = await previewStatement(formData);
      setPreviewResult(result);
      setRawHeaders(result.rawHeaders || []);
      setColumnMapping(result.columnMapping || {});
      setEditedTransactions(result.previewTransactions || []);
      setWizardStep(2); // Move to Column Mapping
    } catch (err) {
      console.error("Statement parse error:", err);
      setErrorMessage(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        "Failed to parse CSV statement."
      );
    } finally {
      setIsParsing(false);
    }
  };

  // Step 2 -> Step 3: Column Mapping Confirmation
  const handleConfirmMapping = async () => {
    // Basic verification that required columns are mapped
    if (
      !columnMapping.date ||
      !columnMapping.description ||
      (!columnMapping.amount && !columnMapping.debit && !columnMapping.credit)
    ) {
      setErrorMessage("Please map Date, Description/Title, and a signed Amount or Debit/Credit column.");
      return;
    }

    setIsParsing(true);
    setErrorMessage("");
    try {
      const csvData = await selectedFile.text();
      const result = await previewStatement({
        accountId: selectedAccountId,
        csvData,
        filename: selectedFile.name,
        columnMapping
      })
      setPreviewResult(result);
      setRawHeaders(result.rawHeaders || []);
      setColumnMapping(result.columnMapping || {});
      setEditedTransactions(result.previewTransactions || []);
      setWizardStep(3);
    } catch (err) {
      setErrorMessage(
        err.response?.data?.error?.message ||
        err.response?.data?.message ||
        err.message ||
        "Failed to apply statement column mappings."
      );
    } finally {
      setIsParsing(false);
    }
  };

  // Step 3: Update Category inline
  const handleCategoryChange = (index, newCategory) => {
    setEditedTransactions((prev) => {
      const updated = [...prev];
      updated[index] = { ...updated[index], category: newCategory };
      return updated;
    });
  };

  // Step 3 -> Step 4: Final Confirmation
  const handleConfirmImport = async () => {
    setIsConfirming(true);
    setErrorMessage("");

    try {
      const payload = {
        accountId: selectedAccountId,
        filename: selectedFile?.name || previewResult?.filename || "statement.csv",
        fileSize: selectedFile?.size || previewResult?.fileSize || 0,
        transactions: editedTransactions,
        columnMapping: columnMapping,
        rawHeaders: rawHeaders,
        skipDuplicates: skipDuplicates
      };

      const result = await confirmStatementImport(payload);
      setConfirmResult(result);
      setWizardStep(4); // Move to Completed Screen
    } catch (err) {
      console.error("Statement import confirmation error:", err);
      setErrorMessage(err.response?.data?.message || err.message || "Failed to confirm statement import.");
    } finally {
      setIsConfirming(false);
    }
  };

  // Reset Wizard to start new import
  const handleResetWizard = () => {
    setSelectedFile(null);
    setPreviewResult(null);
    setEditedTransactions([]);
    setConfirmResult(null);
    setErrorMessage("");
    setFileError("");
    setWizardStep(1);
  };

  // View Batch Details
  const handleViewBatchDetails = async (batchId) => {
    try {
      const data = await fetchImportBatchDetails(batchId);
      setSelectedBatchDetails(data);
    } catch (err) {
      console.error("Failed to load batch details:", err);
      alert("Could not load details for this batch.");
    }
  };

  // Delete Batch
  const handleConfirmDeleteBatch = async () => {
    if (!batchToDelete) return;
    setIsDeletingBatch(true);
    try {
      await deleteImportBatch(batchToDelete._id);
      setBatchToDelete(null);
      await loadBatches();
    } catch (err) {
      console.error("Batch deletion error:", err);
      alert(err.response?.data?.message || "Failed to delete import batch.");
    } finally {
      setIsDeletingBatch(false);
    }
  };

  return (
    <div className="import-mgmt-page">
      <TopNavbar user={user} activePage="imports" onNavigate={onNavigate} onLogout={onLogout} />
      <main className="import-mgmt-container">
        {/* Header & Tabs */}
        <div className="import-mgmt-header">
          <div className="import-mgmt-title-group">
            <h1>Statement Import &amp; Ledger Integration</h1>
            <p className="import-mgmt-subtitle">
              Intelligent CSV parsing, duplicate detection, and automated categorization for Indian bank statements
            </p>
          </div>

          <div className="import-mgmt-nav-tabs">
            <button
              type="button"
              className={`import-mgmt-tab-btn ${activeTab === "wizard" ? "active" : ""}`}
              onClick={() => setActiveTab("wizard")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <polyline points="17 8 12 3 7 8" />
                <line x1="12" y1="3" x2="12" y2="15" />
              </svg>
              <span>Import Wizard</span>
            </button>
            <button
              type="button"
              className={`import-mgmt-tab-btn ${activeTab === "history" ? "active" : ""}`}
              onClick={() => setActiveTab("history")}
            >
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="16" height="16">
                <circle cx="12" cy="12" r="10" />
                <polyline points="12 6 12 12 16 14" />
              </svg>
              <span>Import Batches ({batches.length})</span>
            </button>
          </div>
        </div>

        {/* Academic Simulation Banner */}
        <div className="academic-disclaimer-banner">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="20" height="20">
            <circle cx="12" cy="12" r="10" />
            <line x1="12" y1="16" x2="12" y2="12" />
            <line x1="12" y1="8" x2="12.01" y2="8" />
          </svg>
          <div>
            <strong>Educational Banking Simulation Notice:</strong> NexBank Statement Import parses local files
            strictly for personal financial aggregation and ledger tracking. No real bank credentials, netbanking
            passwords, or live Account Aggregator APIs are accessed. Uploaded statements are segregated under your
            NexBank customer profile.
          </div>
        </div>

        {errorMessage && (
          <div style={{
            background: "rgba(239, 68, 68, 0.15)",
            border: "1px solid rgba(239, 68, 68, 0.3)",
            color: "#f87171",
            padding: "1rem 1.25rem",
            borderRadius: "12px",
            marginBottom: "1.5rem",
            fontSize: "0.9rem"
          }}>
            {errorMessage}
          </div>
        )}

        {/* =========================================================================
            TAB 1: WIZARD FLOW (Steps 1 to 4)
            ========================================================================= */}
        {activeTab === "wizard" && (
          <div>
            {/* Step Progress Bar */}
            <div className="wizard-progress-bar">
              <div className={`wizard-step-node ${wizardStep === 1 ? "active" : wizardStep > 1 ? "completed" : ""}`}>
                <div className="step-circle">{wizardStep > 1 ? "✓" : "1"}</div>
                <span>Upload Statement</span>
              </div>
              <div className={`wizard-step-connector ${wizardStep > 1 ? "completed" : ""}`} />

              <div className={`wizard-step-node ${wizardStep === 2 ? "active" : wizardStep > 2 ? "completed" : ""}`}>
                <div className="step-circle">{wizardStep > 2 ? "✓" : "2"}</div>
                <span>Column Mapping</span>
              </div>
              <div className={`wizard-step-connector ${wizardStep > 2 ? "completed" : ""}`} />

              <div className={`wizard-step-node ${wizardStep === 3 ? "active" : wizardStep > 3 ? "completed" : ""}`}>
                <div className="step-circle">{wizardStep > 3 ? "✓" : "3"}</div>
                <span>Preview &amp; Review</span>
              </div>
              <div className={`wizard-step-connector ${wizardStep > 3 ? "completed" : ""}`} />

              <div className={`wizard-step-node ${wizardStep === 4 ? "completed" : ""}`}>
                <div className="step-circle">{wizardStep === 4 ? "✓" : "4"}</div>
                <span>Confirmation</span>
              </div>
            </div>

            {/* STEP 1: UPLOAD */}
            {wizardStep === 1 && (
              <div className="import-card">
                <h2 style={{ fontSize: "1.3rem", margin: "0 0 1rem 0" }}>Step 1: Upload Bank Statement</h2>
                <p style={{ color: "#94a3b8", fontSize: "0.9rem", margin: "0 0 1.5rem 0" }}>
                  Select the target account to associate these transactions with and upload your CSV statement.
                </p>

                <div className="form-field-group">
                  <label htmlFor="target-account-select">Target Account</label>
                  <select
                    id="target-account-select"
                    className="form-select"
                    value={selectedAccountId}
                    onChange={(e) => setSelectedAccountId(e.target.value)}
                    disabled={isLoadingAccounts || accounts.length === 0}
                  >
                    {accounts.map((acc) => (
                      <option key={acc._id} value={acc._id}>
                        {acc.isExternal ? `[External] ${acc.institutionName} - ${acc.accountNickname}` : `[NexBank] ${acc.accountNickname} (${acc.accountNumber})`}
                      </option>
                    ))}
                  </select>
                </div>

                <div
                  className="upload-dropzone"
                  onClick={() => document.getElementById("csv-file-input").click()}
                >
                  <input
                    id="csv-file-input"
                    type="file"
                    accept=".csv,text/csv,text/plain"
                    style={{ display: "none" }}
                    onChange={handleFileChange}
                  />
                  <div className="upload-icon-circle">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="32" height="32">
                      <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                      <polyline points="17 8 12 3 7 8" />
                      <line x1="12" y1="3" x2="12" y2="15" />
                    </svg>
                  </div>
                  <h3 className="upload-title">
                    {selectedFile ? selectedFile.name : "Choose a CSV statement file or drag here"}
                  </h3>
                  <p className="upload-hint">
                    Supports exports from HDFC, SBI, ICICI, Axis, Kotak, and other standard Indian banks.
                    File size must be under 5MB.
                  </p>
                </div>

                {fileError && (
                  <div style={{ color: "#f87171", fontSize: "0.88rem", marginTop: "0.75rem" }}>
                    ⚠️ {fileError}
                  </div>
                )}

                {selectedFile && !fileError && (
                  <div className="selected-file-badge">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" width="18" height="18">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <polyline points="14 2 14 8 20 8" />
                      <line x1="16" y1="13" x2="8" y2="13" />
                      <line x1="16" y1="17" x2="8" y2="17" />
                    </svg>
                    <span>{selectedFile.name} ({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                    <button type="button" onClick={() => setSelectedFile(null)} title="Remove file">
                      ✕
                    </button>
                  </div>
                )}

                <div className="sample-csv-guide">
                  <div className="sample-csv-header">
                    <span className="sample-csv-title">Sample Indian Bank Statement Format</span>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: "4px 10px", fontSize: "0.8rem" }}
                      onClick={() => setShowSampleCsv(!showSampleCsv)}
                    >
                      {showSampleCsv ? "Hide Sample" : "View Sample CSV"}
                    </button>
                  </div>
                  {showSampleCsv && (
                    <div className="sample-code-box">
                      {SAMPLE_CSV_CONTENT}
                    </div>
                  )}
                </div>

                <div className="wizard-actions">
                  <span />
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={!selectedFile || isParsing}
                    onClick={handleStartParsing}
                  >
                    {isParsing ? "Parsing & Analyzing..." : "Parse Statement →"}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 2: COLUMN MAPPING */}
            {wizardStep === 2 && previewResult && (
              <div className="import-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem" }}>
                  <div>
                    <h2 style={{ fontSize: "1.3rem", margin: "0 0 0.5rem 0" }}>Step 2: Auto-Detected Column Mapping</h2>
                    <p style={{ color: "#94a3b8", fontSize: "0.9rem", margin: 0 }}>
                      We automatically matched headers from your CSV. Confirm or adjust the columns below.
                    </p>
                  </div>
                  <div style={{
                    background: "rgba(16, 185, 129, 0.15)",
                    border: "1px solid rgba(16, 185, 129, 0.3)",
                    color: "#34d399",
                    padding: "6px 12px",
                    borderRadius: "8px",
                    fontSize: "0.82rem",
                    fontWeight: 600
                  }}>
                    ✨ Auto-Detection Active
                  </div>
                </div>

                <div className="mapping-grid">
                  {/* Date Column */}
                  <div className="mapping-field-card required">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Transaction Date</span>
                      <span className="mapping-badge required">Required</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.date || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, date: e.target.value })}
                    >
                      <option value="">-- Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Description Column */}
                  <div className="mapping-field-card required">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Description / Narration</span>
                      <span className="mapping-badge required">Required</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.description || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, description: e.target.value })}
                    >
                      <option value="">-- Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Debit Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Debit / Withdrawal</span>
                      <span className="mapping-badge optional">Amount</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.debit || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, debit: e.target.value })}
                    >
                      <option value="">-- Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Credit Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Credit / Deposit</span>
                      <span className="mapping-badge optional">Amount</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.credit || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, credit: e.target.value })}
                    >
                      <option value="">-- Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Signed Amount Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Signed Amount</span>
                      <span className="mapping-badge optional">Amount</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.amount || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, amount: e.target.value })}
                    >
                      <option value="">-- Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Balance Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Closing Balance</span>
                      <span className="mapping-badge optional">Optional</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.balance || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, balance: e.target.value })}
                    >
                      <option value="">-- None / Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Reference / UTR */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Reference / UTR</span>
                      <span className="mapping-badge optional">Optional</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.reference || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, reference: e.target.value })}
                    >
                      <option value="">-- None / Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Category Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Category</span>
                      <span className="mapping-badge optional">Optional</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.category || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, category: e.target.value })}
                    >
                      <option value="">-- None / Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Type Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Transaction Type</span>
                      <span className="mapping-badge optional">Optional</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.type || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, type: e.target.value })}
                    >
                      <option value="">-- None / Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>

                  {/* Payment Method Column */}
                  <div className="mapping-field-card">
                    <div className="mapping-label-row">
                      <span className="mapping-label">Payment Method</span>
                      <span className="mapping-badge optional">Optional</span>
                    </div>
                    <select
                      className="form-select"
                      value={columnMapping.paymentMethod || ""}
                      onChange={(e) => setColumnMapping({ ...columnMapping, paymentMethod: e.target.value })}
                    >
                      <option value="">-- None / Select Column --</option>
                      {rawHeaders.map((h) => (
                        <option key={h} value={h}>{h}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="wizard-actions">
                  <button type="button" className="btn-secondary" onClick={() => setWizardStep(1)}>
                    ← Back to Upload
                  </button>
                  <button type="button" className="btn-primary" onClick={handleConfirmMapping} disabled={isParsing}>
                    {isParsing ? "Applying mappings..." : `Preview Transactions (${previewResult.totalRowsParsed} Rows) →`}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 3: TRANSACTION PREVIEW & CATEGORY OVERRIDE */}
            {wizardStep === 3 && (
              <div className="import-card">
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
                  <div>
                    <h2 style={{ fontSize: "1.3rem", margin: "0 0 0.5rem 0" }}>Step 3: Preview &amp; Categorize Transactions</h2>
                    <p style={{ color: "#94a3b8", fontSize: "0.9rem", margin: 0 }}>
                      Review parsed entries, adjust assigned categories if desired, and verify duplicate flags.
                    </p>
                  </div>

                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <label style={{ fontSize: "0.88rem", color: "#cbd5e1", cursor: "pointer", display: "flex", alignItems: "center", gap: "8px" }}>
                      <input
                        type="checkbox"
                        checked={skipDuplicates}
                        onChange={(e) => setSkipDuplicates(e.target.checked)}
                        style={{ width: "16px", height: "16px", accentColor: "var(--primary-500)" }}
                      />
                      <span>Skip duplicate transactions</span>
                    </label>
                  </div>
                </div>

                {/* Summary Stat Bar */}
                <div className="preview-summary-bar">
                  <div className="preview-stat-items">
                    <div className="preview-stat">
                      <span>Total Parsed:</span>
                      <strong>{editedTransactions.length}</strong>
                    </div>
                    <div className="preview-stat">
                      <span>Debits (Expenses):</span>
                      <strong style={{ color: "#f87171" }}>
                        {editedTransactions.filter((t) => t.type === "debit").length}
                      </strong>
                    </div>
                    <div className="preview-stat">
                      <span>Credits (Inflows):</span>
                      <strong style={{ color: "#34d399" }}>
                        {editedTransactions.filter((t) => t.type === "credit").length}
                      </strong>
                    </div>
                    <div className="preview-stat dup">
                      <span>Duplicates:</span>
                      <strong>
                        {editedTransactions.filter((t) => t.isDuplicate).length}
                      </strong>
                    </div>
                  </div>
                </div>

                {previewResult?.invalidRows?.length > 0 && (
                  <div
                    role="alert"
                    style={{
                      background: "rgba(239, 68, 68, 0.12)",
                      border: "1px solid rgba(239, 68, 68, 0.3)",
                      borderRadius: "10px",
                      color: "#fecaca",
                      margin: "1rem 0",
                      padding: "1rem"
                    }}
                  >
                    <strong>{previewResult.invalidRows.length} row(s) need attention and will not be imported.</strong>
                    <ul style={{ margin: "0.5rem 0 0", paddingLeft: "1.25rem" }}>
                      {previewResult.invalidRows.slice(0, 20).map((invalidRow) => (
                        <li key={`${invalidRow.rowIndex}-${invalidRow.reason}`}>
                          CSV row {invalidRow.rowIndex}: {invalidRow.reason}
                        </li>
                      ))}
                    </ul>
                    {previewResult.invalidRows.length > 20 && (
                      <div style={{ marginTop: "0.5rem" }}>
                        And {previewResult.invalidRows.length - 20} more invalid row(s).
                      </div>
                    )}
                  </div>
                )}

                {/* Table */}
                <div className="preview-table-container">
                  <table className="preview-table">
                    <thead>
                      <tr>
                        <th>Date</th>
                        <th>Description / Narration</th>
                        <th>Merchant</th>
                        <th>Type</th>
                        <th style={{ textAlign: "right" }}>Amount (₹)</th>
                        <th>Category (Editable)</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {editedTransactions.slice(0, 50).map((tx, idx) => (
                        <tr key={idx} className={tx.isDuplicate ? "is-duplicate" : ""}>
                          <td>{new Date(tx.date).toLocaleDateString("en-IN")}</td>
                          <td style={{ maxWidth: "280px", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }} title={tx.description}>
                            {tx.description}
                          </td>
                          <td>
                            <span style={{ color: "#94a3b8", fontSize: "0.82rem" }}>
                              {tx.merchant || "—"}
                            </span>
                          </td>
                          <td>
                            <span className={`type-badge ${tx.type}`}>
                              {tx.transactionClassification || (tx.type === "debit" ? "Debit" : "Credit")}
                            </span>
                          </td>
                          <td style={{ textAlign: "right", fontWeight: 600, color: tx.type === "debit" ? "#f87171" : "#34d399" }}>
                            {tx.type === "debit" ? "-" : "+"}₹{Number(tx.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                          </td>
                          <td>
                            <select
                              className="category-dropdown-inline"
                              value={tx.category || "Other"}
                              onChange={(e) => handleCategoryChange(idx, e.target.value)}
                            >
                              {[...new Set([...STANDARD_CATEGORIES, tx.category || "Other"])].map((cat) => (
                                <option key={cat} value={cat}>{cat}</option>
                              ))}
                            </select>
                          </td>
                          <td>
                            {tx.isDuplicate ? (
                              <span className="dup-pill" title="Matches an existing transaction hash">
                                ⚠️ Duplicate
                              </span>
                            ) : (
                              <span style={{ color: "#34d399", fontSize: "0.8rem", fontWeight: 600 }}>
                                ✓ Ready
                              </span>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {editedTransactions.length > 50 && (
                  <div style={{ textAlign: "center", color: "#94a3b8", fontSize: "0.82rem", marginTop: "1rem" }}>
                    Showing first 50 transactions of {editedTransactions.length}. All {editedTransactions.length} records will be imported.
                  </div>
                )}

                <div className="wizard-actions">
                  <button type="button" className="btn-secondary" onClick={() => setWizardStep(2)}>
                    ← Back to Mapping
                  </button>
                  <button
                    type="button"
                    className="btn-primary"
                    disabled={isConfirming || editedTransactions.length === 0}
                    onClick={handleConfirmImport}
                  >
                    {isConfirming ? "Importing to Ledger..." : "Confirm & Import to NexBank Ledger →"}
                  </button>
                </div>
              </div>
            )}

            {/* STEP 4: IMPORT COMPLETED */}
            {wizardStep === 4 && confirmResult && (
              <div className="import-card confirm-success-card">
                <div className="success-check-circle">
                  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" width="36" height="36">
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                </div>

                <h2 style={{ fontSize: "1.6rem", margin: "0 0 0.5rem 0", color: "#f8fafc" }}>
                  Statement Successfully Imported!
                </h2>
                <p style={{ color: "#94a3b8", fontSize: "0.95rem", margin: 0, maxWidth: "500px" }}>
                  Your statement entries have been normalized, fingerprinted, and recorded in your NexBank financial ledger.
                </p>

                <div className="confirm-metrics-grid">
                  <div className="confirm-metric-box">
                    <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Records Imported</div>
                    <div className="confirm-metric-value green">
                      {confirmResult.batch?.successfulRecordsCount ?? confirmResult.successfulRecordsCount ?? 0}
                    </div>
                  </div>
                  <div className="confirm-metric-box">
                    <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Duplicates Skipped</div>
                    <div className="confirm-metric-value yellow">
                      {confirmResult.batch?.duplicateRecordsCount ?? confirmResult.duplicateRecordsCount ?? 0}
                    </div>
                  </div>
                  <div className="confirm-metric-box">
                    <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Total Debits</div>
                    <div className="confirm-metric-value red">
                      ₹{Number(confirmResult.batch?.totalDebitAmount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                  <div className="confirm-metric-box">
                    <div style={{ color: "#94a3b8", fontSize: "0.85rem" }}>Total Credits</div>
                    <div className="confirm-metric-value blue">
                      ₹{Number(confirmResult.batch?.totalCreditAmount ?? 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                    </div>
                  </div>
                </div>

                <div style={{ display: "flex", gap: "1rem", flexWrap: "wrap", justifyContent: "center", marginTop: "1rem" }}>
                  <button
                    type="button"
                    className="btn-primary"
                    onClick={() => onNavigate ? onNavigate("my-finances") : (window.location.href = "/my-finances")}
                  >
                    View in Unified Ledger →
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={handleResetWizard}
                  >
                    Import Another Statement
                  </button>
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setActiveTab("history")}
                  >
                    View Import History
                  </button>
                </div>
              </div>
            )}
          </div>
        )}

        {/* =========================================================================
            TAB 2: IMPORT BATCHES & AUDIT HISTORY
            ========================================================================= */}
        {activeTab === "history" && (
          <div className="import-card">
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "1rem", marginBottom: "1.5rem" }}>
              <div>
                <h2 style={{ fontSize: "1.3rem", margin: "0 0 0.5rem 0" }}>Import Batch History</h2>
                <p style={{ color: "#94a3b8", fontSize: "0.9rem", margin: 0 }}>
                  Review past statement uploads and manage cascade batch removals.
                </p>
              </div>

              <button
                type="button"
                className="btn-secondary"
                onClick={loadBatches}
                disabled={isLoadingBatches}
              >
                {isLoadingBatches ? "Refreshing..." : "↻ Refresh"}
              </button>
            </div>

            {batches.length === 0 ? (
              <div className="empty-batches-state">
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" width="48" height="48">
                  <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                  <polyline points="14 2 14 8 20 8" />
                  <line x1="12" y1="18" x2="12" y2="12" />
                  <line x1="9" y1="15" x2="15" y2="15" />
                </svg>
                <h3>No statement batches uploaded yet</h3>
                <p>Upload a bank statement using the Import Wizard to get started.</p>
                <button
                  type="button"
                  className="btn-primary"
                  style={{ marginTop: "1rem" }}
                  onClick={() => setActiveTab("wizard")}
                >
                  Start Statement Import →
                </button>
              </div>
            ) : (
              <div className="preview-table-container">
                <table className="preview-table">
                  <thead>
                    <tr>
                      <th>Filename</th>
                      <th>Account</th>
                      <th>Upload Date</th>
                      <th>Rows</th>
                      <th>Success</th>
                      <th>Duplicates</th>
                      <th>Debits</th>
                      <th>Credits</th>
                      <th>Status</th>
                      <th style={{ textAlign: "right" }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {batches.map((batch) => (
                      <tr key={batch._id}>
                        <td style={{ fontWeight: 600, color: "#f8fafc" }}>
                          {batch.filename}
                        </td>
                        <td>
                          <span style={{ fontSize: "0.82rem", color: "#94a3b8" }}>
                            {batch.account?.accountNickname || batch.account?.accountNumber || "Account"}
                          </span>
                        </td>
                        <td>{new Date(batch.importDate || batch.createdAt).toLocaleDateString("en-IN")}</td>
                        <td>{batch.totalRowsParsed}</td>
                        <td style={{ color: "#34d399", fontWeight: 600 }}>{batch.successfulRecordsCount}</td>
                        <td style={{ color: "#fbbf24" }}>{batch.duplicateRecordsCount}</td>
                        <td style={{ color: "#f87171" }}>
                          ₹{Number(batch.totalDebitAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </td>
                        <td style={{ color: "#34d399" }}>
                          ₹{Number(batch.totalCreditAmount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                        </td>
                        <td>
                          <span className={`batch-status-badge ${batch.status}`}>
                            {batch.status}
                          </span>
                        </td>
                        <td style={{ textAlign: "right" }}>
                          <button
                            type="button"
                            className="batch-action-btn"
                            onClick={() => handleViewBatchDetails(batch._id)}
                          >
                            Details
                          </button>
                          <button
                            type="button"
                            className="batch-action-btn delete"
                            onClick={() => setBatchToDelete(batch)}
                          >
                            Delete
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </main>

      {/* Batch Details Modal */}
      {selectedBatchDetails && (
        <div className="import-modal-overlay" onClick={() => setSelectedBatchDetails(null)}>
          <div className="import-modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="import-modal-title">Batch Details: {selectedBatchDetails.batch?.filename}</h3>
            
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "1rem", margin: "1.5rem 0" }}>
              <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "1rem", borderRadius: "10px" }}>
                <div style={{ color: "#94a3b8", fontSize: "0.8rem" }}>Batch ID</div>
                <div style={{ fontFamily: "monospace", fontSize: "0.82rem", color: "#cbd5e1" }}>{selectedBatchDetails.batch?._id}</div>
              </div>
              <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "1rem", borderRadius: "10px" }}>
                <div style={{ color: "#94a3b8", fontSize: "0.8rem" }}>Import Timestamp</div>
                <div style={{ fontSize: "0.9rem", color: "#f8fafc" }}>
                  {new Date(selectedBatchDetails.batch?.importDate).toLocaleString("en-IN")}
                </div>
              </div>
              <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "1rem", borderRadius: "10px" }}>
                <div style={{ color: "#94a3b8", fontSize: "0.8rem" }}>Records Processed</div>
                <div style={{ fontSize: "1.1rem", fontWeight: 700, color: "#34d399" }}>
                  {selectedBatchDetails.batch?.successfulRecordsCount} imported / {selectedBatchDetails.batch?.duplicateRecordsCount} skipped
                </div>
              </div>
              <div style={{ background: "rgba(15, 23, 42, 0.6)", padding: "1rem", borderRadius: "10px" }}>
                <div style={{ color: "#94a3b8", fontSize: "0.8rem" }}>Status</div>
                <div style={{ textTransform: "capitalize", fontWeight: 600, color: "#60a5fa" }}>
                  {selectedBatchDetails.batch?.status}
                </div>
              </div>
            </div>

            <h4 style={{ margin: "1rem 0 0.5rem 0", color: "#cbd5e1", fontSize: "0.95rem" }}>Column Mapping Used</h4>
            <div style={{ background: "rgba(15, 23, 42, 0.4)", padding: "0.75rem 1rem", borderRadius: "8px", fontSize: "0.82rem", fontFamily: "monospace", color: "#38bdf8" }}>
              {JSON.stringify(selectedBatchDetails.batch?.columnMapping, null, 2)}
            </div>

            {selectedBatchDetails.batch?.metadata?.rollback && (
              <div style={{ marginTop: "1.25rem", padding: "0.85rem 1rem", borderRadius: "8px", background: "rgba(239, 68, 68, 0.1)", color: "#fecaca" }}>
                <strong>Rollback audit</strong>
                <div style={{ marginTop: "0.35rem" }}>
                  {selectedBatchDetails.batch.metadata.rollback.reason}
                </div>
                <div style={{ marginTop: "0.35rem", fontSize: "0.8rem" }}>
                  {selectedBatchDetails.batch.metadata.rollback.revertedTransactionsCount} transaction(s) reversed on{" "}
                  {new Date(selectedBatchDetails.batch.metadata.rollback.revertedAt).toLocaleString("en-IN")}
                </div>
              </div>
            )}

            {Array.isArray(selectedBatchDetails.transactions) && selectedBatchDetails.transactions.length > 0 && (
              <>
                <h4 style={{ margin: "1.25rem 0 0.5rem", color: "#cbd5e1", fontSize: "0.95rem" }}>
                  Imported transaction history
                </h4>
                <div style={{ maxHeight: "280px", overflow: "auto", border: "1px solid rgba(148, 163, 184, 0.18)", borderRadius: "8px" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.82rem" }}>
                    <thead>
                      <tr>
                        {["Date", "Description", "Category", "Type", "Amount", "Status"].map((heading) => (
                          <th key={heading} style={{ position: "sticky", top: 0, textAlign: "left", padding: "0.65rem", background: "#0f172a", color: "#94a3b8" }}>
                            {heading}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {selectedBatchDetails.transactions.map((transaction) => {
                        const isReversed = transaction.isReversed ||
                          ["reversed", "reverted"].includes(String(transaction.status || "").toLowerCase());
                        return (
                          <tr key={transaction._id || transaction.transactionId}>
                            <td style={{ padding: "0.65rem", whiteSpace: "nowrap", color: "#cbd5e1" }}>
                              {new Date(transaction.date).toLocaleDateString("en-IN")}
                            </td>
                            <td style={{ padding: "0.65rem", color: "#f8fafc" }}>
                              {transaction.title || transaction.description}
                            </td>
                            <td style={{ padding: "0.65rem", color: "#cbd5e1" }}>{transaction.category}</td>
                            <td style={{ padding: "0.65rem", color: "#cbd5e1" }}>{transaction.type}</td>
                            <td style={{ padding: "0.65rem", whiteSpace: "nowrap", color: "#cbd5e1" }}>
                              ₹{Number(transaction.amount || 0).toLocaleString("en-IN", { minimumFractionDigits: 2 })}
                            </td>
                            <td style={{ padding: "0.65rem" }}>
                              <span style={{
                                color: isReversed ? "#fca5a5" : "#86efac",
                                background: isReversed ? "rgba(239, 68, 68, 0.12)" : "rgba(34, 197, 94, 0.12)",
                                padding: "0.2rem 0.5rem",
                                borderRadius: "999px",
                                whiteSpace: "nowrap"
                              }}>
                                {isReversed ? "Reversed" : transaction.status || "Completed"}
                              </span>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              </>
            )}

            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1.5rem" }}>
              <button
                type="button"
                className="btn-secondary"
                onClick={() => setSelectedBatchDetails(null)}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Batch Confirmation Modal */}
      {batchToDelete && (
        <div className="import-modal-overlay" onClick={() => !isDeletingBatch && setBatchToDelete(null)}>
          <div className="import-modal-content" onClick={(e) => e.stopPropagation()}>
            <h3 className="import-modal-title" style={{ color: "#f87171" }}>
              ⚠️ Delete Statement Batch?
            </h3>
            <p style={{ color: "#cbd5e1", fontSize: "0.95rem", lineHeight: 1.6 }}>
              Are you sure you want to delete batch <strong>"{batchToDelete.filename}"</strong>?
            </p>
            <div style={{
              background: "rgba(239, 68, 68, 0.1)",
              border: "1px solid rgba(239, 68, 68, 0.25)",
              color: "#fca5a5",
              padding: "1rem",
              borderRadius: "10px",
              fontSize: "0.88rem",
              margin: "1rem 0"
            }}>
              <strong>Cascade Removal:</strong> All <strong>{batchToDelete.successfulRecordsCount}</strong> transactions
              imported as part of this batch will be safely removed from your financial ledger.
              Your native simulated NexBank account balances and other statement batches will remain unaffected.
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: "1rem", marginTop: "1.5rem" }}>
              <button
                type="button"
                className="btn-secondary"
                disabled={isDeletingBatch}
                onClick={() => setBatchToDelete(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn-primary"
                style={{ background: "#ef4444" }}
                disabled={isDeletingBatch}
                onClick={handleConfirmDeleteBatch}
              >
                {isDeletingBatch ? "Deleting Batch..." : "Yes, Delete Batch"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default ImportManagementPage;
