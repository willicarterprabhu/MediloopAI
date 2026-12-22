package com.mediloop.service;

import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * MediLoop AI — Universal Shared Pricing Calculation Engine (Backend Service)
 *
 * Implements universal quantity-based and schedule-based pricing logic:
 * 1. Resolves prescribed quantity from explicit prescription total or structured dosage instructions (units/admin * admins/day * duration).
 * 2. Determines price basis (PACK, PER_UNIT, WHOLE_ORDER) strictly from verified source data.
 * 3. Applies verified pricing formulas:
 *    - PACK: requiredPacks = Math.ceil(requiredUnits / unitsPerPack)
 *            suppliedUnits = requiredPacks * unitsPerPack
 *            finalPrice = requiredPacks * verifiedPricePerPack
 *    - PER_UNIT: finalPrice = requiredUnits * verifiedPricePerUnit
 *    - WHOLE_ORDER: finalPrice = verifiedWholeOrderPrice (never duplicated)
 * 4. Ensures decimal-safe arithmetic and prevents duplicate multiplication.
 */
@Service
public class PricingEngine {

    private static final Pattern APOSTROPHE_PATTERN = Pattern.compile("(\\d+)\\s*['\u2019]?[sS]\\b");
    private static final Pattern UNIT_KEYWORD_PATTERN = Pattern.compile("(?i)(\\d+)\\s*(tab|tabs|tablet|tablets|cap|caps|capsule|capsules|unit|units|sachet|sachets|piece|pieces|vial|vials|strip|strips|bottle|bottles|ml|gm|g|mg)\\b");
    private static final Pattern OF_PATTERN = Pattern.compile("(?i)(?:strip|pack|bottle|box)\\s+of\\s+(\\d+)");
    private static final Pattern GENERAL_NUMBER_PATTERN = Pattern.compile("\\b(\\d+)\\b");

    private static final Pattern DDD_PATTERN = Pattern.compile("\\b(\\d+)\\s*[-/]\\s*(\\d+)\\s*[-/]\\s*(\\d+)\\b");
    private static final Pattern UNITS_PER_ADMIN_PATTERN = Pattern.compile("(?i)(\\d+)\\s*(?:tab|tabs|tablet|tablets|cap|caps|capsule|capsules|unit|units)\\b");

    private static final Pattern DAYS_PATTERN = Pattern.compile("(?i)(\\d+)\\s*(?:day|days|d)\\b");
    private static final Pattern WEEKS_PATTERN = Pattern.compile("(?i)(\\d+)\\s*(?:week|weeks|wk|wks|w)\\b");
    private static final Pattern MONTHS_PATTERN = Pattern.compile("(?i)(\\d+)\\s*(?:month|months|m)\\b");

    /**
     * Decimal-safe rounding to 2 decimal places.
     */
    public static double roundCurrency(Double amount) {
        if (amount == null || Double.isNaN(amount) || Double.isInfinite(amount)) {
            return 0.0;
        }
        return BigDecimal.valueOf(amount)
                .setScale(2, RoundingMode.HALF_UP)
                .doubleValue();
    }

    /**
     * Extracts integer unit count from packSize string.
     * Returns null if unparseable or non-positive.
     */
    public static Integer parsePackUnits(String packSizeStr) {
        if (packSizeStr == null || packSizeStr.trim().isEmpty()) {
            return null;
        }
        String str = packSizeStr.trim();

        Matcher apostropheMatcher = APOSTROPHE_PATTERN.matcher(str);
        if (apostropheMatcher.find()) {
            int val = Integer.parseInt(apostropheMatcher.group(1));
            if (val > 0) return val;
        }

        Matcher unitKeywordMatcher = UNIT_KEYWORD_PATTERN.matcher(str);
        if (unitKeywordMatcher.find()) {
            int val = Integer.parseInt(unitKeywordMatcher.group(1));
            if (val > 0) return val;
        }

        Matcher ofMatcher = OF_PATTERN.matcher(str);
        if (ofMatcher.find()) {
            int val = Integer.parseInt(ofMatcher.group(1));
            if (val > 0) return val;
        }

        Matcher generalMatcher = GENERAL_NUMBER_PATTERN.matcher(str);
        if (generalMatcher.find()) {
            int val = Integer.parseInt(generalMatcher.group(1));
            if (val > 0) return val;
        }

        return null;
    }

