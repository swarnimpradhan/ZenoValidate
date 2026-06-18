// Helper to convert arrays of objects back to CSV formatted string
function jsonToCSV(records, fields) {
  if (!records || !records.length) return '';
  
  // Header row
  const headers = fields.map(f => f.label);
  const headerRow = headers.map(h => escapeCSVValue(h)).join(',');
  
  // Data rows
  const rows = records.map(record => {
    return fields.map(field => {
      // Access values (either directly or from record.data)
      const val = record.data ? record.data[field.key] : record[field.key];
      return escapeCSVValue(val || '');
    }).join(',');
  });

  return [headerRow, ...rows].join('\n');
}

// Escape commas and double-quotes in CSV values
function escapeCSVValue(val) {
  let str = String(val);
  if (str.includes(',') || str.includes('"') || str.includes('\n') || str.includes('\r')) {
    str = str.replace(/"/g, '""');
    return `"${str}"`;
  }
  return str;
}

class TransactionExporter {
  constructor() {
    this.fields = window.REQUIRED_FIELDS || [];
  }

  // Set standard fields
  setFields(fields) {
    this.fields = fields;
  }

  // Trigger individual download in browser
  downloadFile(content, fileName, mimeType = 'text/csv;charset=utf-8;') {
    const blob = new Blob([content], { type: mimeType });
    const link = document.createElement('a');
    if (link.download !== undefined) {
      const url = URL.createObjectURL(blob);
      link.setAttribute('href', url);
      link.setAttribute('download', fileName);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      
      // Defer DOM anchor removal to 1s to allow Chrome to read filenames.
      setTimeout(() => {
        document.body.removeChild(link);
      }, 1000);

      // Defer Object URL revocation to 40s to prevent asynchronous download termination.
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 40000);
    }
  }

  // Export full valid/cleaned dataset (clean category only)
  exportCleanedCSV(records, fileName = 'cleaned_transactions.csv') {
    const cleanRecords = records.filter(r => r.category === 'clean');
    const csvContent = jsonToCSV(cleanRecords, this.fields);
    this.downloadFile(csvContent, fileName);
  }

  // Export error log (format, math, and missing categories only)
  exportAuditedCSV(records, fileName = 'error_log_transactions.csv') {
    const auditFields = [
      ...this.fields,
      { key: 'categoryField', label: 'Category' },
      { key: 'errorDetailsField', label: 'Audit Failure Reasons' }
    ];

    const errorRecords = records.filter(r => r.category !== 'clean');

    const annotatedRecords = errorRecords.map(r => {
      const errStr = Object.values(r.errors).join('; ');
      return {
        ...r.data,
        categoryField: r.category.toUpperCase(),
        errorDetailsField: errStr || 'None'
      };
    });

    const csvContent = jsonToCSV(annotatedRecords, auditFields);
    this.downloadFile(csvContent, fileName);
  }

  // Split records into chunks and download as a ZIP file
  async exportSplitChunksZIP(records, chunkSize, baseName = 'transactions_split') {
    // Split only clean records
    const cleanRecords = records.filter(r => r.category === 'clean');
    
    if (cleanRecords.length === 0) {
      alert('No clean records to export!');
      return false;
    }

    const totalRecords = cleanRecords.length;
    const chunkCount = Math.ceil(totalRecords / chunkSize);
    
    if (!window.JSZip) {
      alert('JSZip library is not loaded. Falling back to individual file downloads.');
      for (let i = 0; i < chunkCount; i++) {
        const start = i * chunkSize;
        const end = Math.min(start + chunkSize, totalRecords);
        const chunk = cleanRecords.slice(start, end);
        const csvContent = jsonToCSV(chunk, this.fields);
        this.downloadFile(csvContent, `${baseName}_part_${i + 1}.csv`);
      }
      return true;
    }

    const zip = new window.JSZip();
    for (let i = 0; i < chunkCount; i++) {
      const start = i * chunkSize;
      const end = Math.min(start + chunkSize, totalRecords);
      const chunk = cleanRecords.slice(start, end);
      const csvContent = jsonToCSV(chunk, this.fields);
      zip.file(`${baseName}_part_${i + 1}.csv`, csvContent);
    }

    // Add processing manifest inside zip
    const manifest = {
      exportTimestamp: new Date().toISOString(),
      leadAuditor: "Swarnim Pradhan",
      totalCleanRecords: totalRecords,
      chunkSize: chunkSize,
      totalChunks: chunkCount,
      files: Array.from({ length: chunkCount }, (_, i) => `${baseName}_part_${i + 1}.csv`)
    };
    zip.file("manifest.json", JSON.stringify(manifest, null, 2));

    try {
      const content = await zip.generateAsync({ type: 'blob' });
      const link = document.createElement('a');
      const url = URL.createObjectURL(content);
      link.setAttribute('href', url);
      link.setAttribute('download', `${baseName}.zip`);
      link.style.visibility = 'hidden';
      document.body.appendChild(link);
      link.click();
      
      // Defer DOM anchor removal to 1s to allow Chrome to read filenames.
      setTimeout(() => {
        document.body.removeChild(link);
      }, 1000);

      // Defer Object URL revocation to 40s to prevent asynchronous download termination.
      setTimeout(() => {
        URL.revokeObjectURL(url);
      }, 40000);
      return true;
    } catch (err) {
      console.error('Failed to generate ZIP archive', err);
      return false;
    }
  }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TransactionExporter };
} else {
  window.TransactionExporter = TransactionExporter;
}
