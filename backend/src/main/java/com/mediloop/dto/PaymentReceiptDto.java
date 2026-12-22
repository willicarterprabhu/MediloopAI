package com.mediloop.dto;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class PaymentReceiptDto {

    private boolean verified;
    private String receiptType; // "VERIFIED_RECEIPT" or "PAYMENT_ACKNOWLEDGEMENT"
    private String receiptNumber;
    private String orderId;
    private String transactionReference;
    private String upiTransactionId;
    private String paymentStatus;
    private String paymentMethod;
    private String upiApplication;
    private String payerUpiId;
    private String recipientUpiId;
    private String recipientName;
    private Double amount;
    private String currency = "INR";
    private Instant paymentDateTime;
    private String paymentDescription;
    private String verificationSource;
    private String customerName;
    private String customerEmail;
    private String deliveryAddress;
    private Double subtotal;
    private Double deliveryFee;
    private Double totalAmount;
    private List<ReceiptItemDto> items = new ArrayList<>();

    public PaymentReceiptDto() {}

    public static class ReceiptItemDto {
        private String medicineName;
        private String strength;
        private Integer quantity;
        private Double price;
        private Double finalPrice;
        private String packSize;
        private String provider;

        public ReceiptItemDto() {}

        public ReceiptItemDto(String medicineName, String strength, Integer quantity,
                              Double price, Double finalPrice, String packSize, String provider) {
            this.medicineName = medicineName;
            this.strength = strength;
            this.quantity = quantity;
            this.price = price;
            this.finalPrice = finalPrice;
            this.packSize = packSize;
            this.provider = provider;
        }

        public String getMedicineName() { return medicineName; }
        public void setMedicineName(String medicineName) { this.medicineName = medicineName; }

        public String getStrength() { return strength; }
        public void setStrength(String strength) { this.strength = strength; }

        public Integer getQuantity() { return quantity; }
        public void setQuantity(Integer quantity) { this.quantity = quantity; }

        public Double getPrice() { return price; }
        public void setPrice(Double price) { this.price = price; }

        public Double getFinalPrice() { return finalPrice; }
        public void setFinalPrice(Double finalPrice) { this.finalPrice = finalPrice; }

        public String getPackSize() { return packSize; }
        public void setPackSize(String packSize) { this.packSize = packSize; }

        public String getProvider() { return provider; }
        public void setProvider(String provider) { this.provider = provider; }
    }

    public boolean isVerified() { return verified; }
    public void setVerified(boolean verified) { this.verified = verified; }

    public String getReceiptType() { return receiptType; }
    public void setReceiptType(String receiptType) { this.receiptType = receiptType; }

    public String getReceiptNumber() { return receiptNumber; }
    public void setReceiptNumber(String receiptNumber) { this.receiptNumber = receiptNumber; }

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }

    public String getTransactionReference() { return transactionReference; }
    public void setTransactionReference(String transactionReference) { this.transactionReference = transactionReference; }

    public String getUpiTransactionId() { return upiTransactionId; }
    public void setUpiTransactionId(String upiTransactionId) { this.upiTransactionId = upiTransactionId; }

    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }

    public String getPaymentMethod() { return paymentMethod; }
    public void setPaymentMethod(String paymentMethod) { this.paymentMethod = paymentMethod; }

    public String getUpiApplication() { return upiApplication; }
    public void setUpiApplication(String upiApplication) { this.upiApplication = upiApplication; }

    public String getPayerUpiId() { return payerUpiId; }
    public void setPayerUpiId(String payerUpiId) { this.payerUpiId = payerUpiId; }

    public String getRecipientUpiId() { return recipientUpiId; }
    public void setRecipientUpiId(String recipientUpiId) { this.recipientUpiId = recipientUpiId; }

    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String recipientName) { this.recipientName = recipientName; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }

    public Instant getPaymentDateTime() { return paymentDateTime; }
    public void setPaymentDateTime(Instant paymentDateTime) { this.paymentDateTime = paymentDateTime; }

    public String getPaymentDescription() { return paymentDescription; }
    public void setPaymentDescription(String paymentDescription) { this.paymentDescription = paymentDescription; }

    public String getVerificationSource() { return verificationSource; }
    public void setVerificationSource(String verificationSource) { this.verificationSource = verificationSource; }

    public String getCustomerName() { return customerName; }
    public void setCustomerName(String customerName) { this.customerName = customerName; }

    public String getCustomerEmail() { return customerEmail; }
    public void setCustomerEmail(String customerEmail) { this.customerEmail = customerEmail; }

    public String getDeliveryAddress() { return deliveryAddress; }
    public void setDeliveryAddress(String deliveryAddress) { this.deliveryAddress = deliveryAddress; }

    public Double getSubtotal() { return subtotal; }
    public void setSubtotal(Double subtotal) { this.subtotal = subtotal; }

    public Double getDeliveryFee() { return deliveryFee; }
    public void setDeliveryFee(Double deliveryFee) { this.deliveryFee = deliveryFee; }

    public Double getTotalAmount() { return totalAmount; }
    public void setTotalAmount(Double totalAmount) { this.totalAmount = totalAmount; }

    public List<ReceiptItemDto> getItems() { return items; }
    public void setItems(List<ReceiptItemDto> items) { this.items = items; }
}
