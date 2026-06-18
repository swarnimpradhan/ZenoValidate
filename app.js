/* ==========================================================================
   XenoValidate Application Logic (CRM-style Redesign)
   ========================================================================== */

// Global State
const state = {
    // Default Phone Validation Rules
    phoneRules: [
        { country: "Singapore", code: "65", length: 8, regex: "^[89]\\d{7}$" },
        { country: "India", code: "91", length: 10, regex: "^[6789]\\d{9}$" },
        { country: "United States", code: "1", length: 10, regex: "^\\d{10}$" },
        { country: "United Kingdom", code: "44", length: 10, regex: "^7\\d{9}$" },
        { country: "Malaysia", code: "60", length: 9, regex: "^1\\d{8}$" }
    ],
    // Default allowed Payment Modes
    paymentModes: ["Credit Card", "Debit Card", "PayPal", "UPI", "Stripe", "Cash", "Apple Pay", "Google Pay"],
    // Default Date Format
    dateFormat: "YYYY-MM-DD",
    dateColumnName: "Order Date",
    // Default Split Size
    splitSize: 100,
    
    // File processing fields
    file: null,
    fileName: "",
    headers: [],
    rawData: [],      // Array of parsed raw records
    mappedFields: {}, // Logical field -> CSV Header map
    
    // Validation Results
    validRecords: [],
    invalidRecords: [],
    errorSummary: {}, // Count of error types
    paymentCounts: {}, // Breakdown of payments
    
    // UI State
    currentView: "dashboard",
    previewMode: "board", // 'board' or 'table'
    selectedCardId: null, // Index of selected card
    searchQuery: "",
    
    // Charts instances
    errorsChart: null,
    paymentsChart: null
};

// Required logical fields
const REQUIRED_FIELDS = [
    { key: "transactionId", label: "Transaction ID", required: true, help: "Unique order or txn identifier" },
    { key: "phone", label: "Phone Number", required: true, help: "Customer contact number" },
    { key: "country", label: "Country / Dial Code", required: false, help: "Matches rule or prefixes" },
    { key: "productId", label: "Product ID / SKU", required: true, help: "Product item number" },
    { key: "quantity", label: "Quantity", required: true, help: "Number of units purchased" },
    { key: "unitPrice", label: "Unit Price", required: true, help: "Price per single unit" },
    { key: "totalAmount", label: "Total Amount", required: true, help: "Calculated transaction total" },
    { key: "date", label: "Transaction Date", required: true, help: "Timestamp or date of txn" },
    { key: "paymentMode", label: "Payment Mode", required: true, help: "Mode of transaction transfer" }
];

// Helper auto-match maps
const HEADER_AUTO_MATCH_MAP = {
    transactionId: ["transaction id", "transaction_id", "order id", "order_id", "id", "txid", "transactionid", "order_id"],
    phone: ["phone", "phone number", "phone_number", "mobile", "mobile number", "contact", "phone_no", "customer phone"],
    country: ["country", "nation", "country code", "country_code", "location", "destination country"],
    productId: ["product id", "product_id", "item id", "item_id", "sku", "productid", "itemid", "product sku"],
    quantity: ["quantity", "qty", "count", "units", "quantity ordered"],
    unitPrice: ["unit price", "unit_price", "price", "rate", "unitprice", "unit_cost", "unit price usd"],
    totalAmount: ["total amount", "total_amount", "amount", "total", "totalamount", "cost", "total cost"],
    date: ["date", "time", "timestamp", "order date", "order_date", "datetime", "transaction date", "transaction_date"],
    paymentMode: ["payment", "payment mode", "payment_mode", "payment method", "payment_method", "paymentmode", "paymentmethod", "mode"]
};

// Roster of team managers to assign random card owners
const ROSTER_MEMBERS = [
    { name: "Swarnim Pradhan", role: "Lead Auditor", avatar: "StudentPhoto (1).jpg" }
];

// Initializer
document.addEventListener("DOMContentLoaded", () => {
    // Initialize UI icons
    if (window.lucide) {
        window.lucide.createIcons();
    }
    
    // Theme toggle initialization
    initTheme();
    
    // Render configs
    renderPhoneRules();
    renderPaymentModes();
    updateRulesCountBadge();
    
    // Attach Event Listeners
    setupEventListeners();
    
    // Initially update dashboard layout (empty state shown)
    updateDashboardUI();
});

// ==========================================================================
// Theme Logic
// ==========================================================================
function initTheme() {
    const themeBtn = document.getElementById("theme-toggle-btn");
    const themeIcon = document.getElementById("theme-icon");
    const isDark = localStorage.getItem("theme") === "dark";
    
    if (isDark) {
        document.body.classList.remove("light-mode");
        document.body.classList.add("dark-mode");
        if (themeIcon) {
            themeIcon.setAttribute("data-lucide", "moon");
        }
    } else {
        document.body.classList.remove("dark-mode");
        document.body.classList.add("light-mode");
        if (themeIcon) {
            themeIcon.setAttribute("data-lucide", "sun");
        }
    }
    
    if (window.lucide) window.lucide.createIcons();
    
    themeBtn.addEventListener("click", () => {
        if (document.body.classList.contains("dark-mode")) {
            document.body.classList.remove("dark-mode");
            document.body.classList.add("light-mode");
            localStorage.setItem("theme", "light");
            themeIcon.setAttribute("data-lucide", "sun");
        } else {
            document.body.classList.remove("light-mode");
            document.body.classList.add("dark-mode");
            localStorage.setItem("theme", "dark");
            themeIcon.setAttribute("data-lucide", "moon");
        }
        if (window.lucide) window.lucide.createIcons();
        
        // Redraw charts with new styles if data loaded
        if (state.rawData.length > 0) {
            buildCharts();
        }
    });
}

// ==========================================================================
// Navigation Routing
// ==========================================================================
function showView(viewName) {
    state.currentView = viewName;
    
    // Update active nav item
    document.querySelectorAll(".sidebar-menu-item").forEach(item => {
        if (item.getAttribute("data-view") === viewName) {
            item.classList.add("active");
        } else {
            item.classList.remove("active");
        }
    });
    
    // Update active view panel
    document.querySelectorAll(".view-section").forEach(section => {
        if (section.id === `view-${viewName}`) {
            section.classList.add("active");
        } else {
            section.classList.remove("active");
        }
    });
}

// ==========================================================================
// UI Rendering for Configurations
// ==========================================================================
function updateRulesCountBadge() {
    const rulesCount = state.phoneRules.length + 3; // Phone rules count + Date format + Payment modes + split size rules
    document.getElementById("badge-rules-count").innerText = rulesCount;
}

function renderPhoneRules() {
    const container = document.getElementById("phone-rules-list");
    if (!container) return;
    container.innerHTML = "";
    
    state.phoneRules.forEach((rule, idx) => {
        const item = document.createElement("div");
        item.className = "phone-rule-row";
        item.innerHTML = `
            <div class="phone-rule-info">
                <span class="phone-rule-country">${escapeHtml(rule.country)} (+${rule.code})</span>
                <span class="phone-rule-desc">${rule.length} digits ${rule.regex ? '• Custom format' : ''}</span>
            </div>
            <button type="button" class="phone-rule-delete" data-idx="${idx}" aria-label="Delete rule">
                <i data-lucide="trash-2" style="width: 15px; height: 15px;"></i>
            </button>
        `;
        container.appendChild(item);
    });
    
    if (window.lucide) window.lucide.createIcons();
    
    // Bind delete buttons
    container.querySelectorAll(".phone-rule-delete").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const idx = parseInt(e.currentTarget.getAttribute("data-idx"), 10);
            state.phoneRules.splice(idx, 1);
            renderPhoneRules();
            updateRulesCountBadge();
        });
    });
}

