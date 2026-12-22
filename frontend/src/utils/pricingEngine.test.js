import {
  roundCurrency,
  parsePackUnits,
  parseDosageSchedule,
  resolvePrescribedQuantity,
  calculateItemPricing,
  calculateMedicineRowPricing,
  verifyNppaReference,
  calculateOrderTotals,
} from './pricingEngine.js';

function assert(condition, message) {
  if (!condition) {
    throw new Error(`Assertion failed: ${message}`);
  }
}

function assertEquals(actual, expected, message) {
  if (actual !== expected) {
    throw new Error(`Expected [${expected}] but got [${actual}]: ${message}`);
  }
}

console.log('--- Running Universal Pricing Engine Tests (Frontend) ---');

// 1. Pack Units Parsing
console.log('Testing parsePackUnits...');
assertEquals(parsePackUnits('strip of 10 tablets'), 10, 'strip of 10 tablets -> 10');
assertEquals(parsePackUnits('Novamox 500mg Capsule 15\'S'), 15, '15\'S -> 15');
assertEquals(parsePackUnits('10\'s'), 10, '10\'s -> 10');
assertEquals(parsePackUnits('bottle of 60 tablets'), 60, 'bottle of 60 tablets -> 60');
assertEquals(parsePackUnits('pack of 1 sachet'), 1, 'pack of 1 sachet -> 1');
assertEquals(parsePackUnits('100ml Syrup'), 100, '100ml Syrup -> 100');
assertEquals(parsePackUnits('10 Tablets'), 10, '10 Tablets -> 10');
assertEquals(parsePackUnits(''), null, 'Empty string returns null');
assertEquals(parsePackUnits(null), null, 'null returns null');

// 2. Dosage Schedule Parsing
console.log('Testing parseDosageSchedule...');
// 1-0-1 for 5 days: (1+0+1) * 5 = 10 units
const sched1 = parseDosageSchedule('1-0-1', '5 days');
assert(sched1.isComplete, '1-0-1 for 5 days is complete');
assertEquals(sched1.administrationsPerDay, 2, '2 administrations/day');
assertEquals(sched1.durationDays, 5, '5 days duration');
assertEquals(sched1.derivedUnits, 10, '10 derived units');

// 2-0-2 for 7 days: (2+0+2) * 7 = 28 units
const sched2 = parseDosageSchedule('2-0-2', '7 days');
assert(sched2.isComplete, '2-0-2 for 7 days is complete');
assertEquals(sched2.derivedUnits, 28, '28 derived units');

// "twice daily" for 10 days: 2 * 10 = 20 units
const sched3 = parseDosageSchedule('twice daily', '10 days');
assert(sched3.isComplete, 'twice daily for 10 days is complete');
assertEquals(sched3.derivedUnits, 20, '20 derived units');

// "thrice a day" for 2 weeks: 3 * 14 = 42 units
const sched4 = parseDosageSchedule('thrice a day', '2 weeks');
assert(sched4.isComplete, 'thrice a day for 2 weeks is complete');
assertEquals(sched4.derivedUnits, 42, '42 derived units');

// "once daily" for 1 month: 1 * 30 = 30 units
const sched5 = parseDosageSchedule('once daily', '1 month');
assert(sched5.isComplete, 'once daily for 1 month is complete');
assertEquals(sched5.derivedUnits, 30, '30 derived units');

// Ambiguous frequency / duration should be flagged
const schedAmb1 = parseDosageSchedule('as directed', '5 days');
assert(!schedAmb1.isComplete, 'as directed is not complete');
const schedAmb2 = parseDosageSchedule('1-0-1', '');
assert(!schedAmb2.isComplete, 'missing duration is not complete');

