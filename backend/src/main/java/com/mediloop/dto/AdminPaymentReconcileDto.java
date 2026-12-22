package com.mediloop.dto;

public class AdminPaymentReconcileDto {

    private String newStatus;
    private String upiTransactionId;
    private String reason;

    public AdminPaymentReconcileDto() {}

    public String getNewStatus() { return newStatus; }
    public void setNewStatus(String newStatus) { this.newStatus = newStatus; }

    public String getUpiTransactionId() { return upiTransactionId; }
    public void setUpiTransactionId(String upiTransactionId) { this.upiTransactionId = upiTransactionId; }

    public String getReason() { return reason; }
    public void setReason(String reason) { this.reason = reason; }
}