function renderPaymentModes() {
    const container = document.getElementById("payment-modes-list");
    if (!container) return;
    container.innerHTML = "";
    
    state.paymentModes.forEach((mode, idx) => {
        const item = document.createElement("span");
        item.className = "payment-tag-item";
        item.innerHTML = `
            ${escapeHtml(mode)}
            <button type="button" class="payment-tag-remove" data-idx="${idx}">&times;</button>
        `;
        container.appendChild(item);
    });
    
    // Bind delete buttons
    container.querySelectorAll(".payment-tag-remove").forEach(btn => {
        btn.addEventListener("click", (e) => {
            const idx = parseInt(e.target.getAttribute("data-idx"), 10);
            state.paymentModes.splice(idx, 1);
            renderPaymentModes();
            updateRulesCountBadge();
        });
    });
}

// ==========================================================================
// Event Bindings
// ==========================================================================
function setupEventListeners() {
    // Nav View Switching
    document.querySelectorAll(".sidebar-menu-item[data-view]").forEach(item => {
        item.addEventListener("click", () => {
            showView(item.getAttribute("data-view"));
        });
    });

    // Recent Files Click Loading
    document.querySelectorAll("#recent-files-list [data-file]").forEach(item => {
        item.addEventListener("click", () => {
            const fileName = item.getAttribute("data-file");
            loadWorkspaceFile(fileName);
        });
    });

    // Dashboard Load Sample Action
    const loadSampleBtn = document.getElementById("dashboard-btn-load-sample");
    if (loadSampleBtn) {
        loadSampleBtn.addEventListener("click", () => {
            loadWorkspaceFile("test_transactions.csv");
        });
    }

    // Modal Trigger - Phone Rule
    const ruleModal = document.getElementById("phone-rule-modal");
    document.getElementById("btn-add-phone-rule").addEventListener("click", () => {
        ruleModal.classList.add("active");
    });
    
    const closePhoneModal = () => {
        ruleModal.classList.remove("active");
        document.getElementById("phone-rule-form").reset();
    };
    
    document.getElementById("btn-close-phone-modal").addEventListener("click", closePhoneModal);
    document.getElementById("btn-cancel-phone-modal").addEventListener("click", closePhoneModal);
    
    document.getElementById("phone-rule-form").addEventListener("submit", (e) => {
        e.preventDefault();
        const country = document.getElementById("rule-country").value.trim();
        const code = document.getElementById("rule-code").value.trim().replace("+", "");
        const length = parseInt(document.getElementById("rule-length").value, 10);
        const regex = document.getElementById("rule-regex").value.trim();
        
        if (country && code && length) {
            state.phoneRules.push({ country, code, length, regex: regex || null });
            renderPhoneRules();
            updateRulesCountBadge();
            closePhoneModal();
        }
    });

    // Add Payment Mode trigger
    const addPaymentMode = () => {
        const input = document.getElementById("new-payment-mode");
        const val = input.value.trim();
        if (val && !state.paymentModes.some(m => m.toLowerCase() === val.toLowerCase())) {
            state.paymentModes.push(val);
            renderPaymentModes();
            updateRulesCountBadge();
            input.value = "";
        }
    };
    document.getElementById("btn-add-payment-mode").addEventListener("click", addPaymentMode);
    document.getElementById("new-payment-mode").addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
            e.preventDefault();
            addPaymentMode();
        }
    });

    // Date Settings updates
    document.getElementById("date-format-select").addEventListener("change", (e) => {
        state.dateFormat = e.target.value;
    });
    document.getElementById("date-column-select").addEventListener("change", (e) => {
        state.dateColumnName = e.target.value.trim();
    });

    // Reset Configs
    document.getElementById("btn-reset-configs").addEventListener("click", () => {
        state.phoneRules = [
            { country: "Singapore", code: "65", length: 8, regex: "^[89]\\d{7}$" },
            { country: "India", code: "91", length: 10, regex: "^[6789]\\d{9}$" },
            { country: "United States", code: "1", length: 10, regex: "^\\d{10}$" },
            { country: "United Kingdom", code: "44", length: 10, regex: "^7\\d{9}$" },
            { country: "Malaysia", code: "60", length: 9, regex: "^1\\d{8}$" }
        ];
        state.paymentModes = ["Credit Card", "Debit Card", "PayPal", "UPI", "Stripe", "Cash", "Apple Pay", "Google Pay"];
        state.dateFormat = "YYYY-MM-DD";
        state.dateColumnName = "Order Date";
        state.splitSize = 100;
        
        document.getElementById("date-format-select").value = "YYYY-MM-DD";
        document.getElementById("date-column-select").value = "Order Date";
        document.getElementById("split-size-input").value = "100";
        
        renderPhoneRules();
        renderPaymentModes();
        updateRulesCountBadge();
    });

    // Split Size Change
    document.getElementById("split-size-input").addEventListener("change", (e) => {
        state.splitSize = parseInt(e.target.value, 10) || 100;
    });

    // Modal Trigger - File Upload
    const uploadModal = document.getElementById("upload-file-modal");
    document.getElementById("btn-upload-modal-trigger").addEventListener("click", () => {
        uploadModal.classList.add("active");
    });
    
    const closeUploadModal = () => {
        uploadModal.classList.remove("active");
    };
    
    document.getElementById("btn-close-upload-modal").addEventListener("click", closeUploadModal);
    document.getElementById("btn-cancel-upload-modal").addEventListener("click", closeUploadModal);

    // Dropzone Events
    const dropZone = document.getElementById("file-drop-zone");
    const fileInput = document.getElementById("csv-file-input");

    dropZone.addEventListener("click", () => fileInput.click());
    
    dropZone.addEventListener("dragover", (e) => {
        e.preventDefault();
        dropZone.classList.add("drag-over");
    });

    dropZone.addEventListener("dragleave", () => {
        dropZone.classList.remove("drag-over");
    });

    dropZone.addEventListener("drop", (e) => {
        e.preventDefault();
        dropZone.classList.remove("drag-over");
        if (e.dataTransfer.files.length > 0) {
            handleFileUpload(e.dataTransfer.files[0]);
            closeUploadModal();
        }
    });

    fileInput.addEventListener("change", (e) => {
        if (e.target.files.length > 0) {
            handleFileUpload(e.target.files[0]);
            closeUploadModal();
        }
    });

    // Dashboard Empty Dropzone listeners
    const dEmptyDropzone = document.getElementById("dashboard-empty-dropzone");
    if (dEmptyDropzone) {
        dEmptyDropzone.addEventListener("dragover", (e) => {
            e.preventDefault();
            dEmptyDropzone.classList.add("drag-over");
        });
        dEmptyDropzone.addEventListener("dragleave", () => {
            dEmptyDropzone.classList.remove("drag-over");
        });
        dEmptyDropzone.addEventListener("drop", (e) => {
            e.preventDefault();
            dEmptyDropzone.classList.remove("drag-over");
            if (e.dataTransfer.files.length > 0) {
                handleFileUpload(e.dataTransfer.files[0]);
            }
        });
    }

    // Sample Download (Modal Action)
    document.getElementById("btn-download-sample").addEventListener("click", downloadSampleCSV);

    // Navigation Cancels / Submissions in Mapping
    document.getElementById("btn-cancel-mapping").addEventListener("click", () => {
        showView("dashboard");
    });

    document.getElementById("btn-submit-mapping").addEventListener("click", submitMappingForm);

    // Search input handlers
    document.getElementById("global-search-input").addEventListener("input", (e) => {
        state.searchQuery = e.target.value.toLowerCase().trim();
        if (state.rawData.length > 0) {
            if (state.previewMode === "board") {
                renderKanbanBoard();
            } else {
                renderPreviewTable();
            }
        }
    });

    // Board/Table Toggles
    const toggleBoard = document.getElementById("toggle-board-btn");
    const toggleTable = document.getElementById("toggle-table-btn");
    
    toggleBoard.addEventListener("click", () => {
        state.previewMode = "board";
        toggleBoard.classList.add("active");
        toggleTable.classList.remove("active");
        document.getElementById("transactions-board").classList.remove("hidden");
        document.getElementById("transactions-table-view").classList.add("hidden");
        if (state.rawData.length > 0) renderKanbanBoard();
    });

    toggleTable.addEventListener("click", () => {
        state.previewMode = "table";
        toggleTable.classList.add("active");
        toggleBoard.classList.remove("active");
        document.getElementById("transactions-board").classList.add("hidden");
        document.getElementById("transactions-table-view").classList.remove("hidden");
        if (state.rawData.length > 0) renderPreviewTable();
    });

    // Next arrow navigation
    document.getElementById("dashboard-next-arrow").addEventListener("click", () => {
        showView("transactions");
    });

    // Downloads
    document.getElementById("btn-download-clean").addEventListener("click", downloadCleanCSV);
    document.getElementById("btn-download-errors").addEventListener("click", downloadErrorsCSV);
    document.getElementById("btn-download-chunks").addEventListener("click", downloadChunksZIP);

    // Mobile Menu Drawer Toggles
    const mobileMenuToggle = document.getElementById("mobile-menu-toggle");
    const appSidebar = document.querySelector(".app-sidebar");
    const sidebarOverlay = document.getElementById("sidebar-overlay");
    if (mobileMenuToggle && appSidebar && sidebarOverlay) {
        const toggleSidebar = () => {
            appSidebar.classList.toggle("active");
            sidebarOverlay.classList.toggle("active");
        };
        mobileMenuToggle.addEventListener("click", toggleSidebar);
        sidebarOverlay.addEventListener("click", toggleSidebar);

        // Auto-close drawer when user clicks on a navigation view link
        document.querySelectorAll(".sidebar-menu-item[data-view]").forEach(item => {
            item.addEventListener("click", () => {
                appSidebar.classList.remove("active");
                sidebarOverlay.classList.remove("active");
            });
        });
    }
}