// 3. Prescribed Quantity Resolution (Primary explicit vs Secondary schedule vs Ambiguous)
console.log('Testing resolvePrescribedQuantity...');
// Explicit quantity takes precedence
const resExp = resolvePrescribedQuantity({ quantity: 15, frequency: '1-0-1', duration: '5 days' });
assertEquals(resExp.prescribedUnits, 15, 'Explicit quantity takes precedence over derived');
assertEquals(resExp.source, 'EXPLICIT_PRESCRIPTION', 'Source is EXPLICIT_PRESCRIPTION');

// Secondary derived when quantity missing
const resDer = resolvePrescribedQuantity({ quantity: null, frequency: '1-0-1', duration: '5 days' });
assertEquals(resDer.prescribedUnits, 10, 'Derived quantity used when explicit is null');
assertEquals(resDer.source, 'DERIVED_DOSAGE', 'Source is DERIVED_DOSAGE');

// Ambiguous when neither exists
const resAmb = resolvePrescribedQuantity({ quantity: null, frequency: '', duration: '' });
assertEquals(resAmb.prescribedUnits, null, 'Ambiguous returns null prescribedUnits');
assert(resAmb.isAmbiguous, 'Flagged as ambiguous for pharmacist review');

// 4. Exact Pack Multiples (10 units in pack of 10 -> 1 pack)
console.log('Testing exact pack multiples...');
const priceExact = calculateItemPricing({
  prescribedUnits: 10,
  verifiedPrice: 68.0,
  packSize: '10 Tablets',
  priceBasis: 'PACK',
});
assert(priceExact.isValid, 'Price calculation is valid');
assertEquals(priceExact.requiredPacks, 1, 'Requires exactly 1 pack');
assertEquals(priceExact.suppliedUnits, 10, 'Supplies 10 units');
assertEquals(priceExact.finalPrice, 68.0, 'Final price is 68.0');

// 5. Quantities Requiring Partial Additional Packs (21 units in pack of 10 -> 3 packs)
console.log('Testing partial additional packs whole-pack rounding...');
const pricePartial = calculateItemPricing({
  prescribedUnits: 21,
  verifiedPrice: 105.0,
  packSize: 'strip of 10 capsules',
  priceBasis: 'PACK',
});
assert(pricePartial.isValid, 'Price calculation is valid');
assertEquals(pricePartial.requiredPacks, 3, '21 units in 10-pack requires 3 packs');
assertEquals(pricePartial.suppliedUnits, 30, '3 packs supply 30 units');
assertEquals(pricePartial.finalPrice, 315.0, '3 * 105.0 = 315.0');
assert(pricePartial.roundingApplied, 'Rounding applied is true');

// 6. Netmeds 15-pack for 21 prescribed units (Math.ceil(21 / 15) = 2 packs)
console.log('Testing Netmeds 15-pack calculation...');
const priceNetmeds = calculateItemPricing({
  prescribedUnits: 21,
  verifiedPrice: 104.98,
  packSize: 'Novamox 500mg Capsule 15\'S',
  priceBasis: 'PACK',
});
assert(priceNetmeds.isValid, 'Netmeds pricing valid');
assertEquals(priceNetmeds.requiredPacks, 2, '21 units in 15-pack requires 2 packs');
assertEquals(priceNetmeds.suppliedUnits, 30, '2 packs of 15 supply 30 units');
assertEquals(priceNetmeds.finalPrice, 209.96, '2 * 104.98 = 209.96');

// 7. Per-Unit Pricing (e.g. ₹7.54 per capsule for 10 capsules = ₹75.40)
console.log('Testing PER_UNIT pricing...');
const pricePerUnit = calculateItemPricing({
  prescribedUnits: 10,
  verifiedPrice: 7.54,
  packSize: '1 Capsule',
  priceBasis: 'PER_UNIT',
});
assert(pricePerUnit.isValid, 'PER_UNIT pricing valid');
assertEquals(pricePerUnit.requiredPacks, 1, 'PER_UNIT requires 1 unit-order');
assertEquals(pricePerUnit.suppliedUnits, 10, 'Supplies exact prescribed 10 units');
assertEquals(pricePerUnit.finalPrice, 75.40, '10 * 7.54 = 75.40');

