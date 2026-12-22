/**
 * MediLoop AI — Universal Shared Pricing Calculation Engine (Frontend)
 *
 * Implements universal quantity-based and schedule-based pricing logic:
 * 1. Resolves prescribed quantity from explicit total or structured dosage schedule (units/admin * admins/day * duration).
 * 2. Determines price basis (PACK, PER_UNIT, WHOLE_ORDER) strictly from verified source data.
 * 3. Applies verified pricing formulas:
 *    - PACK: requiredPacks = Math.ceil(requiredUnits / unitsPerPack)
 *            suppliedUnits = requiredPacks * unitsPerPack
 *            finalPrice = requiredPacks * verifiedPricePerPack
 *    - PER_UNIT: finalPrice = requiredUnits * verifiedPricePerUnit
 *    - WHOLE_ORDER: finalPrice = verifiedWholeOrderPrice (never duplicated)
 * 4. Ensures decimal-safe arithmetic and prevents duplicate multiplication.
 */

/**
 * Decimal-safe rounding to 2 decimal places.
 */
export function roundCurrency(amount) {
  if (amount == null || isNaN(amount)) return 0;
  return Math.round((Number(amount) + Number.EPSILON) * 100) / 100;
}

/**
 * Extracts integer unit count from packSize string (e.g. "strip of 10 tablets" -> 10, "15'S" -> 15, "bottle of 60" -> 60).
 * Returns null if packSize is missing, invalid, or cannot be parsed from verified data.
 */
