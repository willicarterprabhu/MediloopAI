/**
 * Seed data for MediLoop AI mock mode.
 * All prices in INR. Dates are ISO strings.
 */

export const SEED_USERS = [
  {
    id: 'u-priya',
    name: 'Priya Raman',
    email: 'priya@demo.com',
    password: 'Demo@1234',
    role: 'CUSTOMER',
    phone: '9876543210',
    verifiedContributions: 0,
  },
  {
    id: 'u-karthik',
    name: 'Karthik S',
    email: 'karthik@demo.com',
    password: 'Demo@1234',
    role: 'CUSTOMER',
    phone: '9876543211',
    verifiedContributions: 9,
  },
  {
    id: 'u-meena',
    name: 'Dr. Meena',
    email: 'meena@demo.com',
    password: 'Demo@1234',
    role: 'PHARMACIST',
    phone: '9876543212',
    verifiedContributions: 0,
  },
  {
    id: 'u-greencycle',
    name: 'GreenCycle',
    email: 'partner@greencycle.com',
    password: 'Demo@1234',
    role: 'COLLECTION_PARTNER',
    phone: '9876543213',
    verifiedContributions: 0,
  },
  {
    id: 'u-admin',
    name: 'Admin',
    email: 'admin@mediloop.in',
    password: 'Admin@9999',
    role: 'ADMIN',
    phone: '9876543214',
    verifiedContributions: 0,
  },
];

