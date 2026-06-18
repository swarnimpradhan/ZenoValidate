// Date validation helper function
function isValidDate(dateStr, format) {
  if (!dateStr) return false;
  dateStr = dateStr.trim();
  
  // Format regexes
  const regexes = {
    'YYYY-MM-DD': /^\d{4}-\d{2}-\d{2}$/,
    'DD/MM/YYYY': /^\d{2}\/\d{2}\/\d{4}$/,
    'MM/DD/YYYY': /^\d{2}\/\d{2}\/\d{4}$/,
    'YYYY-MM-DD HH:mm:ss': /^\d{4}-\d{2}-\d{2} \d{2}:\d{2}:\d{2}$/,
    'ISO8601': /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:?\d{2})$/
  };

  const regex = regexes[format];
  if (!regex || !regex.test(dateStr)) {
    return false;
  }

  // Value checks
  let year, month, day;
  if (format === 'YYYY-MM-DD' || format === 'YYYY-MM-DD HH:mm:ss') {
    const parts = dateStr.split(' ')[0].split('-');
    year = parseInt(parts[0], 10);
    month = parseInt(parts[1], 10) - 1;
    day = parseInt(parts[2], 10);
  } else if (format === 'DD/MM/YYYY') {
    const parts = dateStr.split('/');
    year = parseInt(parts[2], 10);
    month = parseInt(parts[1], 10) - 1;
    day = parseInt(parts[0], 10);
  } else if (format === 'MM/DD/YYYY') {
    const parts = dateStr.split('/');
    year = parseInt(parts[2], 10);
    month = parseInt(parts[0], 10) - 1;
    day = parseInt(parts[1], 10);
  } else if (format === 'ISO8601') {
    const d = new Date(dateStr);
    return !isNaN(d.getTime());
  }

  const parsedDate = new Date(year, month, day);
  return (
    parsedDate.getFullYear() === year &&
    parsedDate.getMonth() === month &&
    parsedDate.getDate() === day
  );
}

class TransactionValidator {
  constructor(rulesManager) {
    this.rulesManager = rulesManager;
    
    // Allowed values for payment details
    this.validPaymentModes = ['Credit Card', 'Debit Card', 'UPI', 'Paypal', 'Net Banking', 'Cash', 'Bank Transfer'];
    this.validPaymentStatuses = ['Success', 'Pending', 'Failed'];
    
    // Configurable validation options
    this.options = {
      allowedDateFormats: ['YYYY-MM-DD', 'DD/MM/YYYY', 'MM/DD/YYYY', 'YYYY-MM-DD HH:mm:ss', 'ISO8601'],
      validateCalculatedAmount: true, // Check if price * quantity matches amount
    };
  }

  setAllowedDateFormats(formats) {
    this.options.allowedDateFormats = formats;
  }

  setPaymentModes(modes) {
    this.validPaymentModes = modes;
  }

