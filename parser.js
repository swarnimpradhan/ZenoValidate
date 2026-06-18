// Required schema fields and their synonyms for auto-mapping
const REQUIRED_FIELDS = [
  { key: 'transactionId', label: 'Transaction ID', synonyms: ['transactionid', 'transaction id', 'transaction_id', 'txid', 'tx_id', 'payment_id', 'reference_no'], required: true },
  { key: 'customerPhone', label: 'Phone Number', synonyms: ['customerphone', 'customer phone', 'customer_phone', 'phone', 'telephone', 'mobile', 'contact', 'ph_no', 'phone_number'], required: true },
  { key: 'productId', label: 'Product SKU', synonyms: ['productid', 'product id', 'product_id', 'item_id', 'itemid', 'sku'], required: true },
  { key: 'quantity', label: 'Quantity', synonyms: ['quantity', 'qty', 'units', 'number_of_items'], required: true },
  { key: 'price', label: 'Unit Price', synonyms: ['price', 'unit_price', 'unitprice', 'cost', 'rate'], required: true },
  { key: 'transactionAmount', label: 'Total Amount', synonyms: ['transactionamount', 'transaction amount', 'transaction_amount', 'amount', 'total', 'total_amount', 'paid'], required: true },
  { key: 'orderDate', label: 'Date', synonyms: ['orderdate', 'order date', 'order_date', 'date', 'created_at', 'timestamp', 'txn_date'], required: true },
  { key: 'paymentMode', label: 'Payment Mode', synonyms: ['paymentmode', 'payment mode', 'payment_mode', 'paymentmethod', 'payment method', 'payment_method', 'mode'], required: true },
  
  // Optional fields
  { key: 'orderId', label: 'Order ID', synonyms: ['orderid', 'order id', 'order_id', 'id_order', 'order_no', 'orderno', 'reference'], required: false },
  { key: 'customerId', label: 'Customer ID', synonyms: ['customerid', 'customer id', 'customer_id', 'custid', 'user_id', 'userid'], required: false },
  { key: 'country', label: 'Country', synonyms: ['country', 'countrycode', 'country_code', 'country_name', 'nation', 'region'], required: false },
  { key: 'productName', label: 'Product Name', synonyms: ['productname', 'product name', 'product_name', 'item_name', 'item', 'title'], required: false },
  { key: 'category', label: 'Category', synonyms: ['category', 'product_category', 'prod_category', 'department', 'dept', 'type'], required: false },
  { key: 'paymentStatus', label: 'Payment Status', synonyms: ['paymentstatus', 'payment status', 'payment_status', 'status', 'state', 'tx_status'], required: false }
];

class CSVDataMapper {
  constructor() {
    this.rawHeaders = [];
    this.rawRows = [];
    this.mappings = {}; // Maps required schema keys to raw header indexes/names
  }

  // Parse raw text or File object using PapaParse (loaded via window.Papa)
  parseCSV(fileOrText, options = {}) {
    return new Promise((resolve, reject) => {
      const config = {
        header: true,
        skipEmptyLines: true,
        dynamicTyping: false,
        complete: (results) => {
          this.rawHeaders = results.meta.fields || [];
          this.rawRows = results.data;
          this.autoMap();
          resolve({
            headers: this.rawHeaders,
            rowsCount: this.rawRows.length,
            suggestedMappings: this.mappings
          });
        },
        error: (error) => {
          reject(error);
        },
        ...options
      };

      if (typeof fileOrText === 'string') {
        window.Papa.parse(fileOrText, config);
      } else {
        window.Papa.parse(fileOrText, config);
      }
    });
  }

  // Perform automatic field mapping using synonyms
  autoMap() {
    this.mappings = {};
    REQUIRED_FIELDS.forEach(field => {
      // Find a matching raw header
      const match = this.rawHeaders.find(header => {
        const normalizedHeader = header.toLowerCase().trim().replace(/[\s_\-]/g, '');
        return field.synonyms.some(syn => {
          const normalizedSyn = syn.toLowerCase().trim().replace(/[\s_\-]/g, '');
          // For short synonyms, require exact match or suffix conditions (endsWith)
          // to avoid false positives (e.g., 'count' matching 'country')
          if (normalizedSyn.length <= 5) {
            return normalizedHeader === normalizedSyn || 
                   normalizedHeader.endsWith(normalizedSyn);
          }
          return normalizedHeader === normalizedSyn || normalizedHeader.includes(normalizedSyn) || normalizedSyn.includes(normalizedHeader);
        });
      });
      
      if (match) {
        this.mappings[field.key] = match;
      } else {
        this.mappings[field.key] = ''; // No auto-match
      }
    });
  }

  setMapping(fieldKey, rawHeader) {
    if (REQUIRED_FIELDS.some(f => f.key === fieldKey)) {
      this.mappings[fieldKey] = rawHeader;
      return true;
    }
    return false;
  }

  getMappings() {
    return this.mappings;
  }

  // Map the raw rows to standard records based on current mappings
  getMappedRecords() {
    return this.rawRows.map(row => {
      const mappedRecord = {};
      REQUIRED_FIELDS.forEach(field => {
        const rawCol = this.mappings[field.key];
        // If mapped, grab the value, otherwise return empty string
        mappedRecord[field.key] = rawCol ? String(row[rawCol] || '').trim() : '';
      });
      return mappedRecord;
    });
  }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CSVDataMapper, REQUIRED_FIELDS };
} else {
  window.CSVDataMapper = CSVDataMapper;
  window.REQUIRED_FIELDS = REQUIRED_FIELDS;
}
