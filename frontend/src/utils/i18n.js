// i18n: Navigation labels only. EN / Tamil dictionary.
export const translations = {
  en: {
    dashboard: 'Dashboard',
    orderMedicines: 'Order Medicines',
    myOrders: 'My Orders',
    takeBack: 'Take-back',
    mediEarth: 'MediEarth Impact',
    reviewQueue: 'Review Queue',
    orders: 'Orders',
    collectionRequests: 'Collection Requests',
    adminDashboard: 'Dashboard',
    ordersInventory: 'Orders & Inventory',
    users: 'Users',
    auditLog: 'Audit Log',
    logout: 'Logout',
    login: 'Login',
    register: 'Register',
    language: 'EN / தமிழ்',
  },
  ta: {
    dashboard: 'டாஷ்போர்டு',
    orderMedicines: 'மருந்து ஆர்டர்',
    myOrders: 'என் ஆர்டர்கள்',
    takeBack: 'திரும்பப் பெறு',
    mediEarth: 'மெடி எர்த் தாக்கம்',
    reviewQueue: 'மதிப்பாய்வு வரிசை',
    orders: 'ஆர்டர்கள்',
    collectionRequests: 'சேகரிப்பு கோரிக்கைகள்',
    adminDashboard: 'டாஷ்போர்டு',
    ordersInventory: 'ஆர்டர்கள் & சரக்கு',
    users: 'பயனர்கள்',
    auditLog: 'தணிக்கை பதிவு',
    logout: 'வெளியேறு',
    login: 'உள்நுழை',
    register: 'பதிவு செய்',
    language: 'EN / தமிழ்',
  },
};

export function t(lang, key) {
  return (translations[lang] && translations[lang][key]) || translations.en[key] || key;
}
