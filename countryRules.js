// Preconfigured phone validation rules by country
const DEFAULT_COUNTRY_RULES = [
  {
    code: 'SG',
    name: 'Singapore',
    prefix: '+65',
    pattern: '^[89]\\d{7}$',
    description: '8 digits starting with 8 or 9',
    sample: '81234567'
  },
  {
    code: 'IN',
    name: 'India',
    prefix: '+91',
    pattern: '^[6-9]\\d{9}$',
    description: '10 digits starting with 6, 7, 8, or 9',
    sample: '9876543210'
  },
  {
    code: 'US',
    name: 'United States / Canada',
    prefix: '+1',
    pattern: '^\\d{10}$',
    description: '10 digits (digits only, e.g., 2025550143)',
    sample: '2025550143'
  },
  {
    code: 'UK',
    name: 'United Kingdom',
    prefix: '+44',
    pattern: '^7\\d{9}$',
    description: '10 digits starting with 7 (mobile)',
    sample: '7123456789'
  },
  {
    code: 'AU',
    name: 'Australia',
    prefix: '+61',
    pattern: '^4\\d{8}$',
    description: '9 digits starting with 4 (mobile)',
    sample: '412345678'
  },
  {
    code: 'DE',
    name: 'Germany',
    prefix: '+49',
    pattern: '^1[567]\\d{8,9}$',
    description: '10-11 digits starting with 15, 16, or 17 (mobile)',
    sample: '15123456789'
  }
];

// Helper class for Country Validation Rules
class CountryRulesManager {
  constructor() {
    this.rules = [...DEFAULT_COUNTRY_RULES];
  }

  getRules() {
    return this.rules;
  }

  getRule(code) {
    return this.rules.find(r => r.code === code.toUpperCase());
  }

  updateRule(code, newRule) {
    const idx = this.rules.findIndex(r => r.code === code.toUpperCase());
    if (idx !== -1) {
      this.rules[idx] = { ...this.rules[idx], ...newRule };
      return true;
    }
    return false;
  }

  addRule(rule) {
    if (this.getRule(rule.code)) {
      return false; // Already exists
    }
    this.rules.push(rule);
    return true;
  }

  deleteRule(code) {
    const idx = this.rules.findIndex(r => r.code === code.toUpperCase());
    if (idx !== -1) {
      this.rules.splice(idx, 1);
      return true;
    }
    return false;
  }

  validatePhone(phone, countryCode) {
    const rule = this.getRule(countryCode);
    if (!rule) {
      // If no rule exists, just check if it's digit-like
      return /^\+?\d{8,15}$/.test(phone);
    }
    // Clean phone number of spaces, hyphens, parentheses, and the prefix if present
    let cleanPhone = phone.replace(/[\s\-\(\)\+]/g, '');
    
    // If phone starts with the prefix digits, strip it for internal validation
    const cleanPrefix = rule.prefix.replace('+', '');
    if (cleanPhone.startsWith(cleanPrefix)) {
      cleanPhone = cleanPhone.substring(cleanPrefix.length);
    }
    
    // Also handle leading zero for domestic UK/AU numbers (e.g. 07123 -> 7123)
    if (cleanPhone.startsWith('0') && (countryCode === 'UK' || countryCode === 'AU')) {
      cleanPhone = cleanPhone.substring(1);
    }

    const regex = new RegExp(rule.pattern);
    return regex.test(cleanPhone);
  }
}

// Export for ES Modules usage or browser global fallback
if (typeof module !== 'undefined' && module.exports) {
  module.exports = { CountryRulesManager, DEFAULT_COUNTRY_RULES };
} else {
  window.CountryRulesManager = CountryRulesManager;
}