// ==========================================================================
// Local Workspace File Fetcher
// ==========================================================================
function loadWorkspaceFile(fileName) {
    showView("processing");
    updateProcessingStatus(`Loading workspace file: ${fileName}...`, 20);
    
    // Simulating loading a file from root of workspace
    fetch(fileName)
        .then(response => {
            if (!response.ok) {
                throw new Error(`Unable to fetch local file ${fileName}`);
            }
            return response.text();
        })
        .then(csvText => {
            updateProcessingStatus("Parsing records...", 50);
            
            // Set file mock metadata
            state.file = null;
            state.fileName = fileName;
            
            // Parse
            Papa.parse(csvText, {
                header: true,
                skipEmptyLines: true,
                complete: (results) => {
                    if (results.data.length === 0) {
                        alert("The CSV file contains no rows.");
                        showView("dashboard");
                        return;
                    }
                    state.rawData = results.data;
                    state.headers = results.meta.fields || Object.keys(results.data[0]);
                    
                    updateProcessingStatus("Auto-detecting schema mapping...", 70);
                    attemptAutoMapping();
                },
                error: (err) => {
                    alert("Error parsing CSV: " + err.message);
                    showView("dashboard");
                }
            });
        })
        .catch(err => {
            alert(`Error loading file: ${err.message}. Please click "+ Validate CSV" to manually upload.`);
            showView("dashboard");
        });
}

// ==========================================================================
// File Upload & Parse Entry
// ==========================================================================
function handleFileUpload(file) {
    if (!file.name.endsWith(".csv")) {
        alert("Please upload a valid CSV file.");
        return;
    }
    
    state.file = file;
    state.fileName = file.name;
    showView("processing");
    updateProcessingStatus("Parsing CSV records...", 15);
    
    // Parse CSV
    Papa.parse(file, {
        header: true,
        skipEmptyLines: true,
        complete: (results) => {
            if (results.data.length === 0) {
                alert("The uploaded CSV file contains no rows.");
                showView("dashboard");
                return;
            }
            state.rawData = results.data;
            state.headers = results.meta.fields || Object.keys(results.data[0]);
            
            updateProcessingStatus("Auto-detecting headers...", 60);
            attemptAutoMapping();
        },
        error: (err) => {
            alert("Error parsing CSV: " + err.message);
            showView("dashboard");
        }
    });
}

function updateProcessingStatus(text, progressPercent) {
    const statusText = document.getElementById("processing-status-text");
    const progressFill = document.getElementById("processing-progress");
    if (statusText) statusText.innerText = text;
    if (progressFill) progressFill.style.width = `${progressPercent}%`;
}

// ==========================================================================
// Header Mapping Screen Logic
// ==========================================================================
function attemptAutoMapping() {
    state.mappedFields = {};
    let missingRequired = false;
    
    REQUIRED_FIELDS.forEach(field => {
        const matches = HEADER_AUTO_MATCH_MAP[field.key];
        // Find if any header matches the auto-match terms
        const matchedHeader = state.headers.find(h => 
            matches.some(term => h.toLowerCase().trim() === term)
        );
        
        if (matchedHeader) {
            state.mappedFields[field.key] = matchedHeader;
        } else {
            state.mappedFields[field.key] = "";
            if (field.required) {
                missingRequired = true;
            }
        }
    });
    
    // If we have mapped all required fields, we can skip the manual mapping screen and go straight to validation
    if (!missingRequired) {
        updateProcessingStatus("Validating dataset integrity...", 90);
        setTimeout(runDataValidation, 400); // Small UI buffer
    } else {
        renderMappingScreen();
    }
}

function renderMappingScreen() {
    showView("mapping");
    const container = document.getElementById("mapping-form");
    if (!container) return;
    container.innerHTML = "";
    
    REQUIRED_FIELDS.forEach(field => {
        const wrapper = document.createElement("div");
        wrapper.className = `map-card-premium ${state.mappedFields[field.key] ? 'mapped' : ''}`;
        
        const selectId = `map-select-${field.key}`;
        
        let optionsHtml = `<option value="">-- Unmapped --</option>`;
        state.headers.forEach(h => {
            const isSelected = state.mappedFields[field.key] === h ? 'selected' : '';
            optionsHtml += `<option value="${escapeHtml(h)}" ${isSelected}>${escapeHtml(h)}</option>`;
        });
        
        wrapper.innerHTML = `
            <div class="map-card-header">
                <span class="map-card-title">${escapeHtml(field.label)}</span>
                <span class="map-card-badge ${field.required ? 'required' : 'optional'}">${field.required ? 'Required' : 'Optional'}</span>
            </div>
            <select id="${selectId}" class="map-select-premium" data-field-key="${field.key}">
                ${optionsHtml}
            </select>
            <span class="form-help-premium">${field.help}</span>
        `;
        
        container.appendChild(wrapper);
        
        // Listen to updates to visual status
        document.getElementById(selectId).addEventListener("change", (e) => {
            const select = e.target;
            const card = select.closest(".map-card-premium");
            if (select.value) {
                card.classList.add("mapped");
            } else {
                card.classList.remove("mapped");
            }
        });
    });
    
    if (window.lucide) window.lucide.createIcons();
}