// 8. Verified Whole-Order Pricing (Total fixed price covering whole quantity)
console.log('Testing WHOLE_ORDER pricing...');
const priceWhole = calculateItemPricing({
  prescribedUnits: 30,
  verifiedPrice: 150.0,
  packSize: 'Custom Pack of 30',
  priceBasis: 'WHOLE_ORDER',
});
assert(priceWhole.isValid, 'WHOLE_ORDER pricing valid');
assertEquals(priceWhole.finalPrice, 150.0, 'Takes verified total directly without re-multiplying');

// 9. Missing Pack Size handling
console.log('Testing missing pack size error handling...');
const priceMissingPack = calculateItemPricing({
  prescribedUnits: 10,
  verifiedPrice: 50.0,
  packSize: '',
  priceBasis: 'PACK',
});
assert(!priceMissingPack.isValid, 'Missing pack size fails validity');
assert(priceMissingPack.error.includes('Missing or unparseable pack size'), 'Clear error on missing pack size');

// 10. Invalid Price handling (<= 0)
console.log('Testing invalid price handling...');
const priceZero = calculateItemPricing({
  prescribedUnits: 10,
  verifiedPrice: 0.0,
  packSize: '10 Tablets',
  priceBasis: 'PACK',
});
assert(!priceZero.isValid, 'Zero price fails validity');

// 11. Multi-Item Order and Duplicate-Multiplication Prevention
console.log('Testing calculateOrderTotals...');
const sampleItems = [
  {
    name: 'Amoxicillin 500mg',
    quantity: 21,
    packSize: '10 Tablets',
    cataloguePrice: 68.0,
    selectedPriceOption: 'CATALOGUE',
    matched: true,
  },
  {
    name: 'Metformin 500mg',
    quantity: 60,
    packSize: '10 Tablets',
    selectedPriceOption: 'PHARMACY',
    selectedOffer: {
      provider: 'Tata 1mg',
      price: 35.0,
      packSize: 'strip of 10 tablets',
      available: true,
    },
  },
];
const sampleOtc = [
  { id: 'm-04', name: 'Paracetamol 500mg', price: 12.0, quantity: 2 },
];

const totals = calculateOrderTotals(sampleItems, sampleOtc, 30.0);
// Item 1: Math.ceil(21/10)=3 packs * 68 = 204.0
// Item 2: Math.ceil(60/10)=6 packs * 35 = 210.0
// Prescription subtotal = 414.0
// OTC subtotal = 2 * 12.0 = 24.0
// Subtotal = 438.0
// Delivery = 30.0
// Order Total = 468.0
assertEquals(totals.prescriptionSubtotal, 414.0, 'Prescription subtotal is 414.0');
assertEquals(totals.otcSubtotal, 24.0, 'OTC subtotal is 24.0');
assertEquals(totals.subtotal, 438.0, 'Subtotal is 438.0');
assertEquals(totals.deliveryCharge, 30.0, 'Delivery is 30.0');
assertEquals(totals.orderTotal, 468.0, 'Order total is 468.0');
assert(totals.isOrderable, 'Order is orderable');

// 12. Extracted Medicine Row: Prompt Specification Test (Amoxicillin 500mg)
console.log('Testing calculateMedicineRowPricing with Amoxicillin 500mg prompt example...');
const amoxicillinItem = {
  name: 'Amoxicillin 500mg',
  strength: '500mg',
  dosageForm: 'Capsule',
  quantity: 21,
  packSize: '10 capsules',
  cataloguePrice: 65.0,
  matched: true,
  nppaCeilingPrice: 7.54,
  nppaNotificationNumber: 'S.O. 1575(E)',
  nppaEffectiveDate: '2026-04-01',
  priceSource: 'NPPA DPCO Schedule-I Ceiling Order S.O. 1575(E) (₹7.54/cap, Eff: 2026-04-01)',
  selectedPriceOption: 'CATALOGUE',
};

