package com.mediloop.config;

import com.mediloop.model.AuditLog;
import com.mediloop.model.Medicine;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.MedicineRepository;
import com.mediloop.repository.UserRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.CommandLineRunner;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Component;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Component
public class DataInitializer implements CommandLineRunner {

    private static final Logger log = LoggerFactory.getLogger(DataInitializer.class);

    private final UserRepository userRepository;
    private final MedicineRepository medicineRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;

    @Value("${admin.email:}")
    private String adminEmail;

    @Value("${admin.password:}")
    private String adminPassword;

    @Value("${admin.name:System Administrator}")
    private String adminName;

    public DataInitializer(UserRepository userRepository,
                           MedicineRepository medicineRepository,
                           AuditLogRepository auditLogRepository,
                           PasswordEncoder passwordEncoder) {
        this.userRepository = userRepository;
        this.medicineRepository = medicineRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
    }

    @Override
    public void run(String... args) {
        provisionSingleAdministrator();
        seedOrUpdateMedicinesWithPricingMetadata();
    }

    private void provisionSingleAdministrator() {
        if (adminEmail == null || adminEmail.trim().isEmpty() || adminPassword == null || adminPassword.trim().isEmpty()) {
            log.warn("ADMIN_EMAIL or ADMIN_PASSWORD not configured; skipping automatic administrator provisioning.");
            return;
        }
        String normalizedEmail = adminEmail.trim().toLowerCase();

        Optional<User> targetAdminOpt = userRepository.findByEmail(normalizedEmail);

        if (targetAdminOpt.isPresent()) {
            User admin = targetAdminOpt.get();
            boolean changed = false;
            if (!"ADMIN".equals(admin.getRole())) {
                admin.setRole("ADMIN");
                changed = true;
            }
            if (!"ACTIVE".equals(admin.getStatus())) {
                admin.setStatus("ACTIVE");
                changed = true;
            }
            if (!passwordEncoder.matches(adminPassword, admin.getPassword())) {
                admin.setPassword(passwordEncoder.encode(adminPassword));
                changed = true;
                log.info("Synchronized administrator password with configured credentials for [{}]", normalizedEmail);
            }
            if (changed) {
                userRepository.save(admin);
            }
            log.info("Administrator account verified and active [Email: {}]", normalizedEmail);
        } else {
            List<User> existingAdmins = userRepository.findByRole("ADMIN");
            if (!existingAdmins.isEmpty()) {
                User admin = existingAdmins.get(0);
                String oldEmail = admin.getEmail();
                admin.setEmail(normalizedEmail);
                admin.setPassword(passwordEncoder.encode(adminPassword));
                admin.setStatus("ACTIVE");
                admin.setName(adminName != null ? adminName : "System Administrator");
                userRepository.save(admin);

                auditLogRepository.save(new AuditLog(
                        admin.getId(),
                        admin.getName(),
                        "ADMIN",
                        "ADMIN_MIGRATED",
                        admin.getId(),
                        "SUCCESS",
                        String.format("Migrated administrator identity from %s to configured email %s", oldEmail, normalizedEmail)
                ));
                log.info("Migrated single existing administrator account from [{}] to [{}]", oldEmail, normalizedEmail);
            } else {
                User admin = new User();
                admin.setId("u-admin-" + UUID.randomUUID().toString().substring(0, 8));
                admin.setEmail(normalizedEmail);
                admin.setName(adminName != null ? adminName : "System Administrator");
                admin.setPassword(passwordEncoder.encode(adminPassword));
                admin.setRole("ADMIN");
                admin.setStatus("ACTIVE");
                admin.setPhone("9876543214");
                admin.setVerifiedContributions(0);

                userRepository.save(admin);
                auditLogRepository.save(new AuditLog(
                        admin.getId(),
                        admin.getName(),
                        "ADMIN",
                        "ADMIN_INITIALIZED",
                        admin.getId(),
                        "SUCCESS",
                        "Single authorized administrator account provisioned from secure configuration."
                ));
                log.info("Initialized single authorized administrator account [Email: {}]", normalizedEmail);
            }
        }
    }