function submitMappingForm() {
    let missingRequired = false;
    const selectors = document.querySelectorAll("#mapping-form select");
    
    selectors.forEach(select => {
        const fieldKey = select.getAttribute("data-field-key");
        const val = select.value;
        const fieldObj = REQUIRED_FIELDS.find(f => f.key === fieldKey);
        
        state.mappedFields[fieldKey] = val;
        
        if (fieldObj.required && !val) {
            missingRequired = true;
            select.closest(".map-card-premium").style.borderColor = "var(--color-rose)";
        } else {
            select.closest(".map-card-premium").style.borderColor = "";
        }
    });
    
    if (missingRequired) {
        alert("Please map all required fields to continue.");
        return;
    }
    
    showView("processing");
    updateProcessingStatus("Validating transaction integrity rules...", 80);
    setTimeout(runDataValidation, 300);
}

// ==========================================================================
// Validation Engine
// ==========================================================================
function runDataValidation() {
    state.validRecords = [];
    state.invalidRecords = [];
    state.errorSummary = {
        "Empty/Missing Required Fields": 0,
        "Phone Validation Format": 0,
        "Date/Time Validation Format": 0,
        "Quantity Integrity Check": 0,
        "Unit Price Integrity Check": 0,
        "Arithmetic Calculation Mismatch": 0,
        "Invalid Payment Mode": 0
    };
    state.paymentCounts = {};
    
    const map = state.mappedFields;
    
    state.rawData.forEach((row, index) => {
        const errors = [];
        const checkedRow = { ...row }; // Copy row
        
        // 1. Check Required fields non-empty
        REQUIRED_FIELDS.forEach(f => {
            if (f.required) {
                const header = map[f.key];
                const val = row[header];
                if (val === undefined || val === null || val.toString().trim() === "") {
                    errors.push({ field: f.key, header: header, error: `Field value is missing or empty` });
                    state.errorSummary["Empty/Missing Required Fields"]++;
                }
            }
        });
        
        // If critical fields exist, check their formatting
        // 2. Transaction ID
        const txIdVal = row[map.transactionId];
        if (txIdVal && !/^[a-zA-Z0-9_\-#]+$/.test(txIdVal.toString().trim())) {
            errors.push({ field: "transactionId", header: map.transactionId, error: "Transaction ID must be alphanumeric" });
        }
        
        // 3. Phone number validation
        const phoneVal = row[map.phone];
        const countryVal = map.country ? row[map.country] : null;
        if (phoneVal) {
            const phoneRes = validatePhoneNumber(phoneVal, countryVal);
            if (!phoneRes.valid) {
                errors.push({ field: "phone", header: map.phone, error: phoneRes.error });
                state.errorSummary["Phone Validation Format"]++;
            } else {
                // Save standardized phone format
                checkedRow[map.phone] = phoneRes.cleaned;
            }
        }
        
        // 4. Date validation
        const dateVal = row[map.date];
        if (dateVal) {
            const dateRes = validateDateTime(dateVal, state.dateFormat);
            if (!dateRes.valid) {
                errors.push({ field: "date", header: map.date, error: dateRes.error });
                state.errorSummary["Date/Time Validation Format"]++;
            }
        }
        
        // 5. Quantity integrity
        const qtyVal = row[map.quantity];
        let qtyNum = NaN;
        if (qtyVal) {
            qtyNum = parseInt(qtyVal, 10);
            if (isNaN(qtyNum) || qtyNum <= 0 || qtyNum.toString() !== qtyVal.toString().trim()) {
                errors.push({ field: "quantity", header: map.quantity, error: "Quantity must be a positive integer" });
                state.errorSummary["Quantity Integrity Check"]++;
            }
        }
        
        // 6. Unit Price integrity
        const priceVal = row[map.unitPrice];
        let priceNum = NaN;
        if (priceVal) {
            priceNum = parseFloat(priceVal);
            if (isNaN(priceNum) || priceNum <= 0) {
                errors.push({ field: "unitPrice", header: map.unitPrice, error: "Unit Price must be a positive decimal number" });
                state.errorSummary["Unit Price Integrity Check"]++;
            }
        }
        
        // 7. Arithmetic Total Check (Qty * Price = Total)
        const totalVal = row[map.totalAmount];
        if (totalVal && !isNaN(qtyNum) && !isNaN(priceNum)) {
            const totalNum = parseFloat(totalVal);
            if (isNaN(totalNum) || totalNum <= 0) {
                errors.push({ field: "totalAmount", header: map.totalAmount, error: "Total Amount must be a positive number" });
            } else {
                const expectedTotal = qtyNum * priceNum;
                // Check if mismatch is greater than 0.05 (accounts for float roundings)
                if (Math.abs(expectedTotal - totalNum) > 0.05) {
                    errors.push({ 
                        field: "totalAmount", 
                        header: map.totalAmount, 
                        error: `Arithmetic mismatch: Expected ${expectedTotal.toFixed(2)} (Qty ${qtyNum} * Price ${priceNum.toFixed(2)}) but got ${totalNum.toFixed(2)}` 
                    });
                    state.errorSummary["Arithmetic Calculation Mismatch"]++;
                }
            }
        }
        
        // 8. Payment Mode verification
        const payVal = row[map.paymentMode];
        if (payVal) {
            const normalizedPay = payVal.toString().trim().toLowerCase();
            const matchedMode = state.paymentModes.find(m => m.toLowerCase() === normalizedPay);
            if (!matchedMode) {
                errors.push({ field: "paymentMode", header: map.paymentMode, error: `Invalid payment mode: "${payVal}"` });
                state.errorSummary["Invalid Payment Mode"]++;
            } else {
                // Collect stats for payment chart
                state.paymentCounts[matchedMode] = (state.paymentCounts[matchedMode] || 0) + 1;
            }
        }
        
        // Assign errors or push
        if (errors.length > 0) {
            checkedRow._errors = errors;
            checkedRow._index = index + 1; // 1-based index
            state.invalidRecords.push(checkedRow);
        } else {
            checkedRow._index = index + 1;
            state.validRecords.push(checkedRow);
        }
    });
    
    // Complete validation workflow
    updateProcessingStatus("Compiling dashboard statistics...", 95);
    setTimeout(renderDashboardResults, 400);
}

// Phone Number Regex Validator
function validatePhoneNumber(phoneStr, countryValue) {
    if (!phoneStr) return { valid: false, error: "Phone number is empty" };
    
    // Clean string by removing space, brackets, dashes, dots
    let cleaned = phoneStr.toString().replace(/[\s\-\(\)\.]/g, '');
    
    let matchedRule = null;
    
    // Step A: Find rule by Country Name/Code column value if provided
    if (countryValue) {
        let countryClean = countryValue.toString().toLowerCase().trim();
        matchedRule = state.phoneRules.find(r => 
            r.country.toLowerCase() === countryClean || 
            r.code === countryClean || 
            `+${r.code}` === countryClean
        );
    }
    
    // Step B: Guess rule from phone prefix
    if (!matchedRule) {
        let sortedRules = [...state.phoneRules].sort((a, b) => b.code.length - a.code.length);
        for (let rule of sortedRules) {
            let codeWithPlus = `+${rule.code}`;
            let codeNoPlus = rule.code;
            if (cleaned.startsWith(codeWithPlus)) {
                matchedRule = rule;
                cleaned = cleaned.substring(codeWithPlus.length); // strip prefix
                break;
            } else if (cleaned.startsWith(codeNoPlus)) {
                let remaining = cleaned.substring(codeNoPlus.length);
                if (remaining.length === rule.length) {
                    matchedRule = rule;
                    cleaned = remaining;
                    break;
                }
            }
        }
    } else {
        let codeWithPlus = `+${matchedRule.code}`;
        let codeNoPlus = matchedRule.code;
        if (cleaned.startsWith(codeWithPlus)) {
            cleaned = cleaned.substring(codeWithPlus.length);
        } else if (cleaned.startsWith(codeNoPlus)) {
            cleaned = cleaned.substring(codeNoPlus.length);
        }
    }
    
    if (!matchedRule) {
        return { valid: false, error: "Unrecognized country prefix" };
    }
    
    if (!/^\d+$/.test(cleaned)) {
        return { valid: false, error: "Contains invalid non-numeric digits" };
    }
    
    if (cleaned.length !== matchedRule.length) {
        return { 
            valid: false, 
            error: `Expected ${matchedRule.length} digits for ${matchedRule.country}, got ${cleaned.length}` 
        };
    }
    
    if (matchedRule.regex) {
        try {
            let rx = new RegExp(matchedRule.regex);
            if (!rx.test(cleaned)) {
                return { valid: false, error: `Does not match format for ${matchedRule.country}` };
            }
        } catch(e) {
            console.error("Rule Regex compile error:", matchedRule.regex, e);
        }
    }
    
    return { valid: true, cleaned: `+${matchedRule.code} ${cleaned}` };
}

// Date Parser Validator
function validateDateTime(dateStr, format) {
    if (!dateStr) return { valid: false, error: "Date is empty" };
    let trimmed = dateStr.toString().trim();
    
    let regex = null;
    let parts = null;
    let year = 0, month = 0, day = 0, hour = 0, minute = 0, second = 0;
    
    if (format === 'YYYY-MM-DD') {
        regex = /^(\d{4})-(\d{2})-(\d{2})$/;
        parts = trimmed.match(regex);
        if (parts) {
            year = parseInt(parts[1], 10);
            month = parseInt(parts[2], 10);
            day = parseInt(parts[3], 10);
        }
    } else if (format === 'DD/MM/YYYY') {
        regex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
        parts = trimmed.match(regex);
        if (parts) {
            day = parseInt(parts[1], 10);
            month = parseInt(parts[2], 10);
            year = parseInt(parts[3], 10);
        }
    } else if (format === 'MM/DD/YYYY') {
        regex = /^(\d{2})\/(\d{2})\/(\d{4})$/;
        parts = trimmed.match(regex);
        if (parts) {
            month = parseInt(parts[1], 10);
            day = parseInt(parts[2], 10);
            year = parseInt(parts[3], 10);
        }
    } else if (format === 'YYYY-MM-DD HH:mm:ss') {
        regex = /^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2}):(\d{2})$/;
        parts = trimmed.match(regex);
        if (parts) {
            year = parseInt(parts[1], 10);
            month = parseInt(parts[2], 10);
            day = parseInt(parts[3], 10);
            hour = parseInt(parts[4], 10);
            minute = parseInt(parts[5], 10);
            second = parseInt(parts[6], 10);
        }
    } else if (format === 'DD-MM-YYYY HH:mm') {
        regex = /^(\d{2})-(\d{2})-(\d{4})\s+(\d{2}):(\d{2})$/;
        parts = trimmed.match(regex);
        if (parts) {
            day = parseInt(parts[1], 10);
            month = parseInt(parts[2], 10);
            year = parseInt(parts[3], 10);
            hour = parseInt(parts[4], 10);
            minute = parseInt(parts[5], 10);
        }
    }
    
    if (!parts) {
        return { valid: false, error: `Invalid format. Must match YYYY-MM-DD` };
    }
    
    if (month < 1 || month > 12) return { valid: false, error: `Invalid month number (${month})` };
    if (day < 1 || day > 31) return { valid: false, error: `Invalid day number (${day})` };
    if (hour < 0 || hour > 23) return { valid: false, error: `Hour must be 00-23` };
    if (minute < 0 || minute > 59) return { valid: false, error: `Minute must be 00-59` };
    if (second < 0 || second > 59) return { valid: false, error: `Second must be 00-59` };
    
    let dateObj = new Date(year, month - 1, day, hour, minute, second);
    if (dateObj.getFullYear() !== year || dateObj.getMonth() !== month - 1 || dateObj.getDate() !== day) {
        return { valid: false, error: `Non-existent calendar date` };
    }
    
    if (dateObj > new Date()) {
        return { valid: false, error: "Transaction date is in the future" };
    }
    
    return { valid: true };
}