    /**
     * Parses structured dosage schedule and duration.
     */
    public static DosageScheduleResult parseDosageSchedule(String frequency, String duration) {
        if (frequency == null || frequency.trim().isEmpty()) {
            return DosageScheduleResult.error("Dosage frequency instruction is missing or empty");
        }
        if (duration == null || duration.trim().isEmpty()) {
            return DosageScheduleResult.error("Prescription duration is missing or empty");
        }

        String freqClean = frequency.trim().toLowerCase();
        String durClean = duration.trim().toLowerCase();

        int unitsPerAdmin = 1;
        Matcher adminMatcher = UNITS_PER_ADMIN_PATTERN.matcher(freqClean);
        if (adminMatcher.find()) {
            int val = Integer.parseInt(adminMatcher.group(1));
            if (val > 0) unitsPerAdmin = val;
        }

        Integer adminsPerDay = null;

        Matcher dddMatcher = DDD_PATTERN.matcher(freqClean);
        if (dddMatcher.find()) {
            int morning = Integer.parseInt(dddMatcher.group(1));
            int afternoon = Integer.parseInt(dddMatcher.group(2));
            int night = Integer.parseInt(dddMatcher.group(3));
            adminsPerDay = morning + afternoon + night;
            unitsPerAdmin = 1; // Explicit slot numbers represent exact counts
        } else if (freqClean.matches(".*\\b(?:four|4)\\s*(?:times?\\s*)?(?:a\\s*day|daily)\\b.*") || freqClean.contains("qid")) {
            adminsPerDay = 4;
        } else if (freqClean.matches(".*\\b(?:thrice|three|3)\\s*(?:times?\\s*)?(?:a\\s*day|daily)\\b.*") || freqClean.contains("tds") || freqClean.contains("tid")) {
            adminsPerDay = 3;
        } else if (freqClean.matches(".*\\b(?:twice|two|2)\\s*(?:times?\\s*)?(?:a\\s*day|daily)\\b.*") || freqClean.contains("bd") || freqClean.contains("bid")) {
            adminsPerDay = 2;
        } else if (freqClean.matches(".*\\b(?:once|one|1)\\s*(?:times?\\s*)?(?:a\\s*day|daily)\\b.*") || freqClean.contains("od") || freqClean.matches(".*\\b(?:daily|every day)\\b.*")) {
            adminsPerDay = 1;
        } else if (freqClean.contains("every 12 hours") || freqClean.contains("q12h")) {
            adminsPerDay = 2;
        } else if (freqClean.contains("every 8 hours") || freqClean.contains("q8h")) {
            adminsPerDay = 3;
        } else if (freqClean.contains("every 6 hours") || freqClean.contains("q6h")) {
            adminsPerDay = 4;
        } else if (freqClean.contains("every 24 hours") || freqClean.contains("q24h")) {
            adminsPerDay = 1;
        } else if (freqClean.contains("after lunch") || freqClean.contains("before lunch") ||
                freqClean.contains("after breakfast") || freqClean.contains("before breakfast") ||
                freqClean.contains("after dinner") || freqClean.contains("before dinner") ||
                freqClean.contains("bedtime") || freqClean.contains("at night")) {
            adminsPerDay = 1;
        }

        if (adminsPerDay == null || adminsPerDay <= 0) {
            return DosageScheduleResult.error("Ambiguous or unparseable dosage schedule: " + frequency);
        }

        Integer durationDays = null;
        Matcher dayMatcher = DAYS_PATTERN.matcher(durClean);
        Matcher weekMatcher = WEEKS_PATTERN.matcher(durClean);
        Matcher monthMatcher = MONTHS_PATTERN.matcher(durClean);

        if (dayMatcher.find()) {
            durationDays = Integer.parseInt(dayMatcher.group(1));
        } else if (weekMatcher.find()) {
            durationDays = Integer.parseInt(weekMatcher.group(1)) * 7;
        } else if (monthMatcher.find()) {
            durationDays = Integer.parseInt(monthMatcher.group(1)) * 30;
        } else {
            Matcher rawNum = GENERAL_NUMBER_PATTERN.matcher(durClean);
            if (rawNum.find()) {
                durationDays = Integer.parseInt(rawNum.group(1));
            }
        }

        if (durationDays == null || durationDays <= 0) {
            return DosageScheduleResult.error("Ambiguous or unparseable duration: " + duration);
        }

        int totalUnitsPerDay = adminsPerDay * unitsPerAdmin;
        int derivedUnits = totalUnitsPerDay * durationDays;

        return new DosageScheduleResult(true, adminsPerDay, unitsPerAdmin, totalUnitsPerDay, durationDays, derivedUnits, null);
    }