export const SEED_MEDICINES = [
  { id: 'm-01', name: 'Metformin 500mg', strength: '500mg', rxOnly: true,  price: 35, mrp: 40, packSize: 'strip of 10 tablets', nppaCeilingPrice: 1.55, nppaNotificationNumber: 'S.O. 1499(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA DPCO Schedule-I Ceiling (₹1.55/tab)', dosageForm: 'Tablet', stock: 200, batch: 'BAT-M501', expiry: '2027-05-15' },
  { id: 'm-02', name: 'Cetirizine 10mg', strength: '10mg',  rxOnly: false, price: 18, mrp: 22, packSize: 'strip of 10 tablets', nppaCeilingPrice: 1.55, nppaNotificationNumber: 'S.O. 1499(E) / S.O. 1489(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA DPCO Ceiling Notification (₹1.55/tab)', dosageForm: 'Tablet', stock: 300, batch: 'BAT-C102', expiry: '2027-08-20' },
  { id: 'm-03', name: 'Amoxicillin 500mg', strength: '500mg', rxOnly: true, price: 65, mrp: 75.40, packSize: 'strip of 10 capsules', nppaCeilingPrice: 7.54, nppaNotificationNumber: 'S.O. 1575(E)', nppaEffectiveDate: '2026-04-01', priceSource: 'NPPA DPCO Schedule-I Ceiling Order S.O. 1575(E) (₹7.54/cap, Eff: 2026-04-01)', dosageForm: 'Capsule', stock: 150, batch: 'BAT-A503', expiry: '2026-12-10' },
  { id: 'm-04', name: 'Paracetamol 500mg', strength: '500mg', rxOnly: false, price: 12, mrp: 15, packSize: 'strip of 10 tablets', nppaCeilingPrice: 0.90, nppaNotificationNumber: 'S.O. 1992(E) / S.O. 1499(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA Gazette Notification S.O. 1992(E) / S.O. 1499(E)', dosageForm: 'Tablet', stock: 500, batch: 'BAT-P504', expiry: '2027-11-30' },
  { id: 'm-05', name: 'Atorvastatin 10mg', strength: '10mg', rxOnly: true, price: 48, mrp: 50.90, packSize: 'strip of 10 tablets', nppaCeilingPrice: 4.97, nppaNotificationNumber: 'S.O. 1499(E) / S.O. 1489(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA DPCO Schedule-I Ceiling (₹4.97/tab)', dosageForm: 'Tablet', stock: 180, batch: 'BAT-A105', expiry: '2027-04-12' },
  { id: 'm-06', name: 'Amlodipine 5mg',    strength: '5mg',  rxOnly: true, price: 42, mrp: 45, packSize: 'strip of 10 tablets', nppaCeilingPrice: 2.56, nppaNotificationNumber: 'S.O. 1489(E)', nppaEffectiveDate: '2025-04-01', priceSource: 'NPPA DPCO Schedule-I Ceiling (₹2.56/tab)', dosageForm: 'Tablet', stock: 160, batch: 'BAT-A056', expiry: '2027-09-05' },
  { id: 'm-07', name: 'Omeprazole 20mg',   strength: '20mg', rxOnly: false, price: 28, mrp: 34.95, packSize: 'strip of 15 capsules', nppaCeilingPrice: 2.33, nppaNotificationNumber: 'S.O. 1499(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA DPCO Ceiling Order (₹2.33/cap)', dosageForm: 'Capsule', stock: 250, batch: 'BAT-O207', expiry: '2027-03-25' },
  { id: 'm-08', name: 'Azithromycin 500mg',strength: '500mg',rxOnly: true, price: 85, mrp: 95, packSize: 'strip of 5 tablets', nppaCeilingPrice: 11.67, nppaNotificationNumber: 'S.O. 1499(E)', nppaEffectiveDate: '2022-04-01', priceSource: 'NPPA DPCO Schedule-I Ceiling (₹11.67/tab)', dosageForm: 'Tablet', stock: 120, batch: 'BAT-Z508', expiry: '2026-11-18' },
  { id: 'm-09', name: 'Losartan 50mg',     strength: '50mg', rxOnly: true, price: 55, mrp: 60, packSize: 'strip of 10 tablets', nppaCeilingPrice: 4.30, nppaNotificationNumber: 'S.O. 1636(E)', nppaEffectiveDate: '2013-06-14', priceSource: 'NPPA DPCO Schedule-I Ceiling (₹4.30/tab)', dosageForm: 'Tablet', stock: 140, batch: 'BAT-L509', expiry: '2027-07-22' },
  { id: 'm-10', name: 'Dolo 650mg',        strength: '650mg',rxOnly: false,price: 15, mrp: 34, packSize: 'strip of 15 tablets', nppaCeilingPrice: null, nppaNotificationNumber: null, nppaEffectiveDate: null, priceSource: 'Verified Manufacturer MRP & Pharmacy Listing (Non-scheduled)', dosageForm: 'Tablet', stock: 400, batch: 'BAT-D610', expiry: '2027-10-30' },
  { id: 'm-11', name: 'Pantoprazole 40mg', strength: '40mg', rxOnly: false, price: 32, mrp: 42, packSize: 'strip of 10 tablets', nppaCeilingPrice: null, nppaNotificationNumber: null, nppaEffectiveDate: null, priceSource: 'Verified Retail Listing (Non-scheduled tablet formulation)', dosageForm: 'Tablet', stock: 220, batch: 'BAT-P411', expiry: '2027-06-14' },
  { id: 'm-12', name: 'Vitamin D3 60000IU',strength: '60000IU',rxOnly: false,price: 75, mrp: 95, packSize: 'strip of 4 capsules', nppaCeilingPrice: null, nppaNotificationNumber: null, nppaEffectiveDate: null, priceSource: 'Verified Retail Pharmacy Listing (Non-scheduled supplement)', dosageForm: 'Capsule', stock: 300, batch: 'BAT-V612', expiry: '2028-01-10' },
  { id: 'm-13', name: 'Metoprolol 25mg',   strength: '25mg', rxOnly: true, price: 38, stock: 130, batch: 'BAT-M213', expiry: '2027-02-28' },
  { id: 'm-14', name: 'Clopidogrel 75mg',  strength: '75mg', rxOnly: true, price: 62, stock: 110, batch: 'BAT-C714', expiry: '2026-10-25' },
  { id: 'm-15', name: 'Glimepiride 2mg',   strength: '2mg',  rxOnly: true, price: 44, stock: 170, batch: 'BAT-G215', expiry: '2027-12-05' },
  { id: 'm-16', name: 'Telmisartan 40mg',  strength: '40mg', rxOnly: true, price: 58, stock: 150, batch: 'BAT-T416', expiry: '2027-08-15' },
  { id: 'm-17', name: 'Gabapentin 300mg',  strength: '300mg',rxOnly: true, price: 72, stock: 90,  batch: 'BAT-G317', expiry: '2027-05-30' },
  { id: 'm-18', name: 'Montelukast 10mg',  strength: '10mg', rxOnly: true, price: 50, stock: 200, batch: 'BAT-M118', expiry: '2027-09-18' },
  { id: 'm-19', name: 'ORS Sachet',        strength: '—',    rxOnly: false, price: 8,  stock: 600, batch: 'BAT-O019', expiry: '2028-03-01' },
  { id: 'm-20', name: 'Clonazepam 0.5mg',  strength: '0.5mg',rxOnly: true, price: 30, stock: 80,  batch: 'BAT-C020', expiry: '2027-04-10' },
  { id: 'm-21', name: 'Sertraline 50mg',   strength: '50mg', rxOnly: true, price: 68, stock: 100, batch: 'BAT-S521', expiry: '2027-11-15' },
  { id: 'm-22', name: 'Hydroxychloroquine 200mg',strength:'200mg',rxOnly:true, price:90, stock:70, batch: 'BAT-H222', expiry: '2027-01-20' },
  { id: 'm-23', name: 'Iron + Folic Acid', strength: '—',    rxOnly: false, price: 22, stock: 350, batch: 'BAT-I023', expiry: '2027-07-08' },
  { id: 'm-24', name: 'Calcium Carbonate 500mg',strength:'500mg',rxOnly:false,price:20,stock:280, batch: 'BAT-C524', expiry: '2027-10-12' },
  { id: 'm-25', name: 'Ranitidine 150mg',  strength: '150mg',rxOnly: false, price: 14, stock: 200, batch: 'BAT-R125', expiry: '2027-06-20' },
];