// ==========================================================================
// Dashboard Renderer & Charts Builder
// ==========================================================================
function updateRadialGauge(pct) {
    const gaugeFill = document.getElementById("dashboard-gauge-fill");
    const pctValText = document.getElementById("dashboard-success-rate");
    const pctLabelText = document.getElementById("dashboard-success-label");
    
    if (gaugeFill && pctValText && pctLabelText) {
        const strokeLength = 251.2;
        const offset = strokeLength - (strokeLength * (pct / 100));
        
        gaugeFill.style.strokeDashoffset = offset;
        pctValText.innerText = `${pct}%`;
        pctLabelText.innerText = `${pct}%`;
    }
}

function updateDashboardUI() {
    const hasData = state.rawData.length > 0;
    const dropzone = document.getElementById("dashboard-empty-dropzone");
    
    // Toggle dashboard empty dropzone
    if (dropzone) {
        if (hasData) {
            dropzone.style.display = "none";
        } else {
            dropzone.style.display = "flex";
        }
    }
}

function renderDashboardResults() {
    updateDashboardUI();
    showView("dashboard");
    
    const total = state.rawData.length;
    const valid = state.validRecords.length;
    const invalid = state.invalidRecords.length;
    
    const validPct = total > 0 ? Math.round((valid / total) * 100) : 0;
    
    // Set text values
    document.getElementById("dashboard-total-records").innerText = total.toLocaleString();
    updateRadialGauge(validPct);
    
    // Sum Total checked volume
    let totalVolume = 0;
    const totalCostHeader = state.mappedFields.totalAmount;
    
    state.rawData.forEach(row => {
        const val = parseFloat(row[totalCostHeader]);
        if (!isNaN(val) && val > 0) {
            totalVolume += val;
        }
    });
    
    // Format volume as Currency (CRM prepayments from reference image style)
    document.getElementById("dashboard-total-value").innerText = `$ ${totalVolume.toLocaleString(undefined, {minimumFractionDigits: 0, maximumFractionDigits: 0})}`;
    
    // Set sidebar error badge
    const sidebarErrBadge = document.getElementById("badge-errors-count");
    if (sidebarErrBadge) {
        sidebarErrBadge.innerText = invalid;
        sidebarErrBadge.style.backgroundColor = invalid > 0 ? "var(--color-rose)" : "var(--border-color)";
        sidebarErrBadge.style.color = invalid > 0 ? "#ffffff" : "var(--text-primary)";
    }
    
    // Set Engine Stats panel
    document.getElementById("stats-last-filename").innerText = state.fileName;
    
    // Highlight active dataset file in sidebar
    document.querySelectorAll("#recent-files-list .sidebar-menu-item").forEach(item => {
        if (item.getAttribute("data-file") === state.fileName) {
            item.classList.add("active");
        } else {
            item.classList.remove("active");
        }
    });
    
    // Setup Chart.js charts
    buildCharts();
    
    // Render preview elements
    state.selectedCardId = null;
    if (state.previewMode === "board") {
        renderKanbanBoard();
    } else {
        renderPreviewTable();
    }
}