  validateRecord(record, index) {
    const errors = {};
    const warnings = {};
    let missingRequired = false;

    // 8 Required Fields
    const requiredKeys = ['transactionId', 'customerPhone', 'productId', 'quantity', 'price', 'transactionAmount', 'orderDate', 'paymentMode'];
    
    // 1. Missing Fields Check
    requiredKeys.forEach(key => {
      const val = record[key];
      if (val === undefined || val === null || String(val).trim() === '') {
        errors[key] = `${REQUIRED_FIELDS.find(f => f.key === key).label} is required`;
        missingRequired = true;
      }
    });

    // 2. Date Format Validation (if Date is present)
    if (!errors.orderDate && record.orderDate) {
      let isAnyFormatValid = false;
      for (const format of this.options.allowedDateFormats) {
        if (isValidDate(record.orderDate, format)) {
          isAnyFormatValid = true;
          break;
        }
      }
      if (!isAnyFormatValid) {
        errors.orderDate = `Date format mismatch (${this.options.allowedDateFormats.join(', ')})`;
      }
    }

    // 3. Customer Phone Validation (if Phone Number is present)
    if (!errors.customerPhone && record.customerPhone) {
      const rawCountry = record.country || '';
      let countryCode = rawCountry.trim().toUpperCase();
      
      // Attempt conversion if full country name was passed
      if (countryCode && countryCode.length !== 2) {
        const matchedRule = this.rulesManager.getRules().find(r => r.name.toLowerCase() === countryCode.toLowerCase());
        if (matchedRule) {
          countryCode = matchedRule.code;
        }
      }

      // If country is not specified, try to infer it from phone prefix
      if (!countryCode) {
        const phoneVal = record.customerPhone.trim();
        const matchedRule = this.rulesManager.getRules().find(r => phoneVal.startsWith(r.prefix));
        if (matchedRule) {
          countryCode = matchedRule.code;
        }
      }

      if (countryCode && countryCode.length === 2) {
        const isPhoneValid = this.rulesManager.validatePhone(record.customerPhone, countryCode);
        if (!isPhoneValid) {
          const rule = this.rulesManager.getRule(countryCode);
          const desc = rule ? rule.description : 'valid format';
          errors.customerPhone = `Phone format mismatch for ${countryCode} (Expected: ${desc})`;
        }
      } else {
        // Fallback validation if country is unmapped/unknown
        const generalPhoneRegex = /^\+?\d{7,15}$/;
        if (!generalPhoneRegex.test(record.customerPhone.trim())) {
          errors.customerPhone = 'Invalid phone number format';
        }
      }
    }

    // 4. Numeric fields parsing & sanity checks
    let parsedPrice = NaN;
    if (!errors.price && record.price) {
      parsedPrice = parseFloat(record.price.replace(/[^\d\.\-]/g, ''));
      if (isNaN(parsedPrice)) {
        errors.price = 'Unit Price must be a valid number';
      } else if (parsedPrice <= 0) {
        errors.price = 'Unit Price must be greater than zero';
      }
    }

    let parsedQuantity = NaN;
    if (!errors.quantity && record.quantity) {
      parsedQuantity = parseInt(record.quantity, 10);
      if (isNaN(parsedQuantity) || String(parsedQuantity) !== record.quantity.trim()) {
        errors.quantity = 'Quantity must be a valid integer';
      } else if (parsedQuantity <= 0) {
        errors.quantity = 'Quantity must be greater than zero';
      }
    }

    let parsedAmount = NaN;
    if (!errors.transactionAmount && record.transactionAmount) {
      parsedAmount = parseFloat(record.transactionAmount.replace(/[^\d\.\-]/g, ''));
      if (isNaN(parsedAmount)) {
        errors.transactionAmount = 'Total Amount must be a valid number';
      } else if (parsedAmount <= 0) {
        errors.transactionAmount = 'Total Amount must be greater than zero';
      }
    }

    // 5. Payment Mode Validation
    if (!errors.paymentMode && record.paymentMode) {
      const mode = record.paymentMode.trim();
      const isValidMode = this.validPaymentModes.some(m => m.toLowerCase() === mode.toLowerCase());
      if (!isValidMode) {
        errors.paymentMode = `Unsupported Payment Mode (Allowed: ${this.validPaymentModes.join(', ')})`;
      }
    }

    // 6. Arithmetic Cross-Field Checks (Tolerance of $0.05)
    let mathMismatch = false;
    if (!errors.price && !errors.quantity && !errors.transactionAmount) {
      const expectedTotal = parsedPrice * parsedQuantity;
      if (Math.abs(expectedTotal - parsedAmount) > 0.05) {
        errors.transactionAmount = `Calculated total (${parsedPrice} * ${parsedQuantity} = ${expectedTotal.toFixed(2)}) != Total Amount (${parsedAmount.toFixed(2)})`;
        mathMismatch = true;
      }
    }

    // 7. Categorize the Row
    let category = 'clean';
    if (missingRequired) {
      category = 'missing';
    } else if (mathMismatch) {
      category = 'math';
    } else if (Object.keys(errors).length > 0) {
      category = 'format';
    }

    return {
      index,
      data: { ...record },
      errors,
      warnings, // Keep warnings object present for backward compatibility
      category,
      isValid: category === 'clean'
    };
  }

  validateDataset(records) {
    const results = [];
    let validCount = 0;
    let invalidCount = 0;
    const errorSummary = {};

    records.forEach((record, index) => {
      const result = this.validateRecord(record, index);
      if (result.isValid) {
        validCount++;
      } else {
        invalidCount++;
        // Aggregate error counts
        Object.keys(result.errors).forEach(field => {
          errorSummary[field] = (errorSummary[field] || 0) + 1;
        });
      }
      results.push(result);
    });

    return {
      total: records.length,
      validCount,
      invalidCount,
      errorSummary,
      records: results
    };
  }
}

// Export
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { TransactionValidator };
} else {
  window.TransactionValidator = TransactionValidator;
}
