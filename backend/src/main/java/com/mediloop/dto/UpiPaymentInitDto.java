package com.mediloop.dto;

public class UpiPaymentInitDto {

    private String recipientUpiId;
    private String recipientName;
    private Double amount;
    private String transactionReference;
    private String orderReference;
    private String currency = "INR";

    public UpiPaymentInitDto() {}

    public UpiPaymentInitDto(String recipientUpiId, String recipientName, Double amount,
                              String transactionReference, String orderReference, String currency) {
        this.recipientUpiId = recipientUpiId;
        this.recipientName = recipientName;
        this.amount = amount;
        this.transactionReference = transactionReference;
        this.orderReference = orderReference;
        this.currency = currency;
    }

    public String getRecipientUpiId() { return recipientUpiId; }
    public void setRecipientUpiId(String recipientUpiId) { this.recipientUpiId = recipientUpiId; }

    public String getRecipientName() { return recipientName; }
    public void setRecipientName(String recipientName) { this.recipientName = recipientName; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public String getTransactionReference() { return transactionReference; }
    public void setTransactionReference(String transactionReference) { this.transactionReference = transactionReference; }

    public String getOrderReference() { return orderReference; }
    public void setOrderReference(String orderReference) { this.orderReference = orderReference; }

    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
}
