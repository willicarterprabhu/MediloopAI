package com.mediloop.dto;

import java.util.List;

public class OrderCreateRequest {
    private String prescriptionId;
    private List<OrderItemDto> items;
    private List<OtcItemDto> otcItems;
    private String address;
    private String city;
    private String pincode;
    private String paymentMethod;
    private String selectedProvider;
    private String idempotencyKey;
    private Double totalAmount;

    public OrderCreateRequest() {}

    public String getPrescriptionId() { return prescriptionId; }
    public void setPrescriptionId(String prescriptionId) { this.prescriptionId = prescriptionId; }

    public List<OrderItemDto> getItems() { return items; }
    public void setItems(List<OrderItemDto> items) { this.items = items; }

    public List<OtcItemDto> getOtcItems() { return otcItems; }
    public void setOtcItems(List<OtcItemDto> otcItems) { this.otcItems = otcItems; }

    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }

    public String getCity() { return city; }
    public void setCity(String city) { this.city = city; }

    public String getPincode() { return pincode; }
    public void setPincode(String pincode) { this.pincode = pincode; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getSelectedProvider() { return selectedProvider; }
    public void setSelectedProvider(String selectedProvider) { this.selectedProvider = selectedProvider; }

    public String getIdempotencyKey() { return idempotencyKey; }
    public void setIdempotencyKey(String idempotencyKey) { this.idempotencyKey = idempotencyKey; }

    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }

    public static class OrderItemDto {
        private String name;
        private String strength;
        private Integer quantity;
        private Double price;
        private String provider;
        private Object selectedOffer;
        private String packSize;
        private String priceBasis;
        private Integer prescribedUnits;
        private Integer packUnits;
        private String frequency;
        private String duration;

        public OrderItemDto() {}

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }

        public String getStrength() { return strength; }
        public void setStrength(String strength) { this.strength = strength; }

        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }

        public Double getPrice() { return price; }
        public void setPrice(Double price) { this.price = price; }

        public String getProvider() { return provider; }
        public void setProvider(String provider) { this.provider = provider; }

        public Object getSelectedOffer() { return selectedOffer; }
        public void setSelectedOffer(Object selectedOffer) { this.selectedOffer = selectedOffer; }

        public String getPackSize() { return packSize; }
        public void setPackSize(String packSize) { this.packSize = packSize; }

        public String getPriceBasis() { return priceBasis; }
        public void setPriceBasis(String priceBasis) { this.priceBasis = priceBasis; }

        public Integer getPrescribedUnits() { return prescribedUnits; }
        public void setPrescribedUnits(Integer prescribedUnits) { this.prescribedUnits = prescribedUnits; }

        public Integer getPackUnits() { return packUnits; }
        public void setPackUnits(Integer packUnits) { this.packUnits = packUnits; }

        public String getFrequency() { return frequency; }
        public void setFrequency(String frequency) { this.frequency = frequency; }

        public String getDuration() { return duration; }
        public void setDuration(String duration) { this.duration = duration; }
    }

    public static class OtcItemDto {
        private String id;
        private String name;
        private Double price;
        private Integer quantity;

        public OtcItemDto() {}

        public String getId() { return id; }
        public void setId(String id) { this.id = id; }

        public String getName() { return name; }
        public void setName(String name) { this.name = name; }

        public Double getPrice() { return price; }
        public void setPrice(Double price) { this.price = price; }

        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }
    }
}