export const OTC_ADDONS = [
  { id: 'm-04', name: 'Paracetamol 500mg', price: 12 },
  { id: 'm-02', name: 'Cetirizine 10mg',   price: 18 },
  { id: 'm-19', name: 'ORS Sachet',        price: 8  },
];

// Two alternating canned prescription scan results
export const CANNED_PRESCRIPTIONS = [
  {
    id: 'rx-canned-1',
    doctor: 'Dr. R. Kumar (TN-48213)',
    date: '2026-10-09',
    items: [
      {
        id: 'rxi-1a',
        name: 'Amoxicillin 500mg',
        strength: '500mg',
        dosageForm: 'Capsule',
        frequency: '1-1-1',       // 3 capsules daily for 7 days = 21 capsules
        duration: '7 days',
        quantity: 21,
        rxOnly: true,
        confidence: 94,
      },
      {
        id: 'rxi-1b',
        name: 'Paracetamol 650mg',
        strength: '650mg',
        dosageForm: 'Tablet',
        frequency: '',            // missing — shows "Needs clarification"
        duration: '3 days',
        rxOnly: false,
        confidence: 58,           // below 80% — amber "Please confirm"
      },
    ],
    automatedChecks: {
      requiredFields: true,
      dateValidity: true,
      doctorRegistration: true,
      signatureVerification: true,
      duplicateSubmission: false, // false = no duplicate found (passed)
    },
  },
  {
    id: 'rx-canned-2',
    doctor: 'Dr. S. Lakshmi (TN-39004)',
    date: '2026-10-10',
    items: [
      {
        id: 'rxi-2a',
        name: 'Cetirizine 10mg',
        strength: '10mg',
        frequency: 'once daily after lunch',
        duration: '7 days',
        rxOnly: false,
        confidence: 91,
      },
      {
        id: 'rxi-2b',
        name: 'Metformin 500mg',
        strength: '500mg',
        frequency: '1-0-1',
        duration: '30 days',
        rxOnly: true,
        confidence: 72,           // below 80% — amber "Please confirm"
      },
    ],
    automatedChecks: {
      requiredFields: true,
      dateValidity: true,
      doctorRegistration: true,
      signatureVerification: true,
      duplicateSubmission: false,
    },
  },
];

export const SEED_COLLECTION_POINTS = [
  {
    id: 'cp-01',
    name: 'Apollo Pharmacy T. Nagar',
    area: 'T. Nagar',
    address: '12, Pondy Bazaar, T. Nagar, Chennai 600017',
    hours: '08:00 - 22:00',
    acceptsUnidentified: true,
    supportsPickup: true,
  },
  {
    id: 'cp-02',
    name: 'MedPlus Adyar',
    area: 'Adyar',
    address: '45, LB Road, Adyar, Chennai 600020',
    hours: '09:00 - 21:00',
    acceptsUnidentified: false,
    supportsPickup: true,
  },
  {
    id: 'cp-03',
    name: 'GreenCycle Hub Velachery',
    area: 'Velachery',
    address: '3, 100 Feet Road, Velachery, Chennai 600042',
    hours: '08:00 - 20:00',
    acceptsUnidentified: true,
    supportsPickup: true,
  },
  {
    id: 'cp-04',
    name: 'Govt. Hospital Drop Box Tambaram',
    area: 'Tambaram',
    address: '67, GST Road, Tambaram, Chennai 600045',
    hours: '24 Hours',
    acceptsUnidentified: true,
    supportsPickup: false,
  },
  {
    id: 'cp-05',
    name: 'Anna Nagar EcoPoint',
    area: 'Anna Nagar',
    address: '8, 2nd Avenue, Anna Nagar, Chennai 600040',
    hours: '09:00 - 21:00',
    acceptsUnidentified: false,
    supportsPickup: true,
  },
  {
    id: 'cp-06',
    name: 'Mylapore Returns Desk',
    area: 'Mylapore',
    address: '22, Luz Church Rd, Mylapore, Chennai 600004',
    hours: '09:00 - 20:00',
    acceptsUnidentified: true,
    supportsPickup: false,
  },
];

export const SEED_PHARMACIES = [
  { id: 'ph-01', name: 'Apollo Pharmacy T. Nagar',   area: 'T. Nagar',   phone: '04428340000' },
  { id: 'ph-02', name: 'MedPlus Adyar',              area: 'Adyar',       phone: '04424420000' },
  { id: 'ph-03', name: 'Trust Pharmacy Anna Nagar',  area: 'Anna Nagar',  phone: '04426210000' },
];

export const IMPACT_MESSAGES = {
  FIRST: 'Your first step towards a cleaner Tamil Nadu! Thank you for responsibly returning unwanted medicines.',
  MILESTONE_10: 'Environmental Champion unlocked! Thank you for completing 10 verified collection contributions.',
  RETURNING: 'Your commitment is making a difference! Your medicines have contributed to our responsible collection programme.',
};
