const fs = require('fs');
const path = require('path');

// Base configuration
const standardHeaders = [
    "Order ID", "Customer ID", "Customer Phone", "Destination Country", 
    "Product SKU", "Quantity Ordered", "Unit Price USD", "Total Cost", 
    "Order Date", "Payment Mode"
];

const unmappedHeaders = [
    "txn_reference", "cust_no", "mobile_number", "delivery_nation", 
    "item_code", "units_sold", "rate_per_unit", "amount_paid", 
    "date_of_purchase", "method_of_payment"
];

const countries = [
    { name: "Singapore", code: "65", phonePrefix: "+65 ", length: 8, startDigit: ["8", "9"] },
    { name: "India", code: "91", phonePrefix: "+91 ", length: 10, startDigit: ["6", "7", "8", "9"] },
    { name: "United States", code: "1", phonePrefix: "+1 ", length: 10, startDigit: ["2", "3", "4", "5", "6", "7", "8", "9"] },
    { name: "United Kingdom", code: "44", phonePrefix: "+44 ", length: 10, startDigit: ["7"] },
    { name: "Malaysia", code: "60", phonePrefix: "+60 ", length: 9, startDigit: ["1"] }
];

const skus = ["SKU-990", "SKU-312", "SKU-440", "SKU-811", "SKU-102", "SKU-204"];
const paymentModes = ["Credit Card", "Debit Card", "PayPal", "UPI", "Stripe", "Cash", "Apple Pay", "Google Pay"];
const badPaymentModes = ["Bitcoin", "Ethereum", "Dogecoin", "Gold Bar", "IOU Ticket"];

// Helper to generate a random element
const pickRandom = (arr) => arr[Math.floor(Math.random() * arr.length)];

// Generate a valid phone number for a country
function generateValidPhone(country) {
    const start = pickRandom(country.startDigit);
    let digits = start;
    for (let i = 1; i < country.length; i++) {
        digits += Math.floor(Math.random() * 10);
    }
    // Include variation in spacing/format that parser should clean up
    const formats = [
        `${country.phonePrefix}${digits}`,
        `${country.phonePrefix}${digits.substring(0, 4)}-${digits.substring(4)}`,
        `+${country.code} (${digits.substring(0, 3)}) ${digits.substring(3)}`
    ];
    return pickRandom(formats);
}

// Convert row array to CSV formatted line
function toCSVLine(row) {
    return row.map(cell => {
        const valStr = cell !== null && cell !== undefined ? String(cell) : "";
        if (valStr.includes(",") || valStr.includes(" ") || valStr.includes("\"") || valStr.includes("\n")) {
            return `"${valStr.replace(/"/g, '""')}"`;
        }
        return valStr;
    }).join(",");
}

// 1. GENERATE CLEAN TRANSACTIONS (100% VALID)
function generateCleanDataset() {
    const rows = [standardHeaders.join(",")];
    for (let i = 1; i <= 150; i++) {
        const orderId = `TX-CLEAN-${1000 + i}`;
        const custId = `CUST-${2000 + i}`;
        const country = pickRandom(countries);
        const phone = generateValidPhone(country);
        const sku = pickRandom(skus);
        const qty = Math.floor(Math.random() * 5) + 1;
        const price = (15.00 + Math.random() * 85.00).toFixed(2);
        const total = (qty * parseFloat(price)).toFixed(2);
        
        // Random date within June 2026
        const day = String(Math.floor(Math.random() * 15) + 1).padStart(2, '0');
        const date = `2026-06-${day}`;
        
        const pay = pickRandom(paymentModes);
        
        rows.push(toCSVLine([orderId, custId, phone, country.name, sku, qty, price, total, date, pay]));
    }
    return rows.join("\n");
}