function buildCharts() {
    // 1. Errors Chart (KPI block left)
    const errorsCtx = document.getElementById("chart-errors").getContext("2d");
    if (state.errorsChart) state.errorsChart.destroy();
    
    const errorValues = Object.values(state.errorSummary);
    
    // Make values fit CRM theme visual look
    // Reference image uses simple vertical bars
    const isDark = document.body.classList.contains("dark-mode");
    const textColor = isDark ? "#a0a0a0" : "#1c1c1e";
    const barBg = isDark ? "#ffffff" : "#1e1e1e";
    
    state.errorsChart = new Chart(errorsCtx, {
        type: 'bar',
        data: {
            labels: ['Missing', 'Phone', 'Date', 'Qty', 'Price', 'Math', 'Mode'],
            datasets: [{
                data: errorValues,
                backgroundColor: barBg,
                borderRadius: 4,
                barThickness: 12
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: { display: false },
                tooltip: { enabled: true }
            },
            scales: {
                y: {
                    grid: { display: false },
                    ticks: { display: false, beginAtZero: true }
                },
                x: {
                    grid: { display: false },
                    ticks: { color: textColor, font: { family: "'Plus Jakarta Sans', sans-serif", size: 9, weight: '700' } }
                }
            }
        }
    });
    
    // 2. Payments Chart
    const paymentsCtx = document.getElementById("chart-payments").getContext("2d");
    if (state.paymentsChart) state.paymentsChart.destroy();
    
    const paymentLabels = Object.keys(state.paymentCounts);
    const paymentValues = Object.values(state.paymentCounts);
    
    const colors = ['#00c265', '#1e1e1e', '#3b82f6', '#f59e0b', '#f43f5e', '#8e8e93', '#deded6'];
    
    state.paymentsChart = new Chart(paymentsCtx, {
        type: 'doughnut',
        data: {
            labels: paymentLabels,
            datasets: [{
                data: paymentValues,
                backgroundColor: colors.slice(0, paymentLabels.length),
                borderWidth: 2,
                borderColor: isDark ? "#1c1c20" : "#ffffff"
            }]
        },
        options: {
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
                legend: {
                    position: 'right',
                    labels: {
                        color: textColor,
                        boxWidth: 8,
                        font: { family: "'Plus Jakarta Sans', sans-serif", size: 10, weight: '700' }
                    }
                }
            },
            cutout: '70%'
        }
    });
}

// ==========================================================================
// Kanban Card Board Renderer
// ==========================================================================
function renderKanbanBoard() {
    const colClean = document.getElementById("cards-clean");
    const colFormat = document.getElementById("cards-format");
    const colMath = document.getElementById("cards-math");
    const colMissing = document.getElementById("cards-missing");
    
    if (!colClean) return;
    
    // Clear lists
    colClean.innerHTML = "";
    colFormat.innerHTML = "";
    colMath.innerHTML = "";
    colMissing.innerHTML = "";
    
    const map = state.mappedFields;
    
    // Filter functions
    const applySearch = (row) => {
        if (!state.searchQuery) return true;
        const txId = row[map.transactionId] ? row[map.transactionId].toString().toLowerCase() : "";
        const prod = row[map.productId] ? row[map.productId].toString().toLowerCase() : "";
        const phone = row[map.phone] ? row[map.phone].toString().toLowerCase() : "";
        return txId.includes(state.searchQuery) || prod.includes(state.searchQuery) || phone.includes(state.searchQuery);
    };
    
    let countC = 0, countF = 0, countM = 0, countMs = 0;
    
    // Sort items by index sequence
    const allRecords = [...state.validRecords, ...state.invalidRecords].sort((a,b) => a._index - b._index);
    
    allRecords.forEach(row => {
        if (!applySearch(row)) return;
        
        const card = document.createElement("div");
        const isSelected = state.selectedCardId === row._index;
        card.className = `transaction-card ${isSelected ? 'card-selected-dark' : ''}`;
        card.setAttribute("data-row-index", row._index);
        
        const txId = row[map.transactionId] || `Row #${row._index}`;
        const prod = row[map.productId] || "No SKU";
        const dateStr = row[map.date] || "No Date";
        const quantity = row[map.quantity] || "0";
        const totalAmount = row[map.totalAmount] || "0.00";
        
        // Structure content
        let cardInner = `
            <div class="card-header-line">
                <span class="card-title">${escapeHtml(txId)}</span>
                <button class="card-menu-btn" aria-label="More options"><i data-lucide="more-horizontal" style="width: 16px; height: 16px;"></i></button>
            </div>
            <div class="card-description">
                SKU: ${escapeHtml(prod)} • Qty: ${escapeHtml(quantity)}<br>
                Total: $${escapeHtml(parseFloat(totalAmount).toFixed(2))}
            </div>
        `;
        
        if (isSelected) {
            // Append expanded client details and logs
            let detailRowsHtml = "";
            REQUIRED_FIELDS.forEach(f => {
                const csvHeader = map[f.key];
                const val = row[csvHeader] || "";
                detailRowsHtml += `
                    <div class="detail-row-item">
                        <span class="detail-row-label">${escapeHtml(f.label)}</span>
                        <span class="detail-row-value">${escapeHtml(val)}</span>
                    </div>
                `;
            });
            
            // Validation errors
            let errorsHtml = "";
            if (row._errors && row._errors.length > 0) {
                errorsHtml = `
                    <div class="detail-error-log">
                        <div class="detail-error-title">
                            <i data-lucide="alert-circle"></i>
                            <span>Audit Failures</span>
                        </div>
                        ${row._errors.map(e => `• [${escapeHtml(e.header)}] ${escapeHtml(e.error)}`).join('<br>')}
                    </div>
                `;
            } else {
                errorsHtml = `
                    <div class="detail-error-log" style="background-color: rgba(0, 194, 101, 0.15); border-color: rgba(0, 194, 101, 0.3); color: #30d158;">
                        <div class="detail-error-title">
                            <i data-lucide="check-circle"></i>
                            <span>Audit Clean</span>
                        </div>
                        This record passed all integrity checks.
                    </div>
                `;
            }
            
            // Random roster manager assignment based on index to mock CRM manager assignee
            const roster = ROSTER_MEMBERS[row._index % ROSTER_MEMBERS.length];
            
            cardInner += `
                <div class="card-expanded-details">
                    <div class="detail-row-group">
                        ${detailRowsHtml}
                    </div>
                    ${errorsHtml}
                    <div class="detail-assignee">
                        <img src="${roster.avatar}" alt="${roster.name}" class="detail-avatar">
                        <div class="detail-assignee-text">
                            <span class="detail-assignee-name">${roster.name}</span>
                            <span class="detail-assignee-role">${roster.role}</span>
                        </div>
                    </div>
                </div>
            `;
        } else {
            // Standard footer
            // Generate mock commentary index counts (exactly like CRM image)
            const commentsCount = row._index % 3;
            const attachmentsCount = row._index % 2;
            
            cardInner += `
                <div class="card-footer-line">
                    <div class="card-date-badge">
                        <i data-lucide="calendar"></i>
                        <span>${escapeHtml(dateStr)}</span>
                    </div>
                    <div class="card-meta-icons">
                        <div class="meta-icon-item">
                            <i data-lucide="message-square"></i>
                            <span>${commentsCount}</span>
                        </div>
                        <div class="meta-icon-item">
                            <i data-lucide="paperclip"></i>
                            <span>${attachmentsCount}</span>
                        </div>
                    </div>
                </div>
            `;
        }
        
        card.innerHTML = cardInner;
        
        // Distribute to columns
        if (!row._errors || row._errors.length === 0) {
            colClean.appendChild(card);
            countC++;
        } else {
            // Identify error type
            const hasMath = row._errors.some(e => e.error.includes("Arithmetic") || e.field === "totalAmount");
            const hasFormat = row._errors.some(e => e.field === "phone" || e.field === "date");
            
            if (hasMath) {
                colMath.appendChild(card);
                countM++;
            } else if (hasFormat) {
                colFormat.appendChild(card);
                countF++;
            } else {
                colMissing.appendChild(card);
                countMs++;
            }
        }
        
        // Bind card click event
        card.addEventListener("click", (e) => {
            // Check if user clicked menu button or anchor
            if (e.target.closest(".card-menu-btn") || e.target.closest("a")) {
                return;
            }
            
            const idx = parseInt(card.getAttribute("data-row-index"), 10);
            if (state.selectedCardId === idx) {
                state.selectedCardId = null; // Toggle off
            } else {
                state.selectedCardId = idx;
            }
            renderKanbanBoard();
        });
    });
    
    // Set headers count
    document.getElementById("count-clean").innerText = countC;
    document.getElementById("count-format").innerText = countF;
    document.getElementById("count-math").innerText = countM;
    document.getElementById("count-missing").innerText = countMs;
    
    // Handle empty columns
    setEmptyColumnState("cards-clean", countC, "No Clean Transactions");
    setEmptyColumnState("cards-format", countF, "No Format Warnings");
    setEmptyColumnState("cards-math", countM, "No Math Mismatches");
    setEmptyColumnState("cards-missing", countMs, "No Missing Fields");
    
    if (window.lucide) window.lucide.createIcons();
}

