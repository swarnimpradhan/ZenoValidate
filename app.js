// ZenoValidate Frontend Orchestrator

document.addEventListener('DOMContentLoaded', () => {
  // 1. Core State Instances
  const rulesManager = new window.CountryRulesManager();
  const validator = new window.TransactionValidator(rulesManager);
  const mapper = new window.CSVDataMapper();
  const exporter = new window.TransactionExporter();

  // Application Data State
  let appState = {
    currentView: 'dashboard',
    rawParseData: null,   // Result from PapaParse
    mappedRecords: [],    // Array of records matching standard schemas
    validationResult: null, // Detailed audit metrics and records
    selectedCardIndex: null, // Card currently highlighted/selected in Kanban board
    isGridView: false,     // Flag for spreadsheet grid vs board view
    dateFormats: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY'], // Enabled date formats
  };

  // Synchronize exporter fields
  exporter.setFields(window.REQUIRED_FIELDS);

  // Initialize Lucide Icons
  lucide.createIcons();

  // 2. UI View Controller
  const navItems = document.querySelectorAll('.nav-item');
  const viewContainers = document.querySelectorAll('.view-container');

  function switchView(viewId) {
    appState.currentView = viewId;
    
    // Update active nav links
    navItems.forEach(btn => {
      if (btn.getAttribute('data-view') === viewId) {
        btn.classList.add('active');
      } else {
        btn.classList.remove('active');
      }
    });

    // Update active container
    viewContainers.forEach(container => {
      if (container.getAttribute('id') === `view-${viewId}`) {
        container.classList.add('active');
      } else {
        container.classList.remove('active');
      }
    });

    // Run view-specific rendering updates
    if (viewId === 'rules') {
      renderRulesView();
    } else if (viewId === 'audit') {
      renderAuditView();
    } else if (viewId === 'export') {
      renderExportView();
    }
  }

  navItems.forEach(btn => {
    btn.addEventListener('click', () => {
      const viewId = btn.getAttribute('data-view');
      // Prevent navigation to rules, audit, or export if no file loaded
      if ((viewId === 'rules' || viewId === 'audit' || viewId === 'export') && !appState.rawParseData) {
        alert('Please upload or load sample transaction dataset first.');
        return;
      }
      switchView(viewId);
    });
  });

  // 3. File Import & Parsing Logic
  const dropzone = document.getElementById('upload-dropzone');
  const fileInput = document.getElementById('csv-file-input');
  const btnImportHeader = document.getElementById('btn-import-header');
  const btnLoadSample = document.getElementById('btn-load-sample');

  // Trigger file browser on click
  dropzone.addEventListener('click', () => fileInput.click());

  btnImportHeader.addEventListener('click', () => {
    switchView('dashboard');
    fileInput.click();
  });

  // Drag over effects
  dropzone.addEventListener('dragover', (e) => {
    e.preventDefault();
    dropzone.classList.add('dragover');
  });

  dropzone.addEventListener('dragleave', () => {
    dropzone.classList.remove('dragover');
  });

  dropzone.addEventListener('drop', (e) => {
    e.preventDefault();
    dropzone.classList.remove('dragover');
    if (e.dataTransfer.files.length > 0) {
      handleFileSelected(e.dataTransfer.files[0]);
    }
  });

  fileInput.addEventListener('change', (e) => {
    if (e.target.files.length > 0) {
      handleFileSelected(e.target.files[0]);
    }
  });

  async function handleFileSelected(file) {
    try {
      const exportName = document.getElementById('input-export-name');
      if (exportName && file.name) {
        exportName.value = file.name.replace(/\.[^/.]+$/, "");
      }
      
      const result = await mapper.parseCSV(file);
      appState.rawParseData = result;
      
      processIngestedDataset();
    } catch (err) {
      alert('Error parsing CSV file: ' + err.message);
    }
  }

  function processIngestedDataset() {
    // Check if auto-mapping of required fields is fully successful
    const mappings = mapper.getMappings();
    const requiredKeys = ['transactionId', 'customerPhone', 'productId', 'quantity', 'price', 'transactionAmount', 'orderDate', 'paymentMode'];
    
    let allRequiredMapped = true;
    requiredKeys.forEach(key => {
      if (!mappings[key]) {
        allRequiredMapped = false;
      }
    });

    if (allRequiredMapped) {
      // Auto-validate and skip mapping screen
      runValidationAudit();
    } else {
      // Direct to schema mapping
      switchView('mapping');
      renderMappingView();
    }
  }

  // Load local sample data file
  btnLoadSample.addEventListener('click', async () => {
    try {
      const response = await fetch('sample_data.csv');
      if (!response.ok) throw new Error('Sample file sample_data.csv not found.');
      const csvText = await response.text();
      
      const result = await mapper.parseCSV(csvText);
      appState.rawParseData = result;

      const exportName = document.getElementById('input-export-name');
      if (exportName) {
        exportName.value = 'sample_data';
      }

      processIngestedDataset();
    } catch (err) {
      alert('Error loading sample data: ' + err.message);
    }
  });

  // Recent Workspace Files list action
  const workspaceFilesList = document.getElementById('workspace-files-list');
  if (workspaceFilesList) {
    workspaceFilesList.addEventListener('click', async (e) => {
      const btn = e.target.closest('.workspace-file-btn');
      if (!btn) return;
      
      const filename = btn.getAttribute('data-file');
      try {
        const response = await fetch(filename);
        if (!response.ok) throw new Error(`File ${filename} not found in workspace.`);
        const csvText = await response.text();
        
        const result = await mapper.parseCSV(csvText);
        appState.rawParseData = result;

        const exportName = document.getElementById('input-export-name');
        if (exportName) {
          exportName.value = filename.replace(/\.[^/.]+$/, "");
        }

        processIngestedDataset();
      } catch (err) {
        alert('Error loading workspace file: ' + err.message);
      }
    });
  }

  // Toolbar Schema Mapping adjust button
  const btnAdjustMapping = document.getElementById('btn-adjust-mapping');
  if (btnAdjustMapping) {
    btnAdjustMapping.addEventListener('click', () => {
      if (!appState.rawParseData) {
        alert('Please upload or load a transaction dataset first.');
        return;
      }
      switchView('mapping');
      renderMappingView();
    });
  }

  // 4. Data Mapping Renderer
  const mappingRowsContainer = document.getElementById('mapping-rows-container');
  const btnApplyMapping = document.getElementById('btn-apply-mapping');
  const previewTable = document.getElementById('mapping-preview-table');

  function renderMappingView() {
    if (!appState.rawParseData) return;
    
    const { headers } = appState.rawParseData;
    const currentMappings = mapper.getMappings();
    
    mappingRowsContainer.innerHTML = '';
    
    window.REQUIRED_FIELDS.forEach(field => {
      const tr = document.createElement('tr');
      
      // Field label cell
      const tdLabel = document.createElement('td');
      tdLabel.innerHTML = `
        <span class="field-label">${field.label}</span>
        <span class="field-desc">${field.synonyms[0]} identifier</span>
      `;
      tr.appendChild(tdLabel);
      
      // Requirement cell
      const tdReq = document.createElement('td');
      tdReq.innerHTML = `<span class="badge-req">Required</span>`;
      tr.appendChild(tdReq);
      
      // Mapping dropdown cell
      const tdSelect = document.createElement('td');
      const select = document.createElement('select');
      select.className = 'mapping-select';
      
      // Empty option
      const optNone = document.createElement('option');
      optNone.value = '';
      optNone.textContent = '-- Unmapped --';
      select.appendChild(optNone);
      
      // Add all headers
      headers.forEach(h => {
        const opt = document.createElement('option');
        opt.value = h;
        opt.textContent = h;
        if (currentMappings[field.key] === h) {
          opt.selected = true;
        }
        select.appendChild(opt);
      });

      // Update color class dynamically
      updateSelectColor(select);

      select.addEventListener('change', (e) => {
        mapper.setMapping(field.key, e.target.value);
        updateSelectColor(select);
        renderMappingPreview();
      });

      tdSelect.appendChild(select);
      tr.appendChild(tdSelect);
      
      // Status dot cell
      const tdStatus = document.createElement('td');
      const isMapped = !!currentMappings[field.key];
      tdStatus.innerHTML = `<span class="status-dot ${isMapped ? 'green' : 'red'}"></span>`;
      tr.appendChild(tdStatus);
      
      mappingRowsContainer.appendChild(tr);
    });

    renderMappingPreview();
  }

  function updateSelectColor(select) {
    if (select.value) {
      select.classList.remove('unmapped');
      select.classList.add('mapped');
    } else {
      select.classList.remove('mapped');
      select.classList.add('unmapped');
    }
  }

  function renderMappingPreview() {
    if (!appState.rawParseData) return;
    
    const rows = appState.rawParseData.rowsCount;
    const records = mapper.getMappedRecords().slice(0, 3);
    
    // Render preview headers
    previewTable.querySelector('thead').innerHTML = '';
    const trHead = document.createElement('tr');
    window.REQUIRED_FIELDS.forEach(f => {
      const th = document.createElement('th');
      th.textContent = f.label;
      trHead.appendChild(th);
    });
    previewTable.querySelector('thead').appendChild(trHead);
    
    // Render preview data
    previewTable.querySelector('tbody').innerHTML = '';
    records.forEach(rec => {
      const trRow = document.createElement('tr');
      window.REQUIRED_FIELDS.forEach(f => {
        const td = document.createElement('td');
        td.textContent = rec[f.key] || '';
        trRow.appendChild(td);
      });
      previewTable.querySelector('tbody').appendChild(trRow);
    });
  }

  // Action: Run validation
  btnApplyMapping.addEventListener('click', () => {
    // Check if any fields remain unmapped
    const currentMappings = mapper.getMappings();
    const unmappedFields = window.REQUIRED_FIELDS.filter(f => !currentMappings[f.key]);
    
    if (unmappedFields.length > 0) {
      const names = unmappedFields.map(f => f.label).join(', ');
      if (!confirm(`Warning: The following fields are not mapped: ${names}. They will be validated as empty. Continue?`)) {
        return;
      }
    }

    runValidationAudit();
  });

  function runValidationAudit() {
    const records = mapper.getMappedRecords();
    
    // Apply validation configuration
    validator.setAllowedDateFormats(appState.dateFormats);
    const checkAmount = document.getElementById('chk-integrity-amount').checked;
    validator.options.validateCalculatedAmount = checkAmount;
    
    const result = validator.validateDataset(records);
    appState.mappedRecords = records;
    appState.validationResult = result;
    appState.selectedCardIndex = null; // Clear selection
    
    // Update Stats and UI Badges
    updateDashboardStats();
    
    // Enable search
    document.getElementById('global-search').disabled = false;

    // Switch to Transactions view
    switchView('audit');
    
    // Highlight audit navigation badge with error count
    const auditBadge = document.getElementById('audit-badge');
    if (result.invalidCount > 0) {
      auditBadge.textContent = result.invalidCount;
      auditBadge.style.display = 'inline-block';
    } else {
      auditBadge.style.display = 'none';
    }
  }

  // Chart.js instances
  let chartIntegrity = null;
  let chartPayment = null;

  function renderDashboardCharts(records) {
    const chartsContainer = document.getElementById('charts-dashboard');
    const infoGrid = document.getElementById('dashboard-info-grid');
    
    if (!records || records.length === 0) {
      if (chartsContainer) chartsContainer.style.display = 'none';
      if (infoGrid) infoGrid.style.display = 'grid';
      return;
    }

    if (chartsContainer) chartsContainer.style.display = 'block';
    if (infoGrid) infoGrid.style.display = 'none';

    // 1. Data Integrity Ratios
    const categories = {
      clean: 0,
      format: 0,
      math: 0,
      missing: 0
    };
    records.forEach(r => {
      const cat = r.category || 'missing';
      categories[cat] = (categories[cat] || 0) + 1;
    });

    if (chartIntegrity) {
      chartIntegrity.destroy();
    }

    const canvasIntegrity = document.getElementById('chart-integrity-ratios');
    if (canvasIntegrity) {
      const ctxIntegrity = canvasIntegrity.getContext('2d');
      chartIntegrity = new Chart(ctxIntegrity, {
        type: 'doughnut',
        data: {
          labels: ['Clean', 'Format Warnings', 'Math Mismatches', 'Missing Fields'],
          datasets: [{
            data: [categories.clean, categories.format, categories.math, categories.missing],
            backgroundColor: [
              '#3e9e63', // Green
              '#e08e2f', // Orange
              '#2b7de9', // Blue
              '#db4d4d'  // Red
            ],
            borderWidth: 1,
            borderColor: 'rgba(0,0,0,0.1)'
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              position: 'bottom',
              labels: {
                font: { family: 'Outfit', size: 11 },
                color: '#1f1f1d'
              }
            }
          }
        }
      });
    }

    // 2. Payment Mode Breakdown
    const paymentModes = {};
    records.forEach(r => {
      const mode = (r.data.paymentMode || 'Unknown').trim();
      if (mode) {
        paymentModes[mode] = (paymentModes[mode] || 0) + 1;
      }
    });

    const modeLabels = Object.keys(paymentModes);
    const modeData = Object.values(paymentModes);

    if (chartPayment) {
      chartPayment.destroy();
    }

    const canvasPayment = document.getElementById('chart-payment-breakdown');
    if (canvasPayment) {
      const ctxPayment = canvasPayment.getContext('2d');
      chartPayment = new Chart(ctxPayment, {
        type: 'bar',
        data: {
          labels: modeLabels.length ? modeLabels : ['None'],
          datasets: [{
            label: 'Transactions',
            data: modeData.length ? modeData : [0],
            backgroundColor: '#1f1f1d',
            borderWidth: 0,
            borderRadius: 4
          }]
        },
        options: {
          responsive: true,
          maintainAspectRatio: false,
          plugins: {
            legend: {
              display: false
            }
          },
          scales: {
            x: {
              grid: { display: false },
              ticks: {
                font: { family: 'Outfit', size: 10 },
                color: '#6e6e69'
              }
            },
            y: {
              beginAtZero: true,
              ticks: {
                font: { family: 'Outfit', size: 10 },
                color: '#6e6e69',
                precision: 0
              }
            }
          }
        }
      });
    }
  }

  // 5. Statistics Panel Updates
  function updateDashboardStats() {
    if (!appState.validationResult) return;
    
    const res = appState.validationResult;
    
    // A. Update circular health gauge
    const pct = Math.round((res.validCount / res.total) * 100) || 0;
    const fill = document.getElementById('gauge-fill');
    const pctText = document.getElementById('gauge-percentage');
    const lblText = document.getElementById('gauge-label-text');
    
    // Circumference is 251.2
    const offset = 251.2 * (1 - pct / 100);
    fill.style.strokeDashoffset = offset;
    pctText.textContent = `${pct}%`;
    lblText.textContent = `${res.validCount} of ${res.total} records valid`;

    // B. Update error number card
    const errorCountCard = document.getElementById('stat-error-count');
    const errorDescCard = document.getElementById('stat-error-desc');
    errorCountCard.textContent = res.invalidCount;
    errorDescCard.textContent = res.invalidCount === 1 ? 'Critical issue remaining' : 'Critical issues remaining';

    // C. Update valid financial value
    const valCard = document.getElementById('stat-total-value');
    let totalAmt = 0;
    res.records.forEach(r => {
      if (r.isValid && r.data.transactionAmount) {
        const val = parseFloat(r.data.transactionAmount.replace(/[^\d\.]/g, ''));
        if (!isNaN(val)) {
          totalAmt += val;
        }
      }
    });
    valCard.textContent = `$${totalAmt.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

    // D. Update Country Distribution Bar Chart
    renderBarChart(res.records);

    // E. Update Chart.js charts
    renderDashboardCharts(res.records);
  }

  function renderBarChart(records) {
    const counts = {};
    records.forEach(r => {
      const code = (r.data.country || 'Unknown').trim().toUpperCase();
      counts[code] = (counts[code] || 0) + 1;
    });

    const entries = Object.entries(counts).sort((a,b) => b[1] - a[1]).slice(0, 5);
    const maxCount = entries.length ? Math.max(...entries.map(e => e[1])) : 1;

    const chartContainer = document.getElementById('bar-chart');
    chartContainer.innerHTML = '';

    const barWrapper = document.createElement('div');
    barWrapper.className = 'custom-bar-chart';

    entries.forEach(([code, count], idx) => {
      const heightPct = Math.round((count / maxCount) * 70) + 5; // Scale height max 75%
      
      const col = document.createElement('div');
      col.className = 'bar-column';
      col.title = `${code}: ${count} records`;
      
      const bar = document.createElement('div');
      // Alternate striped style based on index (matches BizLink aesthetic)
      bar.className = idx % 2 === 1 ? 'bar striped' : 'bar';
      bar.style.height = `${heightPct}%`;
      
      const lbl = document.createElement('span');
      lbl.className = 'bar-label';
      lbl.textContent = code;
      
      col.appendChild(bar);
      col.appendChild(lbl);
      barWrapper.appendChild(col);
    });

    chartContainer.appendChild(barWrapper);
  }

  // 6. Rules Configurator Page logic
  const rulesCardsContainer = document.getElementById('rules-cards-container');
  const btnAddRule = document.getElementById('btn-add-rule');
  
  // Custom rule modal hooks
  const ruleModal = document.getElementById('rule-modal');
  const btnCloseRuleModal = document.getElementById('btn-close-rule-modal');
  const btnRuleCancel = document.getElementById('btn-rule-modal-cancel');
  const btnRuleSave = document.getElementById('btn-rule-modal-save');
  const ruleForm = document.getElementById('rule-add-form');

  function renderRulesView() {
    rulesCardsContainer.innerHTML = '';
    const rules = rulesManager.getRules();
    
    rules.forEach(rule => {
      const card = document.createElement('div');
      card.className = 'rule-card';
      
      card.innerHTML = `
        <div class="rule-flag-code">${rule.code}</div>
        <div class="rule-meta">
          <div class="rule-country">${rule.name} (Dial Prefix: ${rule.prefix})</div>
          <div class="rule-details"><strong>Pattern:</strong> <code>${rule.pattern}</code> — ${rule.description}</div>
        </div>
        <div class="rule-actions">
          <button class="btn-icon delete" data-code="${rule.code}" title="Delete Rule">
            <i data-lucide="trash-2"></i>
          </button>
        </div>
      `;

      // Wire delete event
      card.querySelector('.delete').addEventListener('click', (e) => {
        const code = e.currentTarget.getAttribute('data-code');
        if (confirm(`Are you sure you want to delete the rule for ${code}?`)) {
          rulesManager.deleteRule(code);
          renderRulesView();
          if (appState.validationResult) runValidationAudit(); // Live revalidate
        }
      });

      rulesCardsContainer.appendChild(card);
    });
    
    lucide.createIcons();

    // Render date formats checkboxes
    const dateFormatsContainer = document.getElementById('date-formats-checkboxes');
    dateFormatsContainer.innerHTML = '';
    
    const allFormats = ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD HH:mm:ss', 'ISO8601'];
    allFormats.forEach(fmt => {
      const div = document.createElement('div');
      div.className = 'checkbox-item';
      
      const input = document.createElement('input');
      input.type = 'checkbox';
      input.id = `chk-date-${fmt.replace(/[\s\:\/]/g, '-')}`;
      input.value = fmt;
      if (appState.dateFormats.includes(fmt)) {
        input.checked = true;
      }

      input.addEventListener('change', () => {
        const checkedInputs = dateFormatsContainer.querySelectorAll('input:checked');
        appState.dateFormats = Array.from(checkedInputs).map(inp => inp.value);
        if (appState.validationResult) runValidationAudit(); // Live revalidate
      });

      const label = document.createElement('label');
      label.setAttribute('for', input.id);
      label.textContent = fmt;

      div.appendChild(input);
      div.appendChild(label);
      dateFormatsContainer.appendChild(div);
    });
  }

  // Wire Add Rule events
  btnAddRule.addEventListener('click', () => {
    ruleForm.reset();
    ruleModal.style.display = 'flex';
  });

  const closeRuleModal = () => ruleModal.style.display = 'none';
  btnCloseRuleModal.addEventListener('click', closeRuleModal);
  btnRuleCancel.addEventListener('click', closeRuleModal);

  btnRuleSave.addEventListener('click', (e) => {
    e.preventDefault();
    if (!ruleForm.checkValidity()) {
      ruleForm.reportValidity();
      return;
    }

    const newRule = {
      code: document.getElementById('rule-code').value.trim().toUpperCase(),
      name: document.getElementById('rule-name').value.trim(),
      prefix: document.getElementById('rule-prefix').value.trim(),
      pattern: document.getElementById('rule-pattern').value.trim(),
      description: document.getElementById('rule-desc').value.trim(),
      sample: document.getElementById('rule-sample').value.trim()
    };

    const success = rulesManager.addRule(newRule);
    if (!success) {
      alert(`A rule for country code ${newRule.code} already exists!`);
      return;
    }

    closeRuleModal();
    renderRulesView();
    if (appState.validationResult) runValidationAudit(); // Live revalidate
  });

  // 7. Audit Center Page (Kanban Board + Grid spreadsheet)
  const btnToggleBoard = document.getElementById('btn-toggle-board');
  const btnToggleGrid = document.getElementById('btn-toggle-grid');
  const boardView = document.getElementById('audit-board-container');
  const gridView = document.getElementById('audit-grid-container');
  const btnRevalidate = document.getElementById('btn-revalidate');
  const globalSearch = document.getElementById('global-search');

  // Search input binding
  globalSearch.addEventListener('input', () => {
    renderAuditView();
  });

  // Toggle view buttons
  btnToggleBoard.addEventListener('click', () => {
    appState.isGridView = false;
    btnToggleBoard.classList.add('active');
    btnToggleGrid.classList.remove('active');
    boardView.style.display = 'grid';
    gridView.style.display = 'none';
    renderAuditView();
  });

  btnToggleGrid.addEventListener('click', () => {
    appState.isGridView = true;
    btnToggleGrid.classList.add('active');
    btnToggleBoard.classList.remove('active');
    gridView.style.display = 'flex';
    boardView.style.display = 'none';
    renderAuditView();
  });

  btnRevalidate.addEventListener('click', () => {
    runValidationAudit();
  });

  function getFilteredRecords() {
    if (!appState.validationResult) return [];
    
    const query = globalSearch.value.trim().toLowerCase();
    if (!query) return appState.validationResult.records;

    return appState.validationResult.records.filter(r => {
      return (
        (r.data.orderId || '').toLowerCase().includes(query) ||
        (r.data.customerId || '').toLowerCase().includes(query) ||
        (r.data.customerPhone || '').toLowerCase().includes(query) ||
        (r.data.productName || '').toLowerCase().includes(query) ||
        (r.data.transactionId || '').toLowerCase().includes(query)
      );
    });
  }

  function renderAuditView() {
    if (!appState.validationResult) return;
    
    const filtered = getFilteredRecords();
    
    // Update count labels
    const totalRecords = appState.validationResult.records.length;
    document.getElementById('audit-summary-text').textContent = `${appState.validationResult.validCount} of ${totalRecords} valid`;

    if (appState.isGridView) {
      renderSpreadsheetGrid(filtered);
    } else {
      renderKanbanBoard(filtered);
    }
  }

  // A. Render Kanban Columns
  function renderKanbanBoard(records) {
    const listClean = document.getElementById('list-clean');
    const listFormat = document.getElementById('list-format');
    const listMath = document.getElementById('list-math');
    const listMissing = document.getElementById('list-missing');

    listClean.innerHTML = '';
    listFormat.innerHTML = '';
    listMath.innerHTML = '';
    listMissing.innerHTML = '';

    let cleanCount = 0;
    let formatCount = 0;
    let mathCount = 0;
    let missingCount = 0;

    records.forEach(r => {
      const card = document.createElement('div');
      card.className = 'board-card';
      
      // Keep selected state if index matches
      if (appState.selectedCardIndex === r.index) {
        card.classList.add('active-selected');
      }

      // Tags layout
      let tagHtml = '';
      if (r.category === 'clean') {
        cleanCount++;
        tagHtml += `<span class="card-tag green">Clean</span>`;
      } else if (r.category === 'format') {
        formatCount++;
        Object.entries(r.errors).forEach(([field, err]) => {
          tagHtml += `<span class="card-tag orange">${field}: ${err}</span>`;
        });
      } else if (r.category === 'math') {
        mathCount++;
        Object.entries(r.errors).forEach(([field, err]) => {
          tagHtml += `<span class="card-tag blue">${field}: ${err}</span>`;
        });
      } else if (r.category === 'missing') {
        missingCount++;
        Object.entries(r.errors).forEach(([field, err]) => {
          tagHtml += `<span class="card-tag red">Missing: ${field}</span>`;
        });
      }

      card.innerHTML = `
        <div class="board-card-header">
          <span class="card-title">${r.data.orderId || 'No Order ID'}</span>
          <span class="card-meta-date">${r.data.orderDate || 'No Date'}</span>
        </div>
        <div class="card-desc">
          <strong>Cust:</strong> ${r.data.customerId || 'N/A'} &bull; 
          <strong>Phone:</strong> ${r.data.customerPhone || 'N/A'} (${r.data.country || ''})
          <br>
          <strong>Product:</strong> ${r.data.productName || 'N/A'} (×${r.data.quantity || '0'})
        </div>
        <div class="card-tags">${tagHtml}</div>
      `;

      // Select Card event
      card.addEventListener('click', (e) => {
        // Remove selection from previous card in DOM
        document.querySelectorAll('.board-card').forEach(c => c.classList.remove('active-selected'));
        
        // Mark this card as selected in state and UI
        appState.selectedCardIndex = r.index;
        card.classList.add('active-selected');

        // Open edit modal immediately on click for quick auditing
        openEditModal(r.index);
      });

      // Distribute to columns
      if (r.category === 'clean') {
        listClean.appendChild(card);
      } else if (r.category === 'format') {
        listFormat.appendChild(card);
      } else if (r.category === 'math') {
        listMath.appendChild(card);
      } else if (r.category === 'missing') {
        listMissing.appendChild(card);
      }
    });

    // Update column headers counts
    document.getElementById('badge-clean').textContent = cleanCount;
    document.getElementById('badge-format').textContent = formatCount;
    document.getElementById('badge-math').textContent = mathCount;
    document.getElementById('badge-missing').textContent = missingCount;
  }

  // B. Render Spreadsheet Grid
  function renderSpreadsheetGrid(records) {
    const headRow = document.getElementById('grid-header-row');
    const bodyRows = document.getElementById('grid-body-rows');

    headRow.innerHTML = '';
    bodyRows.innerHTML = '';

    // Add Select headers
    const headers = [
      { key: 'index', label: '#' },
      ...window.REQUIRED_FIELDS
    ];

    headers.forEach(h => {
      const th = document.createElement('th');
      th.textContent = h.label;
      headRow.appendChild(th);
    });

    records.forEach(r => {
      const tr = document.createElement('tr');
      
      // Index column
      const tdIdx = document.createElement('td');
      tdIdx.textContent = r.index + 1;
      tdIdx.style.fontWeight = '700';
      tdIdx.style.color = 'var(--text-secondary)';
      tr.appendChild(tdIdx);

      // Value columns
      window.REQUIRED_FIELDS.forEach(f => {
        const td = document.createElement('td');
        const val = r.data[f.key] || '';
        td.textContent = val;
        
        // Color cells with errors
        if (r.errors[f.key]) {
          td.className = 'cell-error';
          td.title = r.errors[f.key];
        } else if (r.warnings[f.key]) {
          td.className = 'cell-warning';
          td.title = r.warnings[f.key];
        }

        // Inline double-click editing
        td.addEventListener('dblclick', () => {
          makeGridCellEditable(td, r.index, f.key);
        });

        tr.appendChild(td);
      });

      bodyRows.appendChild(tr);
    });
  }

  function makeGridCellEditable(td, recordIndex, fieldKey) {
    // If already editing, ignore
    if (td.querySelector('input')) return;

    const originalText = td.textContent;
    td.innerHTML = '';
    
    const input = document.createElement('input');
    input.type = 'text';
    input.className = 'cell-edit-input';
    input.value = originalText;
    
    // Save on Enter or Blur
    const saveAndClose = () => {
      const newValue = input.value.trim();
      td.textContent = newValue;
      
      // Update appState.mappedRecords
      appState.mappedRecords[recordIndex][fieldKey] = newValue;
      
      // Live revalidation of ONLY this record to update state
      const revalidatedRecord = validator.validateRecord(appState.mappedRecords[recordIndex], recordIndex);
      appState.validationResult.records[recordIndex] = revalidatedRecord;
      
      // Recompute valid counts
      recomputeValidationTotals();

      // Trigger full audit views refresh
      renderAuditView();
      updateDashboardStats();
    };

    input.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        saveAndClose();
      } else if (e.key === 'Escape') {
        td.textContent = originalText;
      }
    });

    input.addEventListener('blur', saveAndClose);

    td.appendChild(input);
    input.focus();
    input.select();
  }

  function recomputeValidationTotals() {
    let valid = 0;
    let invalid = 0;
    const summary = {};

    appState.validationResult.records.forEach(r => {
      if (r.isValid) {
        valid++;
      } else {
        invalid++;
        Object.keys(r.errors).forEach(f => {
          summary[f] = (summary[f] || 0) + 1;
        });
      }
    });

    appState.validationResult.validCount = valid;
    appState.validationResult.invalidCount = invalid;
    appState.validationResult.errorSummary = summary;

    // Refresh badge
    const auditBadge = document.getElementById('audit-badge');
    if (invalid > 0) {
      auditBadge.textContent = invalid;
      auditBadge.style.display = 'inline-block';
    } else {
      auditBadge.style.display = 'none';
    }
  }

  // 8. Card Editor Modal Dialog
  const cardModal = document.getElementById('card-modal');
  const btnCloseModal = document.getElementById('btn-close-modal');
  const btnModalCancel = document.getElementById('btn-modal-cancel');
  const btnModalSave = document.getElementById('btn-modal-save');
  const editForm = document.getElementById('modal-edit-form');
  let activeEditingRecordIndex = null;

  function openEditModal(recordIndex) {
    activeEditingRecordIndex = recordIndex;
    const r = appState.validationResult.records[recordIndex];
    
    document.getElementById('modal-order-title').textContent = `Audit Details: Order ${r.data.orderId || 'N/A'}`;
    
    // Clear and build form
    editForm.innerHTML = '';
    
    // Group fields into 2 columns for better layouts
    window.REQUIRED_FIELDS.forEach((f, idx) => {
      // Add row container for every pair
      if (idx % 2 === 0) {
        const row = document.createElement('div');
        row.className = 'form-row';
        editForm.appendChild(row);
      }
      
      const rows = editForm.querySelectorAll('.form-row');
      const activeRow = rows[rows.length - 1];
      
      const group = document.createElement('div');
      group.className = 'form-group col-6';
      
      const hasErr = !!r.errors[f.key];
      const hasWrn = !!r.warnings[f.key];
      const cls = hasErr ? 'class="has-error"' : '';
      const inputId = `form-edit-${f.key}`;
      
      group.innerHTML = `
        <label for="${inputId}">${f.required ? f.label : f.label + ' (Optional)'}</label>
        <input type="text" id="${inputId}" value="${r.data[f.key] || ''}" ${cls}>
        ${hasErr ? `<span class="form-error-msg"><i data-lucide="alert-circle" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i>${r.errors[f.key]}</span>` : ''}
        ${hasWrn ? `<span class="form-error-msg" style="color:var(--color-warning);"><i data-lucide="help-circle" style="width:12px;height:12px;display:inline-block;vertical-align:middle;margin-right:4px;"></i>${r.warnings[f.key]}</span>` : ''}
      `;
      
      activeRow.appendChild(group);
    });

    lucide.createIcons();
    cardModal.style.display = 'flex';
  }

  const closeModal = () => cardModal.style.display = 'none';
  btnCloseModal.addEventListener('click', closeModal);
  btnModalCancel.addEventListener('click', closeModal);

  btnModalSave.addEventListener('click', (e) => {
    e.preventDefault();
    if (activeEditingRecordIndex === null) return;
    
    const recordIndex = activeEditingRecordIndex;
    
    // Gather values
    window.REQUIRED_FIELDS.forEach(f => {
      const inp = document.getElementById(`form-edit-${f.key}`);
      if (inp) {
        appState.mappedRecords[recordIndex][f.key] = inp.value.trim();
      }
    });

    // Revalidate
    const revalidated = validator.validateRecord(appState.mappedRecords[recordIndex], recordIndex);
    appState.validationResult.records[recordIndex] = revalidated;
    
    recomputeValidationTotals();
    closeModal();
    renderAuditView();
    updateDashboardStats();
  });

  // 9. Export Studio logic
  const chkEnableSplit = document.getElementById('chk-enable-split');
  const chunkSizeSection = document.getElementById('chunk-size-section');
  const inputChunkSize = document.getElementById('input-chunk-size');
  const sliderChunkSize = document.getElementById('slider-chunk-size');
  const exportPrefix = document.getElementById('input-export-name');
  const splitSummaryBox = document.getElementById('split-summary-box');
  const splitSummaryTitle = document.getElementById('split-summary-title');
  const splitSummaryDesc = document.getElementById('split-summary-desc');

  // Synchronize range slider & number input
  inputChunkSize.addEventListener('input', () => {
    sliderChunkSize.value = inputChunkSize.value;
    updateSplitSummary();
  });

  sliderChunkSize.addEventListener('input', () => {
    inputChunkSize.value = sliderChunkSize.value;
    updateSplitSummary();
  });

  chkEnableSplit.addEventListener('change', () => {
    if (chkEnableSplit.checked) {
      chunkSizeSection.style.opacity = '1';
      inputChunkSize.disabled = false;
      sliderChunkSize.disabled = false;
      document.getElementById('btn-export-split').disabled = false;
    } else {
      chunkSizeSection.style.opacity = '0.4';
      inputChunkSize.disabled = true;
      sliderChunkSize.disabled = true;
      document.getElementById('btn-export-split').disabled = true;
    }
    updateSplitSummary();
  });

  function renderExportView() {
    if (!appState.validationResult) return;
    
    const res = appState.validationResult;
    const bigIndicator = document.getElementById('export-big-indicator');
    const title = document.getElementById('export-status-title');
    const subtitle = document.getElementById('export-status-subtitle');

    if (res.invalidCount > 0) {
      bigIndicator.className = 'status-indicator-big red';
      bigIndicator.innerHTML = '<i data-lucide="alert-triangle"></i>';
      title.textContent = 'Errors Remain';
      subtitle.textContent = `${res.invalidCount} rows require correction before final splitting.`;
    } else {
      bigIndicator.className = 'status-indicator-big green';
      bigIndicator.innerHTML = '<i data-lucide="check-circle2"></i>';
      title.textContent = 'Audit Clean';
      subtitle.textContent = `All ${res.validCount} records have passed validation checks!`;
    }
    
    lucide.createIcons();
    updateSplitSummary();
  }

  function updateSplitSummary() {
    if (!appState.validationResult) return;
    
    const validCount = appState.validationResult.records.filter(r => r.isValid).length;
    const isSplitting = chkEnableSplit.checked;
    
    if (!isSplitting) {
      splitSummaryTitle.textContent = 'Chunking Disabled';
      splitSummaryDesc.textContent = `Exporting all ${validCount} clean rows in a single file.`;
      return;
    }

    const size = parseInt(inputChunkSize.value, 10) || 5;
    const parts = Math.ceil(validCount / size);
    
    if (validCount === 0) {
      splitSummaryTitle.textContent = 'No Clean Records';
      splitSummaryDesc.textContent = 'Import a dataset to preview splitting configuration.';
    } else {
      splitSummaryTitle.textContent = `${parts} Output File${parts === 1 ? '' : 's'} Proposed`;
      splitSummaryDesc.textContent = `Splitting ${validCount} valid rows into chunks of max ${size} rows.`;
    }
  }

  // Export buttons
  document.getElementById('btn-export-cleaned').addEventListener('click', () => {
    if (!appState.validationResult) return;
    const prefix = exportPrefix.value.trim() || 'zeno_export';
    exporter.exportCleanedCSV(appState.validationResult.records, `${prefix}_cleaned.csv`);
  });

  document.getElementById('btn-export-annotated').addEventListener('click', () => {
    if (!appState.validationResult) return;
    const prefix = exportPrefix.value.trim() || 'zeno_export';
    exporter.exportAuditedCSV(appState.validationResult.records, `${prefix}_audit_ledger.csv`);
  });

  document.getElementById('btn-export-split').addEventListener('click', async () => {
    if (!appState.validationResult) return;
    const prefix = exportPrefix.value.trim() || 'zeno_export';
    const size = parseInt(inputChunkSize.value, 10) || 5;
    
    const loadingBtn = document.getElementById('btn-export-split');
    const originalText = loadingBtn.innerHTML;
    loadingBtn.disabled = true;
    loadingBtn.innerHTML = '<i data-lucide="loader" class="animate-spin"></i> Zipping chunks...';
    lucide.createIcons();

    await exporter.exportSplitChunksZIP(appState.validationResult.records, size, prefix);
    
    loadingBtn.disabled = false;
    loadingBtn.innerHTML = originalText;
    lucide.createIcons();
  });
});