// 2. GENERATE HEAVY ERRORS TRANSACTIONS (100% ERROR-PRONE)
function generateHeavyErrorsDataset() {
    const rows = [standardHeaders.join(",")];
    
    // Type 1: Missing Required fields
    rows.push(toCSVLine(["TX-ERR-1001", "CUST-3001", "", "Singapore", "SKU-990", "1", "10.00", "10.00", "2026-06-01", "Credit Card"])); // Missing Phone
    rows.push(toCSVLine(["TX-ERR-1002", "CUST-3002", "+65 91234567", "Singapore", "SKU-990", "", "10.00", "10.00", "2026-06-01", "Credit Card"])); // Missing Qty
    rows.push(toCSVLine(["TX-ERR-1003", "", "+65 91234567", "Singapore", "SKU-990", "2", "", "20.00", "2026-06-01", "Credit Card"])); // Missing Price & Customer ID
    
    // Type 2: Phone Format Errors
    rows.push(toCSVLine(["TX-ERR-1004", "CUST-3004", "12345678", "Singapore", "SKU-312", "1", "15.00", "15.00", "2026-06-01", "PayPal"])); // Missing dial code prefix
    rows.push(toCSVLine(["TX-ERR-1005", "CUST-3005", "+91 12345", "India", "SKU-312", "1", "15.00", "15.00", "2026-06-01", "PayPal"])); // Phone too short
    rows.push(toCSVLine(["TX-ERR-1006", "CUST-3006", "+1 123456789012", "United States", "SKU-312", "1", "15.00", "15.00", "2026-06-01", "PayPal"])); // Phone too long
    
    // Type 3: Date Validation Errors
    rows.push(toCSVLine(["TX-ERR-1007", "CUST-3007", "+65 91234567", "Singapore", "SKU-440", "2", "20.00", "40.00", "2026-02-30", "UPI"])); // Invalid Date (Feb 30th)
    rows.push(toCSVLine(["TX-ERR-1008", "CUST-3008", "+65 91234567", "Singapore", "SKU-440", "2", "20.00", "40.00", "2026/06/15", "UPI"])); // Wrong date separator format
    rows.push(toCSVLine(["TX-ERR-1009", "CUST-3009", "+65 91234567", "Singapore", "SKU-440", "2", "20.00", "40.00", "2029-12-31", "UPI"])); // Future Date
    
    // Type 4: Numeric & Calculation Mismatch Errors
    rows.push(toCSVLine(["TX-ERR-1010", "CUST-3010", "+65 91234567", "Singapore", "SKU-811", "0", "100.00", "0.00", "2026-06-02", "Stripe"])); // Qty is 0
    rows.push(toCSVLine(["TX-ERR-1011", "CUST-3011", "+65 91234567", "Singapore", "SKU-811", "3", "-10.00", "-30.00", "2026-06-02", "Stripe"])); // Price is negative
    rows.push(toCSVLine(["TX-ERR-1012", "CUST-3012", "+65 91234567", "Singapore", "SKU-811", "3", "12.50", "50.00", "2026-06-02", "Stripe"])); // Math mismatch (3 * 12.5 = 37.5, not 50.0)
    
    // Type 5: Payment Mode & ID Validation Errors
    rows.push(toCSVLine(["TX-ERR-1013", "CUST-3013", "+65 91234567", "Singapore", "SKU-990", "1", "30.00", "30.00", "2026-06-03", pickRandom(badPaymentModes)])); // Invalid Payment Mode
    rows.push(toCSVLine(["TX#ERR#1014", "CUST-3014", "+65 91234567", "Singapore", "SKU-990", "1", "30.00", "30.00", "2026-06-03", "Credit Card"])); // Invalid TxID formatting
    
    return rows.join("\n");
}

// 3. GENERATE UNMAPPED HEADERS DATASET
function generateUnmappedHeadersDataset() {
    const rows = [unmappedHeaders.join(",")];
    for (let i = 1; i <= 50; i++) {
        const orderId = `TX-MAP-${100 + i}`;
        const custId = `CUST-${500 + i}`;
        const country = pickRandom(countries);
        const phone = generateValidPhone(country);
        const sku = pickRandom(skus);
        const qty = Math.floor(Math.random() * 4) + 1;
        const price = (10.00 + Math.random() * 40.00).toFixed(2);
        const total = (qty * parseFloat(price)).toFixed(2);
        
        const day = String(Math.floor(Math.random() * 15) + 1).padStart(2, '0');
        const date = `2026-06-${day}`;
        
        const pay = pickRandom(paymentModes);
        
        rows.push(toCSVLine([orderId, custId, phone, country.name, sku, qty, price, total, date, pay]));
    }
    return rows.join("\n");
}

// 4. GENERATE LARGE DATASET (5000+ ROWS FOR PERFORMANCE AND SPLITTING)
function generateLargeDataset() {
    const rows = [standardHeaders.join(",")];
    
    // We will generate 5,250 records. Mostly valid, but with about 5% random errors sprinkled in.
    for (let i = 1; i <= 5250; i++) {
        const orderId = `TX-PERF-${10000 + i}`;
        const custId = `CUST-${20000 + i}`;
        const country = pickRandom(countries);
        
        // Sprinkle 5% errors
        const isErrorRow = Math.random() < 0.05;
        let phone = generateValidPhone(country);
        let qty = Math.floor(Math.random() * 10) + 1;
        let price = (5.00 + Math.random() * 95.00).toFixed(2);
        let total = (qty * parseFloat(price)).toFixed(2);
        let date = `2026-06-${String(Math.floor(Math.random() * 15) + 1).padStart(2, '0')}`;
        let pay = pickRandom(paymentModes);
        
        if (isErrorRow) {
            const errorType = Math.floor(Math.random() * 5);
            switch (errorType) {
                case 0:
                    phone = "invalid-phone-format"; // Bad phone format
                    break;
                case 1:
                    qty = ""; // Missing quantity
                    break;
                case 2:
                    total = (parseFloat(total) + 10.00).toFixed(2); // Arithmetic mismatch
                    break;
                case 3:
                    date = "2026-02-31"; // Non-existent date
                    break;
                case 4:
                    pay = "Bitcoin"; // Invalid payment mode
                    break;
            }
        }
        
        rows.push(toCSVLine([orderId, custId, phone, country.name, sku = pickRandom(skus), qty, price, total, date, pay]));
    }
    return rows.join("\n");
}

// Write the files
const outputDir = 'd:\\Xeno';

console.log("Generating sample files...");

fs.writeFileSync(path.join(outputDir, 'clean_transactions.csv'), generateCleanDataset(), 'utf-8');
console.log("- Created clean_transactions.csv");

fs.writeFileSync(path.join(outputDir, 'heavy_errors_transactions.csv'), generateHeavyErrorsDataset(), 'utf-8');
console.log("- Created heavy_errors_transactions.csv");

fs.writeFileSync(path.join(outputDir, 'unmapped_headers_transactions.csv'), generateUnmappedHeadersDataset(), 'utf-8');
console.log("- Created unmapped_headers_transactions.csv");

fs.writeFileSync(path.join(outputDir, 'large_dataset_transactions.csv'), generateLargeDataset(), 'utf-8');
console.log("- Created large_dataset_transactions.csv");

console.log("All sample files generated successfully!");
