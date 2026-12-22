import assert from 'assert';
import {
  validateArea,
  validatePincode,
  isServiceablePincode,
  validatePhone,
} from './validators.js';

console.log('--- Running Delivery Address & Locality Validation Tests (Frontend) ---');

// 1. Case-insensitivity tests: Anna Nagar, anna nagar, and ANNA NAGAR
console.log('Testing case-insensitive entries for Anna Nagar...');
['Anna Nagar', 'anna nagar', 'ANNA NAGAR'].forEach(area => {
  const res = validateArea(area);
  assert.strictEqual(res.valid, true, `Expected "${area}" to be valid, but got: ${res.error}`);
});

// 2. Varied typed Chennai localities
console.log('Testing other typed localities (T. Nagar, Nungambakkam, Velachery, Mylapore)...');
['T. Nagar', 't. nagar', 'Nungambakkam', 'nungambakkam', 'Velachery', 'Mylapore', 'Besant Nagar', 'Guindy', 'Kilpauk', 'Saidapet', 'Porur', 'Tambaram'].forEach(area => {
  const res = validateArea(area);
  assert.strictEqual(res.valid, true, `Expected locality "${area}" to be valid, but got: ${res.error}`);
});

// 3. Leading and trailing whitespace trimming
console.log('Testing whitespace trimming...');
['  Anna Nagar  ', '\tT. Nagar\n', '   Nungambakkam   '].forEach(area => {
  const res = validateArea(area);
  assert.strictEqual(res.valid, true, `Expected trimmed "${area}" to be valid`);
});

// 4. Empty and whitespace-only input
console.log('Testing empty and whitespace-only input...');
['', '   ', '\t', null, undefined].forEach(val => {
  const res = validateArea(val);
  assert.strictEqual(res.valid, false, `Expected empty/whitespace value to be rejected`);
  assert.strictEqual(res.error, 'Chennai delivery area is required');
});

// 5. Length checks (< 2 and > 100 characters)
console.log('Testing length bounds...');
const tooShort = validateArea('A');
assert.strictEqual(tooShort.valid, false);
assert.strictEqual(tooShort.error, 'Area name must be at least 2 characters');

const tooLong = validateArea('A'.repeat(101));
assert.strictEqual(tooLong.valid, false);
assert.strictEqual(tooLong.error, 'Area name cannot exceed 100 characters');

// 6. Input safety and malicious character rejection
console.log('Testing input safety...');
['<script>alert(1)</script>', 'Area<br>', 'Locality; {test}', 'Area\\Bad'].forEach(val => {
  const res = validateArea(val);
  assert.strictEqual(res.valid, false, `Expected input with dangerous symbols to be rejected: ${val}`);
  assert.strictEqual(res.error, 'Area contains invalid characters');
});

// 7. Explicit non-serviceable metros
console.log('Testing non-serviceable metros in area field...');
['Delhi', 'New Delhi', 'Mumbai', 'Bangalore', 'Bengaluru', 'Kolkata', 'Hyderabad', 'Pune'].forEach(val => {
  const res = validateArea(val);
  assert.strictEqual(res.valid, false, `Expected "${val}" outside Chennai to be rejected`);
  assert.ok(res.error.includes('Chennai'), 'Must display Chennai region serviceability message');
});

// 8. Pincode format validation (separate from area validation)
console.log('Testing pincode format validation...');
assert.strictEqual(validatePincode('600040'), true);
assert.strictEqual(validatePincode('600017'), true);
assert.strictEqual(validatePincode('110001'), true); // 6 digits format is valid
assert.strictEqual(validatePincode(''), false);
assert.strictEqual(validatePincode('   '), false);
assert.strictEqual(validatePincode('6000'), false); // Only 4 digits
assert.strictEqual(validatePincode('6000171'), false); // 7 digits
assert.strictEqual(validatePincode('abc123'), false); // Alphanumeric
assert.strictEqual(validatePincode('600 17'), false);

// 9. Serviceability check (Chennai metropolitan 600xxx postal division)
console.log('Testing pincode serviceability validation...');
assert.strictEqual(isServiceablePincode('600040'), true);
assert.strictEqual(isServiceablePincode('600017'), true);
assert.strictEqual(isServiceablePincode('600001'), true);
assert.strictEqual(isServiceablePincode('600096'), true);
// Out-of-service area pincodes (Delhi, Mumbai, Bengaluru, etc.)
assert.strictEqual(isServiceablePincode('110001'), false, 'Delhi pincode 110001 must not be serviceable in Chennai');
assert.strictEqual(isServiceablePincode('560001'), false, 'Bangalore pincode 560001 must not be serviceable in Chennai');
assert.strictEqual(isServiceablePincode('400001'), false, 'Mumbai pincode 400001 must not be serviceable in Chennai');
assert.strictEqual(isServiceablePincode('500001'), false, 'Hyderabad pincode 500001 must not be serviceable in Chennai');
assert.strictEqual(isServiceablePincode('12345'), false);

console.log('All Delivery Address & Locality Validation frontend tests passed successfully!');