function setEmptyColumnState(columnId, count, label) {
    const col = document.getElementById(columnId);
    if (count === 0 && col) {
        col.innerHTML = `
            <div class="column-empty-state">
                <i data-lucide="check"></i>
                <span>${label}</span>
            </div>
        `;
    }
}

// ==========================================================================
// Fallback Table Preview Rendering
// ==========================================================================
function renderPreviewTable() {
    const tableHeader = document.getElementById("preview-table-header");
    const tableBody = document.getElementById("preview-table-body");
    if (!tableHeader || !tableBody) return;
    
    tableHeader.innerHTML = "";
    tableBody.innerHTML = "";
    
    const map = state.mappedFields;
    
    // Sort and search
    let records = [...state.validRecords, ...state.invalidRecords].sort((a, b) => a._index - b._index);
    
    if (state.searchQuery) {
        records = records.filter(row => {
            const tx = row[map.transactionId] ? row[map.transactionId].toString().toLowerCase() : "";
            const phone = row[map.phone] ? row[map.phone].toString().toLowerCase() : "";
            const pId = row[map.productId] ? row[map.productId].toString().toLowerCase() : "";
            return tx.includes(state.searchQuery) || phone.includes(state.searchQuery) || pId.includes(state.searchQuery);
        });
    }
    
    // Pagination limits
    const limit = 100;
    const totalRecords = records.length;
    const paginatedRecords = records.slice(0, limit);
    
    document.getElementById("table-pagination-info").innerText = 
        `Showing ${paginatedRecords.length} of ${totalRecords.toLocaleString()} transactions ${totalRecords > limit ? '(capped at first 100)' : ''}`;
    
    // Construct Headers
    const headerCols = ["Row ID", ...state.headers, "Validation Errors"];
    headerCols.forEach(col => {
        const th = document.createElement("th");
        th.innerText = col;
        tableHeader.appendChild(th);
    });
    
    // Construct Rows
    paginatedRecords.forEach(row => {
        const tr = document.createElement("tr");
        const isInvalid = row._errors && row._errors.length > 0;
        if (isInvalid) {
            tr.className = "row-invalid";
        }
        
        // Index cell
        const indexTd = document.createElement("td");
        indexTd.innerHTML = `<span class="text-muted">#${row._index}</span>`;
        tr.appendChild(indexTd);
        
        // Data cells
        state.headers.forEach(header => {
            const td = document.createElement("td");
            const cellVal = row[header] !== undefined ? row[header] : "";
            td.innerText = cellVal;
            
            // Check cell invalid
            if (isInvalid) {
                const cellErr = row._errors.find(e => e.header === header);
                if (cellErr) {
                    td.className = "cell-invalid";
                    td.title = cellErr.error;
                }
            }
            tr.appendChild(td);
        });
        
        // Error cell
        const errTd = document.createElement("td");
        if (isInvalid) {
            const errMsgs = row._errors.map(e => e.error).join(", ");
            errTd.innerHTML = `<span class="text-rose" style="font-weight: 600;">${escapeHtml(errMsgs)}</span>`;
        } else {
            errTd.innerHTML = `<span class="text-emerald" style="font-weight: 600;"><i data-lucide="check" style="width: 14px; height: 14px; vertical-align: middle; margin-right: 4px;"></i> Pass</span>`;
        }
        tr.appendChild(errTd);
        
        tableBody.appendChild(tr);
    });
    
    if (window.lucide) window.lucide.createIcons();
}

// ==========================================================================
// CSV & ZIP Generators / Downloads
// ==========================================================================
function downloadCleanCSV() {
    console.log("downloadCleanCSV called. validRecords count:", state.validRecords.length);
    if (state.validRecords.length === 0) {
        alert("There are no valid records to download.");
        return;
    }
    
    const cleanRows = state.validRecords.map(row => {
        const r = { ...row };
        delete r._errors;
        delete r._index;
        return r;
    });
    
    console.log("Unparsing clean rows...");
    const csv = Papa.unparse(cleanRows);
    const filename = `${getFileBasename(state.fileName)}_cleaned.csv`;
    console.log("Triggering download for filename:", filename);
    triggerDownload(csv, filename, "text/csv;charset=utf-8;");
}