const amoxRow = calculateMedicineRowPricing(amoxicillinItem);
assertEquals(amoxRow.prescribedUnits, 21, 'Prescribed quantity is 21 capsules');
assertEquals(amoxRow.catalogueUnitsPerPack, 10, 'Pack size is 10 capsules');
assertEquals(amoxRow.cataloguePricePerPack, 65.0, 'Catalogue price is ₹65 per pack');
assertEquals(amoxRow.catalogueRequiredPacks, 3, 'Required packs is 3');
assertEquals(amoxRow.catalogueSuppliedUnits, 30, 'Supplied quantity is 30 capsules');
assertEquals(amoxRow.catalogueCalculatedTotal, 195.0, 'Catalogue total is ₹195');
assert(amoxRow.nppaVerification.isVerified, 'NPPA reference is verified');
assertEquals(amoxRow.nppaVerification.ceilingPrice, 7.54, 'NPPA ceiling is 7.54');
assertEquals(amoxRow.nppaVerification.notification, 'S.O. 1575(E)', 'NPPA notification is S.O. 1575(E)');
// Verify active breakdown for Catalogue
assertEquals(amoxRow.activeBreakdown.provider, 'MediLoop Catalogue', 'Active breakdown provider is MediLoop Catalogue');
assertEquals(amoxRow.activeBreakdown.requiredPacks, 3, 'Active breakdown required packs is 3');
assertEquals(amoxRow.activeBreakdown.calculationStr, '3 packs × ₹65.00 = ₹195.00', 'Active breakdown calculation string is exact');

// 13. External Pharmacy Selection Keeps Catalogue Price Visible Independently
console.log('Testing independent pricing when Netmeds offer is selected...');
const amoxicillinWithNetmeds = {
  ...amoxicillinItem,
  selectedPriceOption: 'PHARMACY',
  selectedOffer: {
    provider: 'Netmeds',
    price: 104.98,
    packSize: '15 capsules',
    priceBasis: 'PACK',
    available: true,
  },
  pharmacyProvider: 'Netmeds',
};

const netmedsRow = calculateMedicineRowPricing(amoxicillinWithNetmeds);
// Catalogue pricing must remain 100% intact and unchanged!
assertEquals(netmedsRow.cataloguePricePerPack, 65.0, 'Catalogue price per pack remains 65.0');
assertEquals(netmedsRow.cataloguePackSize, '10 capsules', 'Catalogue pack size remains 10 capsules');
assertEquals(netmedsRow.catalogueRequiredPacks, 3, 'Catalogue required packs remains 3');
assertEquals(netmedsRow.catalogueSuppliedUnits, 30, 'Catalogue supplied units remains 30');
assertEquals(netmedsRow.catalogueCalculatedTotal, 195.0, 'Catalogue calculated total remains 195.0');
assertEquals(netmedsRow.nppaVerification.ceilingPrice, 7.54, 'NPPA ceiling remains 7.54');

// Selected Netmeds offer calculates independently
assert(netmedsRow.isPharmacySelected, 'Pharmacy offer is selected');
assertEquals(netmedsRow.selectedProvider, 'Netmeds', 'Selected provider is Netmeds');
assertEquals(netmedsRow.selectedOfferPricePerPack, 104.98, 'Netmeds price is 104.98');
assertEquals(netmedsRow.selectedOfferPackSize, '15 capsules', 'Netmeds pack size is 15 capsules');
assertEquals(netmedsRow.selectedOfferRequiredPacks, 2, 'Netmeds required packs is Math.ceil(21/15) = 2');
assertEquals(netmedsRow.selectedOfferSuppliedUnits, 30, 'Netmeds supplied units is 2 * 15 = 30');
assertEquals(netmedsRow.selectedOfferCalculatedTotal, 209.96, 'Netmeds total is 2 * 104.98 = 209.96');
assertEquals(netmedsRow.activeCalculatedTotal, 209.96, 'Active calculated total is 209.96');
// Verify active breakdown for Netmeds
assertEquals(netmedsRow.activeBreakdown.provider, 'Netmeds', 'Active breakdown provider is Netmeds');
assertEquals(netmedsRow.activeBreakdown.requiredPacks, 2, 'Active breakdown required packs is 2');
assertEquals(netmedsRow.activeBreakdown.calculationStr, '2 packs × ₹104.98 = ₹209.96', 'Active breakdown calculation string matches Netmeds');