    /**
     * Resolves the actual prescribed quantity.
     * Primary source: explicit total quantity.
     * Secondary source: structured dosage schedule.
     */
    public static QuantityResult resolvePrescribedQuantity(Integer explicitQty, String frequency, String duration) {
        if (explicitQty != null && explicitQty > 0) {
            return new QuantityResult(explicitQty, "EXPLICIT_PRESCRIPTION", false, null);
        }

        DosageScheduleResult schedule = parseDosageSchedule(frequency, duration);
        if (schedule.isComplete() && schedule.getDerivedUnits() != null && schedule.getDerivedUnits() > 0) {
            return new QuantityResult(schedule.getDerivedUnits(), "DERIVED_DOSAGE", false, null);
        }

        return new QuantityResult(null, "UNSPECIFIED", true,
                schedule.getError() != null ? schedule.getError() : "Prescription quantity and dosage instructions missing or ambiguous");
    }

    /**
     * Universal Item Pricing Engine.
     */
    public static ItemPricingResult calculateItemPricing(Integer prescribedUnits, Double verifiedPrice, String packSize, String priceBasis) {
        if (prescribedUnits == null || prescribedUnits <= 0) {
            return ItemPricingResult.invalid("Prescribed units must be a positive integer");
        }
        if (verifiedPrice == null || verifiedPrice <= 0.0) {
            return ItemPricingResult.invalid("Verified price must be greater than zero");
        }

        String basis = (priceBasis != null && !priceBasis.trim().isEmpty())
                ? priceBasis.trim().toUpperCase() : "PACK";

        if ("PER_UNIT".equals(basis)) {
            double finalPrice = roundCurrency(prescribedUnits * verifiedPrice);
            return new ItemPricingResult(true, prescribedUnits, 1, 1, prescribedUnits,
                    verifiedPrice, verifiedPrice, finalPrice, "PER_UNIT", false, null);
        }

        if ("WHOLE_ORDER".equals(basis)) {
            double finalPrice = roundCurrency(verifiedPrice);
            return new ItemPricingResult(true, prescribedUnits, prescribedUnits, 1, prescribedUnits,
                    verifiedPrice, verifiedPrice, finalPrice, "WHOLE_ORDER", false, null);
        }

        // Default: PACK basis
        Integer unitsPerPack = parsePackUnits(packSize);
        if (unitsPerPack == null || unitsPerPack <= 0) {
            return ItemPricingResult.invalid("Missing or unparseable pack size '" + packSize + "' for pack-based pricing");
        }

        int requiredPacks = (int) Math.ceil((double) prescribedUnits / unitsPerPack);
        int suppliedUnits = requiredPacks * unitsPerPack;
        double finalPrice = roundCurrency(requiredPacks * verifiedPrice);

        return new ItemPricingResult(true, prescribedUnits, unitsPerPack, requiredPacks, suppliedUnits,
                verifiedPrice, verifiedPrice, finalPrice, "PACK", suppliedUnits > prescribedUnits, null);
    }

    // ── Supporting DTO Classes ────────────────────────────────────────────────