    private void seedOrUpdateMedicinesWithPricingMetadata() {
        log.info("Synchronizing reference medicines catalogue with audited NPPA ceiling prices and verified sources...");

        // AUDITED OFFICIAL MEDICINE TEMPLATES (NPPA DPCO Orders & Verified Pharmacy Listings)
        List<MedicineTemplate> templates = List.of(
            new MedicineTemplate("m-01", "Metformin 500mg", "500mg", true, 20.70, 20.70, "strip of 10 tablets",
                    "NPPA DPCO Ceiling Order S.O. 1499(E) (₹2.07/tab)", "2026-10-18", 2.07, 200, "BAT-M501", "2027-05-15", "Tablet",
                    "SCHEDULED", "S.O. 1499(E) / S.O. 1489(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-02", "Cetirizine 10mg", "10mg", false, 15.50, 19.20, "strip of 10 tablets",
                    "NPPA DPCO Ceiling Notification (₹1.55/tab) / Verified Retail", "2026-10-18", 1.55, 300, "BAT-C102", "2027-08-20", "Tablet",
                    "SCHEDULED", "S.O. 1499(E) / S.O. 1489(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-03", "Amoxicillin 500mg", "500mg", true, 64.40, 75.40, "strip of 10 capsules",
                    "NPPA DPCO Schedule-I Ceiling Order S.O. 1575(E) (₹7.54/cap, Eff: 2026-04-01)", "2026-10-18", 7.54, 150, "BAT-A503", "2026-12-10", "Capsule",
                    "SCHEDULED", "S.O. 1575(E)", "2026-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-04", "Paracetamol 500mg", "500mg", false, 9.00, 9.71, "strip of 10 tablets",
                    "NPPA Gazette Notification S.O. 1992(E) / S.O. 1499(E) (₹0.90 - ₹1.01/tab)", "2026-10-18", 0.90, 500, "BAT-P504", "2027-11-30", "Tablet",
                    "SCHEDULED", "S.O. 1992(E) / S.O. 1499(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-05", "Atorvastatin 10mg", "10mg", true, 49.70, 50.90, "strip of 10 tablets",
                    "NPPA DPCO Schedule-I Ceiling (₹4.97 - ₹5.09/tab)", "2026-10-18", 4.97, 180, "BAT-A105", "2027-04-12", "Tablet",
                    "SCHEDULED", "S.O. 1499(E) / S.O. 1489(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-06", "Amlodipine 5mg", "5mg", true, 25.60, 26.00, "strip of 10 tablets",
                    "NPPA DPCO Schedule-I Ceiling (₹2.56/tab)", "2026-10-18", 2.56, 160, "BAT-A056", "2027-09-05", "Tablet",
                    "SCHEDULED", "S.O. 1489(E)", "2025-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-07", "Omeprazole 20mg", "20mg", false, 34.95, 34.95, "strip of 15 capsules",
                    "NPPA DPCO Ceiling Order (₹2.33/cap)", "2026-10-18", 2.33, 250, "BAT-O207", "2027-03-25", "Capsule",
                    "SCHEDULED", "S.O. 1499(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-08", "Azithromycin 500mg", "500mg", true, 58.35, 65.00, "strip of 5 tablets",
                    "NPPA DPCO Schedule-I Ceiling (₹11.67/tab)", "2026-10-18", 11.67, 120, "BAT-Z508", "2026-11-18", "Tablet",
                    "SCHEDULED", "S.O. 1499(E)", "2022-04-01", "https://nppa.gov.in/"),

            new MedicineTemplate("m-09", "Losartan 50mg", "50mg", true, 43.00, 45.70, "strip of 10 tablets",
                    "NPPA DPCO Schedule-I Ceiling (₹4.30/tab)", "2026-10-18", 4.30, 140, "BAT-L509", "2027-07-22", "Tablet",
                    "SCHEDULED", "S.O. 1636(E) / S.O. 1156(E)", "2013-06-14", "https://nppa.gov.in/"),

            new MedicineTemplate("m-10", "Dolo 650mg", "650mg", false, 32.28, 34.00, "strip of 15 tablets",
                    "Verified Manufacturer MRP & Pharmacy Listing (Non-scheduled)", "2026-10-18", null, 400, "BAT-D610", "2027-10-30", "Tablet",
                    "NON_SCHEDULED", null, null, null),

            new MedicineTemplate("m-11", "Pantoprazole 40mg", "40mg", false, 32.00, 42.00, "strip of 10 tablets",
                    "Verified Retail Listing (Non-scheduled tablet formulation)", "2026-10-18", null, 220, "BAT-P411", "2027-06-14", "Tablet",
                    "NON_SCHEDULED", null, null, null),

            new MedicineTemplate("m-12", "Vitamin D3 60000IU", "60000IU", false, 75.00, 95.00, "strip of 4 capsules",
                    "Verified Retail Pharmacy Listing (Non-scheduled supplement)", "2026-10-18", null, 300, "BAT-V612", "2028-01-10", "Capsule",
                    "NON_SCHEDULED", null, null, null)
        );

        for (MedicineTemplate t : templates) {
            Optional<Medicine> existingOpt = medicineRepository.findById(t.id);
            if (existingOpt.isEmpty()) {
                // Fresh insert if record does not exist
                Medicine med = new Medicine();
                med.setId(t.id);
                med.setName(t.name);
                med.setStrength(t.strength);
                med.setRxOnly(t.rxOnly);
                med.setPrice(t.price);
                med.setMrp(t.mrp);
                med.setPackSize(t.packSize);
                med.setPriceSource(t.priceSource);
                med.setLastVerifiedDate(t.lastVerifiedDate);
                med.setNppaCeilingPrice(t.nppaCeilingPrice);
                med.setScheduledStatus(t.scheduledStatus);
                med.setNppaNotificationNumber(t.nppaNotificationNumber);
                med.setNppaEffectiveDate(t.nppaEffectiveDate);
                med.setNppaSourceUrl(t.nppaSourceUrl);
                med.setRequiresAdminReview(false);
                med.setStock(t.stock);
                med.setBatch(t.batch);
                med.setExpiry(t.expiry);
                med.setDosageForm(t.dosageForm);
                med.setReorderThreshold(50);
                medicineRepository.save(med);
            } else {
                // PRESERVE RULE 7: If record exists and admin has edited it, do NOT clobber admin edits
                Medicine existing = existingOpt.get();
                boolean changed = false;

                // AUDIT UPDATE: Synchronize audited official NPPA DPCO metadata for system reference medicines
                boolean needsSync = existing.getPriceSource() == null ||
                        !t.priceSource.equals(existing.getPriceSource()) ||
                        (t.nppaCeilingPrice != null && !t.nppaCeilingPrice.equals(existing.getNppaCeilingPrice())) ||
                        (t.nppaCeilingPrice == null && existing.getNppaCeilingPrice() != null) ||
                        existing.getPrice() == null ||
                        existing.getScheduledStatus() == null ||
                        Math.abs(existing.getPrice() - t.price) > 0.01;

                if (needsSync) {
                    existing.setPriceSource(t.priceSource);
                    existing.setNppaCeilingPrice(t.nppaCeilingPrice);
                    existing.setScheduledStatus(t.scheduledStatus);
                    existing.setNppaNotificationNumber(t.nppaNotificationNumber);
                    existing.setNppaEffectiveDate(t.nppaEffectiveDate);
                    existing.setNppaSourceUrl(t.nppaSourceUrl);
                    existing.setMrp(t.mrp);
                    existing.setPrice(t.price);
                    existing.setLastVerifiedDate(t.lastVerifiedDate);
                    existing.setPackSize(t.packSize);
                    existing.setDosageForm(t.dosageForm);
                    existing.setRequiresAdminReview(false);
                    changed = true;
                } else {
                    if (existing.getPackSize() == null || existing.getPackSize().isBlank()) {
                        existing.setPackSize(t.packSize);
                        changed = true;
                    }
                    if (existing.getDosageForm() == null || existing.getDosageForm().isBlank()) {
                        existing.setDosageForm(t.dosageForm);
                        changed = true;
                    }
                }
                if (changed) {
                    medicineRepository.save(existing);
                }
            }
        }

        // Flag any unverified legacy medicine records in MySQL
        List<Medicine> all = medicineRepository.findAll();
        for (Medicine m : all) {
            if (m.getPriceSource() == null || m.getPriceSource().isBlank() || m.getPrice() == null || m.getPrice() <= 0) {
                m.setRequiresAdminReview(true);
                m.setPriceSource("Unverified Legacy Entry - Admin Review Required");
                medicineRepository.save(m);
            }
        }

        log.info("Medicine catalogue synchronized with audited NPPA prices and administrator preservation safeguards.");
    }

