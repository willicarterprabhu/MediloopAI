// Validators
export function validatePhone(phone) {
  return /^\d{10}$/.test(String(phone).trim());
}

export function validatePincode(pin) {
  return /^\d{6}$/.test(String(pin || '').trim());
}

export function isServiceablePincode(pin) {
  const cleanPin = String(pin || '').trim();
  return /^\d{6}$/.test(cleanPin) && cleanPin.startsWith('600');
}

export function validateArea(area) {
  if (area === undefined || area === null) {
    return { valid: false, error: 'Chennai delivery area is required' };
  }
  const trimmed = String(area).trim();
  if (trimmed.length === 0) {
    return { valid: false, error: 'Chennai delivery area is required' };
  }
  if (trimmed.length < 2) {
    return { valid: false, error: 'Area name must be at least 2 characters' };
  }
  if (trimmed.length > 100) {
    return { valid: false, error: 'Area name cannot exceed 100 characters' };
  }
  if (/[<>{}\\]/.test(trimmed)) {
    return { valid: false, error: 'Area contains invalid characters' };
  }
  // Explicitly check for other metropolitan cities outside Chennai delivery service area
  const nonChennaiMetros = ['delhi', 'new delhi', 'mumbai', 'bangalore', 'bengaluru', 'kolkata', 'hyderabad', 'pune', 'coimbatore', 'madurai'];
  if (nonChennaiMetros.includes(trimmed.toLowerCase())) {
    return { valid: false, error: 'Delivery is currently available only across Chennai localities' };
  }
  return { valid: true };
}

export function validateUpiId(upi) {
  return /^[\w.\-]+@[\w]+$/.test(String(upi).trim());
}

export function validateCardNumber(num) {
  return /^\d{16}$/.test(String(num).replace(/\s/g, ''));
}

export function validateExpiry(expiry) {
  // MM/YY
  const match = String(expiry).match(/^(\d{2})\/(\d{2})$/);
  if (!match) return false;
  const month = parseInt(match[1], 10);
  const year = 2000 + parseInt(match[2], 10);
  if (month < 1 || month > 12) return false;
  const now = new Date();
  const exp = new Date(year, month - 1, 1);
  return exp >= new Date(now.getFullYear(), now.getMonth(), 1);
}

export function validateCvv(cvv) {
  return /^\d{3,4}$/.test(String(cvv).trim());
}

export function validateFileType(file) {
  const allowed = ['image/jpeg', 'image/png', 'application/pdf'];
  return allowed.includes(file.type);
}

export function validateFileSize(file, maxMb = 5) {
  return file.size <= maxMb * 1024 * 1024;
}

export function validateFrequency(freq) {
  if (!freq || String(freq).trim() === '') return false;
  return true;
}