function downloadErrorsCSV() {
    console.log("downloadErrorsCSV called. invalidRecords count:", state.invalidRecords.length);
    if (state.invalidRecords.length === 0) {
        alert("Excellent! There are no errors in this dataset.");
        return;
    }
    
    const errorRows = state.invalidRecords.map(row => {
        const r = {};
        r["Original Row"] = row._index;
        state.headers.forEach(h => {
            r[h] = row[h];
        });
        r["Validation Failures"] = row._errors.map(e => `[${e.header}] ${e.error}`).join(" | ");
        return r;
    });
    
    console.log("Unparsing error rows...");
    const csv = Papa.unparse(errorRows);
    const filename = `${getFileBasename(state.fileName)}_error_report.csv`;
    console.log("Triggering download for filename:", filename);
    triggerDownload(csv, filename, "text/csv;charset=utf-8;");
}

function downloadChunksZIP() {
    console.log("downloadChunksZIP called. validRecords count:", state.validRecords.length);
    if (state.validRecords.length === 0) {
        alert("There are no valid records to split and download.");
        return;
    }
    
    const zip = new JSZip();
    const cleanRows = state.validRecords.map(row => {
        const r = { ...row };
        delete r._errors;
        delete r._index;
        return r;
    });
    
    const size = state.splitSize;
    const baseName = getFileBasename(state.fileName);
    
    let chunkIndex = 1;
    for (let i = 0; i < cleanRows.length; i += size) {
        const chunk = cleanRows.slice(i, i + size);
        const csv = Papa.unparse(chunk);
        zip.file(`${baseName}_part_${chunkIndex}.csv`, csv);
        chunkIndex++;
    }
    
    const manifest = {
        originalFile: state.fileName,
        processedAt: new Date().toISOString(),
        totalValidRows: cleanRows.length,
        chunkSize: size,
        totalChunks: chunkIndex - 1
    };
    zip.file("manifest.json", JSON.stringify(manifest, null, 2));
    
    showView("processing");
    updateProcessingStatus("Creating archive ZIP...", 100);
    
    zip.generateAsync({ type: "blob" })
        .then((blobContent) => {
            console.log("ZIP blob generated successfully.");
            triggerDownload(blobContent, `${baseName}_split_chunks.zip`, "application/zip");
            showView("exports");
        })
        .catch((err) => {
            alert("Error constructing ZIP file: " + err.message);
            showView("exports");
        });
}

// Download Helper
function triggerDownload(content, filename, contentType) {
    console.log("triggerDownload starting for:", filename);
    try {
        const link = document.createElement("a");
        link.style.display = "none";
        link.setAttribute("download", filename);

        if (content instanceof Blob) {
            // Binary content (e.g. ZIP) — must use Blob URL
            const url = URL.createObjectURL(content);
            console.log("Created blob URL for binary:", url);
            link.setAttribute("href", url);
            document.body.appendChild(link);
            link.click();
            setTimeout(() => { document.body.removeChild(link); }, 1000);
            setTimeout(() => {
                URL.revokeObjectURL(url);
                console.log("Cleanup of blob URL completed:", filename);
            }, 40000);
        } else {
            // Text content (e.g. CSV) — encode as data URI to avoid async timing issues
            const encoded = encodeURIComponent(content);
            const dataUri = `data:${contentType},${encoded}`;
            link.setAttribute("href", dataUri);
            document.body.appendChild(link);
            link.click();
            setTimeout(() => { document.body.removeChild(link); }, 1000);
        }

        console.log("Download dispatched for:", filename);
    } catch (err) {
        console.error("Error in triggerDownload:", err);
    }
}

// ==========================================================================
// Mock/Sample CSV Generator Utility
// ==========================================================================
function downloadSampleCSV() {
    const sampleHeaders = [
        "Order ID", "Customer ID", "Customer Phone", "Destination Country", 
        "Product SKU", "Quantity Ordered", "Unit Price USD", "Total Cost", 
        "Order Date", "Payment Mode"
    ];
    
    const mockRows = [
        ["TX-9001", "CUST-001", "+65 91234567", "Singapore", "SKU-990", "2", "25.00", "50.00", "2026-06-01", "Credit Card"],
        ["TX-9002", "CUST-002", "+65 12345", "Singapore", "SKU-312", "1", "12.50", "12.50", "2026-06-01", "PayPal"],
        ["TX-9003", "CUST-003", "+91 9876543210", "India", "SKU-440", "5", "10.00", "50.00", "2026-06-02", "UPI"],
        ["TX-9004", "CUST-004", "+91 8876543210", "India", "SKU-102", "3", "20.00", "55.00", "2026-06-02", "Debit Card"],
        ["TX-9005", "CUST-005", "+1 2025550143", "United States", "SKU-811", "1", "120.00", "120.00", "2026-02-30", "Stripe"],
        ["TX-9006", "CUST-006", "+1 3125550199", "United States", "SKU-811", "2", "120.00", "240.00", "2026-06-03", "Credit Card"],
        ["TX-9007", "CUST-007", "+44 7123456789", "United Kingdom", "SKU-990", "1", "25.00", "25.00", "2026-06-03", "Bitcoin"],
        ["TX-9008", "CUST-008", "+65 82345678", "Singapore", "SKU-440", "4", "10.00", "40.00", "2027-12-31", "Apple Pay"],
        ["TX#9009", "CUST-009", "+91 7776543210", "India", "SKU-312", "1", "12.50", "12.50", "2026-06-04", "Cash"],
        ["TX-9010", "CUST-010", "+1 4155552671", "United States", "SKU-990", "", "25.00", "25.00", "2026-06-04", "Google Pay"]
    ];
    
    const startNum = 9011;
    const countries = [
        { name: "Singapore", phone: "+65 91112222" },
        { name: "India", phone: "+91 9999888877" },
        { name: "United States", phone: "+1 2025559811" },
        { name: "United Kingdom", phone: "+44 7999888777" }
    ];
    const skus = ["SKU-990", "SKU-312", "SKU-440", "SKU-811"];
    const pm = ["Credit Card", "UPI", "PayPal", "Apple Pay", "Google Pay"];
    
    for (let i = 0; i < 110; i++) {
        const txnId = `TX-${startNum + i}`;
        const custId = `CUST-${100 + i}`;
        const c = countries[i % countries.length];
        const sku = skus[i % skus.length];
        const qty = (i % 5) + 1;
        const price = (10 + (i % 10) * 5.5).toFixed(2);
        const total = (qty * parseFloat(price)).toFixed(2);
        const date = `2026-06-${String((i % 14) + 1).padStart(2, '0')}`;
        const pay = pm[i % pm.length];
        
        mockRows.push([txnId, custId, c.phone, c.name, sku, String(qty), price, total, date, pay]);
    }
    
    const csvContent = sampleHeaders.join(",") + "\n" + mockRows.map(r => r.map(cell => {
        if (cell.includes(",") || cell.includes(" ")) {
            return `"${cell}"`;
        }
        return cell;
    }).join(",")).join("\n");
    
    triggerDownload(csvContent, "xenovalidate_sample_transactions.csv", "text/csv;charset=utf-8;");
}

// ==========================================================================
// Miscellaneous Utility Functions
// ==========================================================================
function getFileBasename(filename) {
    return filename.replace(/\.[^/.]+$/, "");
}

function escapeHtml(str) {
    if (str === null || str === undefined) return "";
    if (typeof str !== "string") str = str.toString();
    return str
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}