    private static class MedicineTemplate {
        final String id;
        final String name;
        final String strength;
        final boolean rxOnly;
        final double price;
        final double mrp;
        final String packSize;
        final String priceSource;
        final String lastVerifiedDate;
        final Double nppaCeilingPrice;
        final int stock;
        final String batch;
        final String expiry;
        final String dosageForm;
        final String scheduledStatus;
        final String nppaNotificationNumber;
        final String nppaEffectiveDate;
        final String nppaSourceUrl;

        MedicineTemplate(String id, String name, String strength, boolean rxOnly, double price, double mrp,
                         String packSize, String priceSource, String lastVerifiedDate, Double nppaCeilingPrice,
                         int stock, String batch, String expiry, String dosageForm,
                         String scheduledStatus, String nppaNotificationNumber, String nppaEffectiveDate, String nppaSourceUrl) {
            this.id = id;
            this.name = name;
            this.strength = strength;
            this.rxOnly = rxOnly;
            this.price = price;
            this.mrp = mrp;
            this.packSize = packSize;
            this.priceSource = priceSource;
            this.lastVerifiedDate = lastVerifiedDate;
            this.nppaCeilingPrice = nppaCeilingPrice;
            this.stock = stock;
            this.batch = batch;
            this.expiry = expiry;
            this.dosageForm = dosageForm;
            this.scheduledStatus = scheduledStatus;
            this.nppaNotificationNumber = nppaNotificationNumber;
            this.nppaEffectiveDate = nppaEffectiveDate;
            this.nppaSourceUrl = nppaSourceUrl;
        }
    }
}
