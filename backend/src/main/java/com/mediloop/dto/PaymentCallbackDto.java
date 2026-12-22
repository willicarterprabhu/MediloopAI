package com.mediloop.dto;

public class PaymentCallbackDto {

    private String orderId;
    private String transactionReference;
    private String upiTransactionId;
    private String payerUpiId;
    private String upiApplication;
    private String status;
    private String rawData;
    private Double amount;
    private String failureReason;

    public PaymentCallbackDto() {}

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }

    public String getTransactionReference() { return transactionReference; }
    public void setTransactionReference(String transactionReference) { this.transactionReference = transactionReference; }

    public String getUpiTransactionId() { return upiTransactionId; }
    public void setUpiTransactionId(String upiTransactionId) { this.upiTransactionId = upiTransactionId; }

    public String getPayerUpiId() { return payerUpiId; }
    public void setPayerUpiId(String payerUpiId) { this.payerUpiId = payerUpiId; }

    public String getUpiApplication() { return upiApplication; }
    public void setUpiApplication(String upiApplication) { this.upiApplication = upiApplication; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getRawData() { return rawData; }
    public void setRawData(String rawData) { this.rawData = rawData; }

    public Double getAmount() { return amount; }
    public void setAmount(Double amount) { this.amount = amount; }

    public String getFailureReason() { return failureReason; }
    public void setFailureReason(String failureReason) { this.failureReason = failureReason; }
}