// 14. Regulatory NPPA Verification Behavior
console.log('Testing NPPA reference verification requirement...');
const unverifiedItem = {
  name: 'Dolo 650mg',
  strength: '650mg',
  dosageForm: 'Tablet',
  quantity: 15,
  packSize: 'strip of 15 tablets',
  cataloguePrice: 32.28,
  matched: true,
  nppaCeilingPrice: null, // Non-scheduled
  priceSource: 'Verified Manufacturer MRP & Pharmacy Listing (Non-scheduled)',
};
const nppaCheck = verifyNppaReference(unverifiedItem);
assert(!nppaCheck.isVerified, 'Non-scheduled medicine NPPA is not verified');
assertEquals(nppaCheck.reason, 'NPPA reference requires verification', 'Shows exact verification requirement notice');

// 15. Subtotal Never Sums Catalogue and Pharmacy Together
console.log('Testing subtotal isolation between catalogue and selected pharmacy...');
const orderWithNetmeds = calculateOrderTotals([amoxicillinWithNetmeds], [], 0);
assertEquals(orderWithNetmeds.subtotal, 209.96, 'Subtotal contains only active Netmeds offer (209.96), not 195 + 209.96');

const orderWithCatalogue = calculateOrderTotals([amoxicillinItem], [], 0);
assertEquals(orderWithCatalogue.subtotal, 195.0, 'Subtotal contains only Catalogue (195.0)');

// 16. Multiple Medicines, OTC Add-ons, and Delivery Charge Breakdown Arithmetic
console.log('Testing multiple medicines, OTC add-ons, and delivery charge breakdown arithmetic...');
const cetirizineTataOffer = {
  name: 'Cetirizine 10mg',
  strength: '10mg',
  dosageForm: 'Tablet',
  quantity: 10,
  packSize: 'strip of 10 tablets',
  cataloguePrice: 18.0,
  matched: true,
  selectedPriceOption: 'PHARMACY',
  selectedOffer: {
    provider: 'Tata 1mg',
    price: 18.0,
    packSize: 'strip of 10 tablets',
    available: true,
  },
  pharmacyProvider: 'Tata 1mg',
};

const multiOrder = calculateOrderTotals(
  [amoxicillinItem, cetirizineTataOffer],
  [{ id: 'm-04', name: 'Paracetamol 500mg', price: 12.0, quantity: 1 }],
  30.0
);

// Amoxicillin (Catalogue): 3 packs * 65.00 = 195.00
// Cetirizine (Tata 1mg): 1 pack * 18.00 = 18.00
// Prescription Subtotal = 213.00
// OTC: 12.00
// Subtotal = 225.00
// Delivery = 30.00
// Order Total = 255.00
assertEquals(multiOrder.prescriptionSubtotal, 213.00, 'Prescription medicines subtotal is 213.00');
assertEquals(multiOrder.otcSubtotal, 12.00, 'OTC add-ons total is 12.00');
assertEquals(multiOrder.subtotal, 225.00, 'Order subtotal is 225.00');
assertEquals(multiOrder.deliveryCharge, 30.00, 'Delivery fee is 30.00');
assertEquals(multiOrder.orderTotal, 255.00, 'Final payable total is 255.00');

console.log('All Universal Pricing Engine frontend tests passed successfully!');