    public static class DosageScheduleResult {
        private final boolean complete;
        private final Integer administrationsPerDay;
        private final Integer unitsPerAdministration;
        private final Integer totalUnitsPerDay;
        private final Integer durationDays;
        private final Integer derivedUnits;
        private final String error;

        public DosageScheduleResult(boolean complete, Integer administrationsPerDay, Integer unitsPerAdministration,
                                    Integer totalUnitsPerDay, Integer durationDays, Integer derivedUnits, String error) {
            this.complete = complete;
            this.administrationsPerDay = administrationsPerDay;
            this.unitsPerAdministration = unitsPerAdministration;
            this.totalUnitsPerDay = totalUnitsPerDay;
            this.durationDays = durationDays;
            this.derivedUnits = derivedUnits;
            this.error = error;
        }

        public static DosageScheduleResult error(String error) {
            return new DosageScheduleResult(false, null, null, null, null, null, error);
        }

        public boolean isComplete() { return complete; }
        public Integer getAdministrationsPerDay() { return administrationsPerDay; }
        public Integer getUnitsPerAdministration() { return unitsPerAdministration; }
        public Integer getTotalUnitsPerDay() { return totalUnitsPerDay; }
        public Integer getDurationDays() { return durationDays; }
        public Integer getDerivedUnits() { return derivedUnits; }
        public String getError() { return error; }
    }

    public static class QuantityResult {
        private final Integer prescribedUnits;
        private final String source;
        private final boolean ambiguous;
        private final String reviewReason;

        public QuantityResult(Integer prescribedUnits, String source, boolean ambiguous, String reviewReason) {
            this.prescribedUnits = prescribedUnits;
            this.source = source;
            this.ambiguous = ambiguous;
            this.reviewReason = reviewReason;
        }

        public Integer getPrescribedUnits() { return prescribedUnits; }
        public String getSource() { return source; }
        public boolean isAmbiguous() { return ambiguous; }
        public String getReviewReason() { return reviewReason; }
    }

    public static class ItemPricingResult {
        private final boolean valid;
        private final Integer prescribedUnits;
        private final Integer unitsPerPack;
        private final Integer requiredPacks;
        private final Integer suppliedUnits;
        private final Double verifiedUnitPrice;
        private final Double unitPrice;
        private final Double finalPrice;
        private final String priceBasis;
        private final boolean roundingApplied;
        private final String error;

        public ItemPricingResult(boolean valid, Integer prescribedUnits, Integer unitsPerPack, Integer requiredPacks,
                                 Integer suppliedUnits, Double verifiedUnitPrice, Double unitPrice, Double finalPrice,
                                 String priceBasis, boolean roundingApplied, String error) {
            this.valid = valid;
            this.prescribedUnits = prescribedUnits;
            this.unitsPerPack = unitsPerPack;
            this.requiredPacks = requiredPacks;
            this.suppliedUnits = suppliedUnits;
            this.verifiedUnitPrice = verifiedUnitPrice;
            this.unitPrice = unitPrice;
            this.finalPrice = finalPrice;
            this.priceBasis = priceBasis;
            this.roundingApplied = roundingApplied;
            this.error = error;
        }

        public static ItemPricingResult invalid(String error) {
            return new ItemPricingResult(false, null, null, 0, 0,
                    null, null, 0.0, "UNKNOWN", false, error);
        }

        public boolean isValid() { return valid; }
        public Integer getPrescribedUnits() { return prescribedUnits; }
        public Integer getUnitsPerPack() { return unitsPerPack; }
        public Integer getRequiredPacks() { return requiredPacks; }
        public Integer getSuppliedUnits() { return suppliedUnits; }
        public Double getVerifiedUnitPrice() { return verifiedUnitPrice; }
        public Double getUnitPrice() { return unitPrice; }
        public Double getFinalPrice() { return finalPrice; }
        public String getPriceBasis() { return priceBasis; }
        public boolean isRoundingApplied() { return roundingApplied; }
        public String getError() { return error; }
    }
}
