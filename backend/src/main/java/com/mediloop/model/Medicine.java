package com.mediloop.model;

import jakarta.persistence.*;

@Entity
@Table(name = "medicines")
public class Medicine {

    @Id
    @Column(length = 64)
    private String id;

    @Column(nullable = false, length = 150)
    private String name;

    @Column(length = 60)
    private String strength;

    @Column(name = "rx_only")
    private Boolean rxOnly = false;

    @Column(nullable = false)
    private Double price;

    @Column(name = "mrp")
    private Double mrp;

    @Column(name = "pack_size", length = 60)
    private String packSize = "10 Tablets";

    @Column(name = "price_source", length = 100)
    private String priceSource = "Verified Pharmacy Listing";

    @Column(name = "last_verified_date", length = 30)
    private String lastVerifiedDate;

    @Column(name = "nppa_ceiling_price")
    private Double nppaCeilingPrice;

    @Column(name = "scheduled_status", length = 40)
    private String scheduledStatus = "SCHEDULED"; // "SCHEDULED" (DPCO Schedule-I) or "NON_SCHEDULED"

    @Column(name = "nppa_notification_number", length = 80)
    private String nppaNotificationNumber;

    @Column(name = "nppa_effective_date", length = 30)
    private String nppaEffectiveDate;

    @Column(name = "nppa_source_url", length = 255)
    private String nppaSourceUrl;

    @Column(name = "requires_admin_review")
    private Boolean requiresAdminReview = false;

    @Column(nullable = false)
    private Integer stock = 0;

    @Column(name = "dosage_form", length = 60)
    private String dosageForm = "Tablet";

    @Column(name = "reorder_threshold")
    private Integer reorderThreshold = 50;

    @Column(length = 60)
    private String batch;

    @Column(length = 30)
    private String expiry;

    public Medicine() {}

    public Medicine(String id, String name, String strength, Boolean rxOnly, Double price, Integer stock, String batch, String expiry) {
        this.id = id;
        this.name = name;
        this.strength = strength;
        this.rxOnly = rxOnly;
        this.price = price;
        this.stock = stock;
        this.batch = batch;
        this.expiry = expiry;
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getStrength() { return strength; }
    public void setStrength(String strength) { this.strength = strength; }

    public Boolean getRxOnly() { return rxOnly; }
    public void setRxOnly(Boolean rxOnly) { this.rxOnly = rxOnly; }

    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }

    public Double getMrp() { return mrp; }
    public void setMrp(Double mrp) { this.mrp = mrp; }

    public String getPackSize() { return packSize; }
    public void setPackSize(String packSize) { this.packSize = packSize; }

    public String getPriceSource() { return priceSource; }
    public void setPriceSource(String priceSource) { this.priceSource = priceSource; }

    public String getLastVerifiedDate() { return lastVerifiedDate; }
    public void setLastVerifiedDate(String lastVerifiedDate) { this.lastVerifiedDate = lastVerifiedDate; }

    public Double getNppaCeilingPrice() { return nppaCeilingPrice; }
    public void setNppaCeilingPrice(Double nppaCeilingPrice) { this.nppaCeilingPrice = nppaCeilingPrice; }

    public Boolean getRequiresAdminReview() { return requiresAdminReview; }
    public void setRequiresAdminReview(Boolean requiresAdminReview) { this.requiresAdminReview = requiresAdminReview; }

    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }

    public String getBatch() { return batch; }
    public void setBatch(String batch) { this.batch = batch; }

    public String getDosageForm() { return dosageForm; }
    public void setDosageForm(String dosageForm) { this.dosageForm = dosageForm; }

    public Integer getReorderThreshold() { return reorderThreshold; }
    public void setReorderThreshold(Integer reorderThreshold) { this.reorderThreshold = reorderThreshold; }

    public String getScheduledStatus() { return scheduledStatus; }
    public void setScheduledStatus(String scheduledStatus) { this.scheduledStatus = scheduledStatus; }

    public String getNppaNotificationNumber() { return nppaNotificationNumber; }
    public void setNppaNotificationNumber(String nppaNotificationNumber) { this.nppaNotificationNumber = nppaNotificationNumber; }

    public String getNppaEffectiveDate() { return nppaEffectiveDate; }
    public void setNppaEffectiveDate(String nppaEffectiveDate) { this.nppaEffectiveDate = nppaEffectiveDate; }

    public String getNppaSourceUrl() { return nppaSourceUrl; }
    public void setNppaSourceUrl(String nppaSourceUrl) { this.nppaSourceUrl = nppaSourceUrl; }

    public String getExpiry() { return expiry; }
    public void setExpiry(String expiry) { this.expiry = expiry; }
}
