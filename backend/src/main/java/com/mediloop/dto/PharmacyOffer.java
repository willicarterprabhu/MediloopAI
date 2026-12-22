package com.mediloop.dto;

public class PharmacyOffer {
    private String provider;          // "Tata 1mg", "Netmeds", "PharmEasy"
    private boolean available;
    private String productName;
    private String brand;
    private String packSize;
    private Double mrp;
    private Double price;
    private Integer discountPercent;
    private boolean inStock;
    private String deliveryEta;
    private String productUrl;
    private String source;
    private boolean verifiedLive;
    private boolean stockVerified;
    private String stockStatusLabel; // "In stock (verified)", "Price verified; stock unverified", "Currently out of stock"
    private String retrievedAt;
    private String reason;
    private boolean checkoutAvailable;
    private String checkoutUrl;

    public PharmacyOffer() {}

    public static PharmacyOffer unavailable(String provider, String reason) {
        PharmacyOffer offer = new PharmacyOffer();
        offer.setProvider(provider);
        offer.setAvailable(false);
        offer.setReason(reason);
        offer.setVerifiedLive(false);
        offer.setInStock(false);
        offer.setCheckoutAvailable(false);
        return offer;
    }

    public String getProvider() {
        return provider;
    }

    public void setProvider(String provider) {
        this.provider = provider;
    }

    public boolean isAvailable() {
        return available;
    }

    public void setAvailable(boolean available) {
        this.available = available;
    }

    public String getProductName() {
        return productName;
    }

    public void setProductName(String productName) {
        this.productName = productName;
    }

    public String getBrand() {
        return brand;
    }

    public void setBrand(String brand) {
        this.brand = brand;
    }

    public String getPackSize() {
        return packSize;
    }

    public void setPackSize(String packSize) {
        this.packSize = packSize;
    }

    public Double getMrp() {
        return mrp;
    }

    public void setMrp(Double mrp) {
        this.mrp = mrp;
    }

    public Double getPrice() {
        return price;
    }

    public void setPrice(Double price) {
        this.price = price;
    }

    public Integer getDiscountPercent() {
        return discountPercent;
    }

    public void setDiscountPercent(Integer discountPercent) {
        this.discountPercent = discountPercent;
    }

    public boolean isInStock() {
        return inStock;
    }

    public void setInStock(boolean inStock) {
        this.inStock = inStock;
    }

    public String getDeliveryEta() {
        return deliveryEta;
    }

    public void setDeliveryEta(String deliveryEta) {
        this.deliveryEta = deliveryEta;
    }

    public String getProductUrl() {
        return productUrl;
    }

    public void setProductUrl(String productUrl) {
        this.productUrl = productUrl;
    }

    public String getSource() {
        return source;
    }

    public void setSource(String source) {
        this.source = source;
    }

    public boolean isVerifiedLive() {
        return verifiedLive;
    }

    public void setVerifiedLive(boolean verifiedLive) {
        this.verifiedLive = verifiedLive;
    }

    public String getReason() {
        return reason;
    }

    public void setReason(String reason) {
        this.reason = reason;
    }

    public boolean isCheckoutAvailable() {
        return checkoutAvailable;
    }

    public void setCheckoutAvailable(boolean checkoutAvailable) {
        this.checkoutAvailable = checkoutAvailable;
    }

    public boolean isStockVerified() {
        return stockVerified;
    }

    public void setStockVerified(boolean stockVerified) {
        this.stockVerified = stockVerified;
    }

    public String getStockStatusLabel() {
        return stockStatusLabel;
    }

    public void setStockStatusLabel(String stockStatusLabel) {
        this.stockStatusLabel = stockStatusLabel;
    }

    public String getRetrievedAt() {
        return retrievedAt;
    }

    public void setRetrievedAt(String retrievedAt) {
        this.retrievedAt = retrievedAt;
    }

    public String getCheckoutUrl() {
        return checkoutUrl;
    }

    public void setCheckoutUrl(String checkoutUrl) {
        this.checkoutUrl = checkoutUrl;
    }
}