export function parsePackUnits(packSizeStr) {
  if (!packSizeStr) return null;
  const str = String(packSizeStr).trim();
  if (!str) return null;

  // Patterns like "15'S", "10's", "10S"
  const apostropheMatch = str.match(/(\d+)\s*['’]?[sS]\b/);
  if (apostropheMatch && parseInt(apostropheMatch[1], 10) > 0) {
    return parseInt(apostropheMatch[1], 10);
  }

  // Patterns with unit keywords: "strip of 10 tablets", "pack of 15 capsules", "60 tablets", "100ml Syrup"
  const unitKeywordMatch = str.match(/(\d+)\s*(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|unit|units|sachet|sachets|piece|pieces|vial|vials|strip|strips|bottle|bottles|ml|gm|g|mg)\b/i);
  if (unitKeywordMatch && parseInt(unitKeywordMatch[1], 10) > 0) {
    return parseInt(unitKeywordMatch[1], 10);
  }

  // Pattern with "of \d+": "strip of 10", "pack of 15"
  const ofMatch = str.match(/(?:strip|pack|bottle|box)\s+of\s+(\d+)/i);
  if (ofMatch && parseInt(ofMatch[1], 10) > 0) {
    return parseInt(ofMatch[1], 10);
  }

  // General number at start or end
  const generalMatch = str.match(/\b(\d+)\b/);
  if (generalMatch && parseInt(generalMatch[1], 10) > 0) {
    return parseInt(generalMatch[1], 10);
  }

  return null;
}

/**
 * Parses structured dosage instructions and prescription duration.
 * Accounts for units per administration and administrations per day.
 * Returns { isComplete, administrationsPerDay, unitsPerAdministration, totalUnitsPerDay, durationDays, derivedUnits, error }
 */
export function parseDosageSchedule(frequency, duration) {
  if (!frequency || typeof frequency !== 'string' || !frequency.trim()) {
    return {
      isComplete: false,
      error: 'Dosage frequency instruction is missing or empty',
    };
  }

  if (!duration || typeof duration !== 'string' || !duration.trim()) {
    return {
      isComplete: false,
      error: 'Prescription duration is missing or empty',
    };
  }

  const freqClean = frequency.trim().toLowerCase();
  const durClean = duration.trim().toLowerCase();

  // 1. Detect units per administration (e.g. "2 tablets twice daily", "2 caps 1-0-1", "1 tablet")
  let unitsPerAdmin = 1;
  const adminMatch = freqClean.match(/(\d+)\s*(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules|unit|units)\b/);
  if (adminMatch && parseInt(adminMatch[1], 10) > 0) {
    unitsPerAdmin = parseInt(adminMatch[1], 10);
  }

  // 2. Parse administrations per day
  let adminsPerDay = null;

  // Pattern d-d-d (e.g. "1-0-1", "1-1-1", "2-0-2", "0-0-1", "1-0-0")
  const ddMatch = freqClean.match(/\b(\d+)\s*[-/]\s*(\d+)\s*[-/]\s*(\d+)\b/);
  if (ddMatch) {
    const morning = parseInt(ddMatch[1], 10);
    const afternoon = parseInt(ddMatch[2], 10);
    const night = parseInt(ddMatch[3], 10);
    // If numbers in slot indicate units directly (e.g. 2-0-2 = 4 units/day)
    adminsPerDay = morning + afternoon + night;
    // When d-d-d already specifies exact quantities per slot, unitsPerAdmin is 1
    unitsPerAdmin = 1;
  } else if (freqClean.match(/\b(?:four|4)\s*(?:times?\s*)?(?:a\s*day|daily)\b/) || freqClean.includes('qid')) {
    adminsPerDay = 4;
  } else if (freqClean.match(/\b(?:thrice|three|3)\s*(?:times?\s*)?(?:a\s*day|daily)\b/) || freqClean.includes('tds') || freqClean.includes('tid')) {
    adminsPerDay = 3;
  } else if (freqClean.match(/\b(?:twice|two|2)\s*(?:times?\s*)?(?:a\s*day|daily)\b/) || freqClean.includes('bd') || freqClean.includes('bid')) {
    adminsPerDay = 2;
  } else if (freqClean.match(/\b(?:once|one|1)\s*(?:times?\s*)?(?:a\s*day|daily)\b/) || freqClean.includes('od') || freqClean.match(/\b(?:daily|every day)\b/)) {
    adminsPerDay = 1;
  } else if (freqClean.includes('every 12 hours') || freqClean.includes('q12h')) {
    adminsPerDay = 2;
  } else if (freqClean.includes('every 8 hours') || freqClean.includes('q8h')) {
    adminsPerDay = 3;
  } else if (freqClean.includes('every 6 hours') || freqClean.includes('q6h')) {
    adminsPerDay = 4;
  } else if (freqClean.includes('every 24 hours') || freqClean.includes('q24h')) {
    adminsPerDay = 1;
  } else if (
    freqClean.includes('after lunch') ||
    freqClean.includes('before lunch') ||
    freqClean.includes('after breakfast') ||
    freqClean.includes('before breakfast') ||
    freqClean.includes('after dinner') ||
    freqClean.includes('before dinner') ||
    freqClean.includes('bedtime') ||
    freqClean.includes('at night')
  ) {
    // Single named administration timing without additional schedule
    adminsPerDay = 1;
  }

  if (adminsPerDay == null || adminsPerDay <= 0) {
    return {
      isComplete: false,
      error: `Ambiguous or unparseable dosage schedule: "${frequency}"`,
    };
  }

  // 3. Parse duration in days
  let durationDays = null;
  const dayMatch = durClean.match(/(\d+)\s*(?:day|days|d)\b/);
  const weekMatch = durClean.match(/(\d+)\s*(?:week|weeks|wk|wks|w)\b/);
  const monthMatch = durClean.match(/(\d+)\s*(?:month|months|m)\b/);

  if (dayMatch && parseInt(dayMatch[1], 10) > 0) {
    durationDays = parseInt(dayMatch[1], 10);
  } else if (weekMatch && parseInt(weekMatch[1], 10) > 0) {
    durationDays = parseInt(weekMatch[1], 10) * 7;
  } else if (monthMatch && parseInt(monthMatch[1], 10) > 0) {
    durationDays = parseInt(monthMatch[1], 10) * 30;
  } else {
    const rawNum = durClean.match(/\b(\d+)\b/);
    if (rawNum && parseInt(rawNum[1], 10) > 0) {
      durationDays = parseInt(rawNum[1], 10);
    }
  }

  if (durationDays == null || durationDays <= 0) {
    return {
      isComplete: false,
      error: `Ambiguous or unparseable duration: "${duration}"`,
    };
  }

  const totalUnitsPerDay = adminsPerDay * unitsPerAdmin;
  const derivedUnits = totalUnitsPerDay * durationDays;

  return {
    isComplete: true,
    administrationsPerDay: adminsPerDay,
    unitsPerAdministration: unitsPerAdmin,
    totalUnitsPerDay,
    durationDays,
    derivedUnits,
    error: null,
  };
}

/**
 * Resolves the actual prescribed quantity.
 * Primary source: explicit total quantity from prescription.
 * Secondary source: structured dosage schedule (units/day * days).
 * Never infers or invents values if ambiguous.
 */
export function resolvePrescribedQuantity(item) {
  if (!item) {
    return {
      prescribedUnits: null,
      source: 'NONE',
      isAmbiguous: true,
      reviewReason: 'Missing prescription item',
    };
  }

  // 1. Primary Source: Explicit total quantity stated in prescription/OCR
  if (item.quantity != null && Number(item.quantity) > 0) {
    return {
      prescribedUnits: Math.round(Number(item.quantity)),
      source: 'EXPLICIT_PRESCRIPTION',
      isAmbiguous: false,
      reviewReason: null,
    };
  }

  // 2. Secondary Source: Structured dosage instructions
  const schedule = parseDosageSchedule(item.frequency, item.duration);
  if (schedule.isComplete && schedule.derivedUnits > 0) {
    return {
      prescribedUnits: schedule.derivedUnits,
      source: 'DERIVED_DOSAGE',
      isAmbiguous: false,
      reviewReason: null,
      schedule,
    };
  }

  // 3. Ambiguous/Missing: Flag for pharmacist review instead of guessing
  return {
    prescribedUnits: null,
    source: 'UNSPECIFIED',
    isAmbiguous: true,
    reviewReason: schedule.error || 'Prescription quantity and dosage instructions are missing or ambiguous — pharmacist verification required',
  };
}

/**
 * Universal Item Pricing Engine.
 *
 * Supported price bases:
 * - 'PACK': Verified price per pack. requiredPacks = Math.ceil(requiredUnits / unitsPerPack)
 *           finalPrice = requiredPacks * verifiedPricePerPack
 * - 'PER_UNIT': Verified price per unit. finalPrice = requiredUnits * verifiedPricePerUnit
 * - 'WHOLE_ORDER': Verified price covering entire required quantity directly without multiplying.
 */
export function calculateItemPricing({
  prescribedUnits,
  verifiedPrice,
  packSize,
  priceBasis = 'PACK',
}) {
  if (prescribedUnits == null || prescribedUnits <= 0) {
    return {
      isValid: false,
      error: 'Prescribed units must be a positive integer',
      prescribedUnits: 0,
      requiredPacks: 0,
      suppliedUnits: 0,
      finalPrice: 0,
    };
  }

  if (verifiedPrice == null || verifiedPrice <= 0) {
    return {
      isValid: false,
      error: 'Verified price must be greater than zero',
      prescribedUnits,
      requiredPacks: 0,
      suppliedUnits: 0,
      finalPrice: 0,
    };
  }

  const units = Math.round(prescribedUnits);
  const normalizedBasis = (priceBasis || 'PACK').toUpperCase();

  if (normalizedBasis === 'PER_UNIT') {
    const finalPrice = roundCurrency(units * verifiedPrice);
    return {
      isValid: true,
      prescribedUnits: units,
      unitsPerPack: 1,
      requiredPacks: 1,
      suppliedUnits: units,
      verifiedPricePerUnit: verifiedPrice,
      unitPrice: verifiedPrice,
      finalPrice,
      priceBasis: 'PER_UNIT',
      roundingApplied: false,
      error: null,
    };
  }

  if (normalizedBasis === 'WHOLE_ORDER') {
    const finalPrice = roundCurrency(verifiedPrice);
    return {
      isValid: true,
      prescribedUnits: units,
      unitsPerPack: units,
      requiredPacks: 1,
      suppliedUnits: units,
      verifiedWholeOrderPrice: verifiedPrice,
      unitPrice: verifiedPrice,
      finalPrice,
      priceBasis: 'WHOLE_ORDER',
      roundingApplied: false,
      error: null,
    };
  }

  // Default: 'PACK' basis
  const unitsPerPack = parsePackUnits(packSize);
  if (!unitsPerPack || unitsPerPack <= 0) {
    return {
      isValid: false,
      error: `Missing or unparseable pack size "${packSize}" for pack-based pricing`,
      prescribedUnits: units,
      requiredPacks: 0,
      suppliedUnits: 0,
      finalPrice: 0,
    };
  }

  const requiredPacks = Math.ceil(units / unitsPerPack);
  const suppliedUnits = requiredPacks * unitsPerPack;
  const finalPrice = roundCurrency(requiredPacks * verifiedPrice);

  return {
    isValid: true,
    prescribedUnits: units,
    unitsPerPack,
    requiredPacks,
    suppliedUnits,
    verifiedPricePerPack: verifiedPrice,
    unitPrice: verifiedPrice, // Price per individual purchase pack
    finalPrice,
    priceBasis: 'PACK',
    roundingApplied: suppliedUnits > units,
    error: null,
  };
}

/**
 * Universal Cart and Order Totals Calculation.
 * Calculates subtotals and total exactly once using the shared pricing engine.
 */
export function calculateOrderTotals(prescriptionItems = [], otcItems = [], deliveryCharge = 30) {
  let prescriptionSubtotal = 0;
  const calculatedItems = [];

  for (const item of prescriptionItems) {
    let verifiedPrice = null;
    let packSize = item.packSize;
    let priceBasis = item.priceBasis || 'PACK';
    let providerName = 'MediLoop Catalogue';

    if (item.selectedPriceOption === 'PHARMACY' && item.selectedOffer && item.selectedOffer.available) {
      verifiedPrice = item.selectedOffer.price;
      packSize = item.selectedOffer.packSize || item.packSize;
      providerName = item.selectedOffer.provider;
      priceBasis = item.selectedOffer.priceBasis || 'PACK';
    } else if (item.selectedPriceOption === 'CATALOGUE' && item.matched) {
      verifiedPrice = item.cataloguePrice;
      packSize = item.packSize;
      providerName = 'MediLoop Catalogue';
      priceBasis = item.priceBasis || 'PACK';
    }

    // Determine prescribed quantity
    const qtyRes = resolvePrescribedQuantity(item);
    const prescribedUnits = qtyRes.prescribedUnits;

    if (verifiedPrice != null && verifiedPrice > 0 && prescribedUnits != null && prescribedUnits > 0) {
      const pricing = calculateItemPricing({
        prescribedUnits,
        verifiedPrice,
        packSize,
        priceBasis,
      });

      if (pricing.isValid) {
        prescriptionSubtotal = roundCurrency(prescriptionSubtotal + pricing.finalPrice);
        calculatedItems.push({
          ...item,
          pricing,
          prescribedUnits: pricing.prescribedUnits,
          requiredPacks: pricing.requiredPacks,
          suppliedUnits: pricing.suppliedUnits,
          finalPrice: pricing.finalPrice,
          unitPrice: pricing.unitPrice,
          provider: providerName,
        });
      }
    }
  }

  let otcSubtotal = 0;
  for (const otc of otcItems) {
    const qty = otc.quantity && otc.quantity > 0 ? otc.quantity : 1;
    const price = otc.price && otc.price > 0 ? otc.price : 0;
    otcSubtotal = roundCurrency(otcSubtotal + (qty * price));
  }

  const subtotal = roundCurrency(prescriptionSubtotal + otcSubtotal);
  const deliveryFee = subtotal > 0 ? roundCurrency(deliveryCharge) : 0;
  const orderTotal = roundCurrency(subtotal + deliveryFee);

  return {
    calculatedItems,
    prescriptionSubtotal,
    otcSubtotal,
    subtotal,
    deliveryCharge: deliveryFee,
    orderTotal,
    isOrderable: subtotal > 0 && calculatedItems.length === prescriptionItems.length,
  };
}

/**
 * Regulatory NPPA ceiling price validator.
 * Validates that official regulatory source/notification, formulation, and effective date are verified.
 * Returns { isVerified: boolean, ceilingPrice, notification, effectiveDate, unit, reason }
 */
export function verifyNppaReference(item) {
  if (!item) return { isVerified: false, reason: 'No item provided' };

  const ceiling = item.nppaCeilingPrice != null && Number(item.nppaCeilingPrice) > 0 ? Number(item.nppaCeilingPrice) : null;
  if (!ceiling) {
    return {
      isVerified: false,
      reason: 'NPPA reference requires verification',
    };
  }

  // Check official regulatory metadata
  const hasNotification = Boolean(
    item.nppaNotificationNumber ||
    (item.priceSource && /S\.O\.|DPCO|Gazette/i.test(item.priceSource))
  );

  const hasEffectiveDate = Boolean(
    item.nppaEffectiveDate ||
    (item.priceSource && /(Eff:|202\d)/i.test(item.priceSource))
  );

  if (!hasNotification || !hasEffectiveDate) {
    return {
      isVerified: false,
      reason: 'NPPA reference requires verification',
    };
  }

  const notification = item.nppaNotificationNumber || (item.priceSource?.match(/S\.O\.\s*[^,()]+/i)?.[0] || 'DPCO Order');
  const unit = item.dosageForm ? item.dosageForm.toLowerCase() : 'unit';

  return {
    isVerified: true,
    ceilingPrice: ceiling,
    notification,
    effectiveDate: item.nppaEffectiveDate || null,
    unit,
    reason: null,
  };
}

/**
 * Calculates independent catalogue and pharmacy offer pricing for an extracted medicine row.
 * Ensures catalogue pricing and NPPA references are never overwritten or replaced when an external pharmacy is selected.
 */
export function calculateMedicineRowPricing(item) {
  if (!item) return null;

  const qtyRes = resolvePrescribedQuantity(item);
  const prescribedUnits = qtyRes.prescribedUnits || (item.quantity > 0 ? Math.round(item.quantity) : null);

  // 1. Independent Catalogue Calculation
  const cataloguePricePerPack = (item.matched && item.cataloguePrice != null && item.cataloguePrice > 0)
    ? item.cataloguePrice
    : null;
  const cataloguePackSize = item.packSize || '10 Tablets';
  const catalogueUnitsPerPack = parsePackUnits(cataloguePackSize) || 10;

  const cataloguePricing = (cataloguePricePerPack != null && prescribedUnits != null && prescribedUnits > 0)
    ? calculateItemPricing({
        prescribedUnits,
        verifiedPrice: cataloguePricePerPack,
        packSize: cataloguePackSize,
        priceBasis: item.priceBasis || 'PACK',
      })
    : null;

  const catalogueCalculatedTotal = cataloguePricing?.isValid ? cataloguePricing.finalPrice : null;
  const catalogueRequiredPacks = cataloguePricing?.requiredPacks ?? (prescribedUnits ? Math.ceil(prescribedUnits / catalogueUnitsPerPack) : 1);
  const catalogueSuppliedUnits = cataloguePricing?.suppliedUnits ?? (catalogueRequiredPacks * catalogueUnitsPerPack);

  // 2. Regulatory NPPA Reference
  const nppaVerification = verifyNppaReference(item);
  const nppaCeilingPricePerUnit = item.nppaCeilingPrice != null ? Number(item.nppaCeilingPrice) : null;

  // 3. Independent Selected Pharmacy Offer Calculation
  const isPharmacySelected = item.selectedPriceOption === 'PHARMACY' && Boolean(item.selectedOffer) && (item.selectedOffer.available ?? true);
  const selectedProvider = isPharmacySelected ? (item.selectedOffer.provider || item.pharmacyProvider) : null;
  const selectedOfferPricePerPack = isPharmacySelected ? (item.selectedOffer.price ?? null) : null;
  const selectedOfferPackSize = isPharmacySelected ? (item.selectedOffer.packSize || item.packSize || '10 Tablets') : null;
  const selectedOfferUnitsPerPack = selectedOfferPackSize ? (parsePackUnits(selectedOfferPackSize) || 10) : null;

  const selectedOfferPricing = (isPharmacySelected && selectedOfferPricePerPack != null && prescribedUnits != null && prescribedUnits > 0)
    ? calculateItemPricing({
        prescribedUnits,
        verifiedPrice: selectedOfferPricePerPack,
        packSize: selectedOfferPackSize,
        priceBasis: item.selectedOffer.priceBasis || 'PACK',
      })
    : null;

  const selectedOfferCalculatedTotal = selectedOfferPricing?.isValid ? selectedOfferPricing.finalPrice : null;
  const selectedOfferRequiredPacks = selectedOfferPricing?.requiredPacks ?? (prescribedUnits && selectedOfferUnitsPerPack ? Math.ceil(prescribedUnits / selectedOfferUnitsPerPack) : 1);
  const selectedOfferSuppliedUnits = selectedOfferPricing?.suppliedUnits ?? (selectedOfferRequiredPacks * (selectedOfferUnitsPerPack || 10));

  // 4. Active selection resolution
  const activePriceOption = item.selectedPriceOption || (cataloguePricePerPack != null ? 'CATALOGUE' : null);
  const activeCalculatedTotal = isPharmacySelected ? selectedOfferCalculatedTotal : catalogueCalculatedTotal;
  const activePricing = isPharmacySelected ? selectedOfferPricing : cataloguePricing;
  const activeProvider = isPharmacySelected ? selectedProvider : 'MediLoop Catalogue';
  const activePackSize = isPharmacySelected ? selectedOfferPackSize : cataloguePackSize;
  const activeUnitsPerPack = isPharmacySelected ? selectedOfferUnitsPerPack : catalogueUnitsPerPack;
  const activeUnitPrice = isPharmacySelected ? selectedOfferPricePerPack : cataloguePricePerPack;
  const activeRequiredPacks = isPharmacySelected ? selectedOfferRequiredPacks : catalogueRequiredPacks;
  const activeSuppliedUnits = isPharmacySelected ? selectedOfferSuppliedUnits : catalogueSuppliedUnits;
  const activePriceBasis = isPharmacySelected ? (item.selectedOffer?.priceBasis || 'PACK') : (item.priceBasis || 'PACK');

  const unitLabel = item.dosageForm ? item.dosageForm.toLowerCase() : 'unit';
  let calculationStr = '';
  let formulaStr = null;

  if (activePriceBasis === 'PACK' && activeUnitPrice != null && activeRequiredPacks != null) {
    formulaStr = `ceil(${prescribedUnits} / ${activeUnitsPerPack}) = ${activeRequiredPacks} pack${activeRequiredPacks > 1 ? 's' : ''}`;
    calculationStr = `${activeRequiredPacks} pack${activeRequiredPacks > 1 ? 's' : ''} × ₹${roundCurrency(activeUnitPrice).toFixed(2)} = ₹${roundCurrency(activeCalculatedTotal).toFixed(2)}`;
  } else if (activePriceBasis === 'PER_UNIT' && activeUnitPrice != null && prescribedUnits != null) {
    calculationStr = `${prescribedUnits} ${unitLabel}s × ₹${roundCurrency(activeUnitPrice).toFixed(2)} = ₹${roundCurrency(activeCalculatedTotal).toFixed(2)}`;
  } else if (activeCalculatedTotal != null) {
    calculationStr = `₹${roundCurrency(activeCalculatedTotal).toFixed(2)} (Fixed Whole Order Rate)`;
  }

  const activeBreakdown = {
    provider: activeProvider,
    packSize: activePackSize,
    unitsPerPack: activeUnitsPerPack,
    unitPrice: activeUnitPrice,
    requiredPacks: activeRequiredPacks,
    suppliedUnits: activeSuppliedUnits,
    finalPrice: activeCalculatedTotal,
    priceBasis: activePriceBasis,
    calculationStr,
    formulaStr,
    prescribedUnits,
    unitLabel,
  };

  return {
    prescribedUnits,
    isAmbiguousQuantity: qtyRes.isAmbiguous,
    reviewReason: qtyRes.reviewReason,

    // Separate catalogue fields
    cataloguePricePerPack,
    cataloguePackSize,
    catalogueUnitsPerPack,
    catalogueCalculatedTotal,
    catalogueRequiredPacks,
    catalogueSuppliedUnits,
    cataloguePricing,
    isCatalogueVerified: Boolean(cataloguePricePerPack != null && cataloguePricing?.isValid),

    // Separate NPPA reference fields
    nppaVerification,
    nppaCeilingPricePerUnit,

    // Separate selected external pharmacy fields
    isPharmacySelected,
    selectedProvider,
    selectedOfferPricePerPack,
    selectedOfferPackSize,
    selectedOfferUnitsPerPack,
    selectedOfferCalculatedTotal,
    selectedOfferRequiredPacks,
    selectedOfferSuppliedUnits,
    selectedOfferPricing,

    // Active selection metadata
    activePriceOption,
    activeCalculatedTotal,
    activeBreakdown,
  };
}
