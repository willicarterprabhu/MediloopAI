package com.mediloop.model;

import jakarta.persistence.*;
import java.time.Instant;

@Entity
@Table(name = "payments")
public class Payment {

    @Id
    @Column(length = 64)
    private String id;

    @Column(name = "order_id", nullable = false, length = 64)
    private String orderId;

    @Column(name = "transaction_reference", unique = true, length = 100)
    private String transactionReference;

    @Column(name = "upi_transaction_id", length = 100)
    private String upiTransactionId;

    @Column(name = "payment_method", length = 50)
    private String paymentMethod = "UPI";

    @Column(name = "upi_application", length = 50)
    private String upiApplication;

    @Column(name = "payer_upi_id", length = 100)
    private String payerUpiId;

    @Column(name = "recipient_upi_id", length = 100)
    private String recipientUpiId;

    @Column(name = "recipient_name", length = 120)
    private String recipientName;

    @Column(nullable = false)
    private Double amount;

    @Column(length = 10)
    private String currency = "INR";

    @Column(name = "payment_status", length = 50)
    private String paymentStatus = "PAYMENT_PENDING";
    // PAYMENT_PENDING / PAYMENT_SUCCESS / PAYMENT_FAILED / PAYMENT_CANCELLED / PAYMENT_REQUIRES_VERIFICATION

    @Column(name = "initiated_at")
    private Instant initiatedAt;

    @Column(name = "returned_at")
    private Instant returnedAt;

    @Column(name = "verified_at")
    private Instant verifiedAt;

    @Column(name = "verification_source", length = 100)
    private String verificationSource;

    @Column(name = "failure_reason", length = 500)
    private String failureReason;

    @Column(name = "raw_callback_data", columnDefinition = "TEXT")
    private String rawCallbackData;

    public Payment() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getOrderId() { return orderId; }
    public void setOrderId(String orderId) { this.orderId = orderId; }

    public String getTransactionReference() { return transactionReference; }
    public void setTransactionReference(String transactionReference) { this.transactionReference = transactionReference; }

    public String getUpiTransactionId() { return upiTransactionId; }
    public void setUpiTransactionId(String upiTransactionId) { this.upiTransactionId = upiTransactionId; }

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

    public String getPaymentStatus() { return paymentStatus; }
    public void setPaymentStatus(String paymentStatus) { this.paymentStatus = paymentStatus; }

    public Instant getInitiatedAt() { return initiatedAt; }
    public void setInitiatedAt(Instant initiatedAt) { this.initiatedAt = initiatedAt; }

    public Instant getReturnedAt() { return returnedAt; }
    public void setReturnedAt(Instant returnedAt) { this.returnedAt = returnedAt; }

    public Instant getVerifiedAt() { return verifiedAt; }
    public void setVerifiedAt(Instant verifiedAt) { this.verifiedAt = verifiedAt; }

    public String getVerificationSource() { return verificationSource; }
    public void setVerificationSource(String verificationSource) { this.verificationSource = verificationSource; }

    public String getFailureReason() { return failureReason; }
    public void setFailureReason(String failureReason) { this.failureReason = failureReason; }

    public String getRawCallbackData() { return rawCallbackData; }
    public void setRawCallbackData(String rawCallbackData) { this.rawCallbackData = rawCallbackData; }
}
