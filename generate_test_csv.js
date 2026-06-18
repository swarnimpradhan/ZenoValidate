const fs = require('fs');

const headers = [
    "Order ID", "Customer ID", "Customer Phone", "Destination Country", 
    "Product SKU", "Quantity Ordered", "Unit Price USD", "Total Cost", 
    "Order Date", "Payment Mode"
];

const mockRows = [
    // 1. Valid Singapore
    ["TX-9001", "CUST-001", "+65 91234567", "Singapore", "SKU-990", "2", "25.00", "50.00", "2026-06-01", "Credit Card"],
    // 2. Invalid Singapore Phone (too short)
    ["TX-9002", "CUST-002", "+65 12345", "Singapore", "SKU-312", "1", "12.50", "12.50", "2026-06-01", "PayPal"],
    // 3. Valid India
    ["TX-9003", "CUST-003", "+91 9876543210", "India", "SKU-440", "5", "10.00", "50.00", "2026-06-02", "UPI"],
    // 4. Invalid Price calculation
    ["TX-9004", "CUST-004", "+91 8876543210", "India", "SKU-102", "3", "20.00", "55.00", "2026-06-02", "Debit Card"],
    // 5. Invalid date (Feb 30th)
    ["TX-9005", "CUST-005", "+1 2025550143", "United States", "SKU-811", "1", "120.00", "120.00", "2026-02-30", "Stripe"],
    // 6. Valid US
    ["TX-9006", "CUST-006", "+1 3125550199", "United States", "SKU-811", "2", "120.00", "240.00", "2026-06-03", "Credit Card"],
    // 7. Invalid Payment Mode (Bitcoin)
    ["TX-9007", "CUST-007", "+44 7123456789", "United Kingdom", "SKU-990", "1", "25.00", "25.00", "2026-06-03", "Bitcoin"],
    // 8. Future Date
    ["TX-9008", "CUST-008", "+65 82345678", "Singapore", "SKU-440", "4", "10.00", "40.00", "2027-12-31", "Apple Pay"],
    // 9. Invalid Transaction ID (Symbols)
    ["TX#9009", "CUST-009", "+91 7776543210", "India", "SKU-312", "1", "12.50", "12.50", "2026-06-04", "Cash"],
    // 10. Missing Required field (Quantity)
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

// Convert to CSV
const csvContent = headers.join(",") + "\n" + mockRows.map(r => r.map(cell => {
    if (cell.includes(",") || cell.includes(" ")) {
        return `"${cell}"`;
    }
    return cell;
}).join(",")).join("\n");

fs.writeFileSync('d:\\Xeno\\test_transactions.csv', csvContent, 'utf-8');
console.log("CSV created at d:\\Xeno\\test_transactions.csv");
