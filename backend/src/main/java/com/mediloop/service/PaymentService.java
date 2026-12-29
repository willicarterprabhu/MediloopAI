package com.mediloop.service;

import com.mediloop.dto.AdminPaymentReconcileDto;
import com.mediloop.dto.PaymentCallbackDto;
import com.mediloop.dto.PaymentStatusDto;
import com.mediloop.dto.UpiPaymentInitDto;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Order;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.PaymentRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Set;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
@Transactional
public class PaymentService {

    private static final Set<String> ALLOWED_RECONCILE_STATUSES = Set.of(
            "PAYMENT_SUCCESS",
            "PAYMENT_FAILED",
            "PAYMENT_CANCELLED",
            "PAYMENT_REQUIRES_VERIFICATION"
    );

    private final PaymentRepository paymentRepository;
    private final OrderRepository orderRepository;
    private final AuditLogRepository auditLogRepository;

    @Value("${mediloop.upi.id:}")
    private String recipientUpiId;

    @Value("${mediloop.upi.name:MediLoop AI}")
    private String recipientName;

    public PaymentService(PaymentRepository paymentRepository,
                          OrderRepository orderRepository,
                          AuditLogRepository auditLogRepository) {
        this.paymentRepository = paymentRepository;
        this.orderRepository = orderRepository;
        this.auditLogRepository = auditLogRepository;
    }

    /**
     * Initiates a UPI payment for the given order. Idempotent: returns existing
     * PAYMENT_PENDING payment details if one already exists.
     */
    public UpiPaymentInitDto initiatePayment(String orderId, String upiApplication, User customer) {
        // 1. Check order exists and belongs to customer
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));
        if (!order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: This order does not belong to your account.");
        }

        // COD orders must never initiate UPI payment or generate UPI references
        if ("COD".equalsIgnoreCase(order.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cash on Delivery orders do not use UPI payment initiation.");
        }
        if ("CARD".equalsIgnoreCase(order.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Card payments are temporarily unavailable pending gateway integration.");
        }

        // Prevent paying for already confirmed / paid orders
        if ("CONFIRMED".equalsIgnoreCase(order.getStatus()) ||
            "DISPATCHED".equalsIgnoreCase(order.getStatus()) ||
            "DELIVERED".equalsIgnoreCase(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order is already paid and confirmed.");
        }

        // Backend DB is the single source of truth for the payable amount (BigDecimal precision)
        if (recipientUpiId == null || recipientUpiId.trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.SERVICE_UNAVAILABLE,
                    "Merchant UPI ID (MEDILOOP_UPI_ID) is not configured on the server.");
        }
        if (order.getTotalAmount() == null || order.getTotalAmount() <= 0.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order total must be greater than zero.");
        }
        BigDecimal authoritativeAmount = BigDecimal.valueOf(order.getTotalAmount()).setScale(2, RoundingMode.HALF_UP);

        // 2. Idempotency: return existing pending payment if one exists, syncing amount from DB order
        if (paymentRepository.existsByOrderIdAndPaymentStatus(orderId, "PAYMENT_PENDING")) {
            List<Payment> existing = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
            Payment pendingPayment = existing.stream()
                    .filter(p -> "PAYMENT_PENDING".equals(p.getPaymentStatus()))
                    .findFirst()
                    .orElse(null);
            if (pendingPayment != null) {
                boolean updated = false;
                if (upiApplication != null && !upiApplication.trim().isEmpty()) {
                    pendingPayment.setUpiApplication(upiApplication);
                    updated = true;
                }
                BigDecimal existingAmount = pendingPayment.getAmount() != null
                        ? BigDecimal.valueOf(pendingPayment.getAmount()).setScale(2, RoundingMode.HALF_UP)
                        : BigDecimal.ZERO;
                if (existingAmount.compareTo(authoritativeAmount) != 0) {
                    pendingPayment.setAmount(authoritativeAmount.doubleValue());
                    updated = true;
                }
                if (updated) {
                    paymentRepository.save(pendingPayment);
                }
                return new UpiPaymentInitDto(
                        pendingPayment.getRecipientUpiId(),
                        pendingPayment.getRecipientName(),
                        authoritativeAmount.doubleValue(),
                        pendingPayment.getTransactionReference(),
                        orderId,
                        pendingPayment.getCurrency()
                );
            }
        }

        // 3. Generate unique transaction reference
        String txnRef = "ML-TXN-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();

        // 4. Create Payment entity using authoritative DB order total
        Payment payment = new Payment();
        payment.setId("pay-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12));
        payment.setOrderId(orderId);
        payment.setTransactionReference(txnRef);
        payment.setPaymentMethod("UPI");
        payment.setUpiApplication(upiApplication != null ? upiApplication : "UPI Intent");
        payment.setRecipientUpiId(recipientUpiId);
        payment.setRecipientName(recipientName);
        payment.setAmount(authoritativeAmount.doubleValue());
        payment.setCurrency("INR");
        payment.setPaymentStatus("PAYMENT_PENDING");
        payment.setInitiatedAt(Instant.now());
        paymentRepository.save(payment);

        // 5. Update order status
        order.setStatus("PAYMENT_PENDING");
        orderRepository.save(order);

        // 6. Audit log
        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(),
                "PAYMENT_INITIATED", payment.getId(), "SUCCESS",
                "UPI payment initiated for order " + orderId + " via " + upiApplication + ". Amount: INR " + authoritativeAmount.toPlainString() + ". TxnRef: " + txnRef
        ));

        // 7. Return DTO
        return new UpiPaymentInitDto(recipientUpiId, recipientName, authoritativeAmount.doubleValue(), txnRef, orderId, "INR");
    }

    /**
     * Initiates a Net Banking payment for the given order. Idempotent: returns existing
     * PAYMENT_PENDING Net Banking payment if one already exists.
     */
    public PaymentStatusDto initiateNetBankingPayment(String orderId, String bankName, User customer) {
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));
        if (!order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: This order does not belong to your account.");
        }
        if ("COD".equalsIgnoreCase(order.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Cash on Delivery orders do not use Net Banking.");
        }
        if ("CONFIRMED".equalsIgnoreCase(order.getStatus()) ||
            "DISPATCHED".equalsIgnoreCase(order.getStatus()) ||
            "DELIVERED".equalsIgnoreCase(order.getStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order is already paid and confirmed.");
        }
        if (order.getTotalAmount() == null || order.getTotalAmount() <= 0.0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order total must be greater than zero.");
        }

        BigDecimal authoritativeAmount = BigDecimal.valueOf(order.getTotalAmount()).setScale(2, RoundingMode.HALF_UP);
        String resolvedBank = (bankName != null && !bankName.trim().isEmpty()) ? bankName.trim() : "Net Banking";

        if (paymentRepository.existsByOrderIdAndPaymentStatus(orderId, "PAYMENT_PENDING")) {
            List<Payment> existing = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
            Payment pending = existing.stream()
                    .filter(p -> "PAYMENT_PENDING".equals(p.getPaymentStatus()) && "NETBANKING".equalsIgnoreCase(p.getPaymentMethod()))
                    .findFirst()
                    .orElse(null);
            if (pending != null) {
                pending.setUpiApplication(resolvedBank);
                pending.setAmount(authoritativeAmount.doubleValue());
                paymentRepository.save(pending);
                return mapToDto(pending);
            }
        }

        String txnRef = "ML-NB-" + UUID.randomUUID().toString().replace("-", "").substring(0, 12).toUpperCase();
        Payment payment = new Payment();
        payment.setId("pay-nb-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
        payment.setOrderId(orderId);
        payment.setTransactionReference(txnRef);
        payment.setPaymentMethod("NETBANKING");
        payment.setUpiApplication(resolvedBank);
        payment.setAmount(authoritativeAmount.doubleValue());
        payment.setCurrency("INR");
        payment.setPaymentStatus("PAYMENT_PENDING");
        payment.setInitiatedAt(Instant.now());
        paymentRepository.save(payment);

        order.setStatus("PAYMENT_PENDING");
        orderRepository.save(order);

        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(),
                "NETBANKING_INITIATED", payment.getId(), "SUCCESS",
                "Net Banking payment initiated for order " + orderId + " via " + resolvedBank + ". Amount: INR " + authoritativeAmount.toPlainString() + ". TxnRef: " + txnRef
        ));

        return mapToDto(payment);
    }

    /**
     * Verifies a Net Banking gateway sandbox response on the backend.
     * Only marks PAYMENT_SUCCESS and confirms the order when gateway outcome is AUTHORIZED/SUCCESS
     * and the amount matches the persisted order total.
     */
    public PaymentStatusDto verifyNetBankingPayment(String txnRef, String outcome, String gatewayTxnId, Double reportedAmount, User customer) {
        Payment payment = paymentRepository.findByTransactionReference(txnRef)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Payment not found for reference: " + txnRef));

        Order order = orderRepository.findById(payment.getOrderId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Associated order not found."));
        if (!order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: This payment does not belong to your account.");
        }
        if (!"NETBANKING".equalsIgnoreCase(payment.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Payment is not a Net Banking transaction.");
        }

        // Idempotent if already verified
        if ("PAYMENT_SUCCESS".equalsIgnoreCase(payment.getPaymentStatus())) {
            return mapToDto(payment);
        }

        payment.setReturnedAt(Instant.now());
        if (gatewayTxnId != null && !gatewayTxnId.trim().isEmpty()) {
            payment.setUpiTransactionId(gatewayTxnId.trim());
        }

        BigDecimal expectedAmount = BigDecimal.valueOf(order.getTotalAmount() != null ? order.getTotalAmount() : 0.0)
                .setScale(2, RoundingMode.HALF_UP);
        boolean amountMismatch = false;
        if (reportedAmount != null) {
            BigDecimal actual = BigDecimal.valueOf(reportedAmount).setScale(2, RoundingMode.HALF_UP);
            if (actual.compareTo(expectedAmount) != 0) {
                amountMismatch = true;
                payment.setFailureReason(String.format("AMOUNT_MISMATCH: Gateway reported INR %s, expected INR %s",
                        actual.toPlainString(), expectedAmount.toPlainString()));
            }
        }

        String normOutcome = outcome != null ? outcome.trim().toUpperCase() : "PENDING";
        if (amountMismatch) {
            payment.setPaymentStatus("PAYMENT_REQUIRES_VERIFICATION");
            order.setStatus("PAYMENT_PENDING");
        } else if ("SUCCESS".equals(normOutcome) || "AUTHORIZED".equals(normOutcome)) {
            payment.setPaymentStatus("PAYMENT_SUCCESS");
            payment.setVerifiedAt(Instant.now());
            payment.setVerificationSource("SANDBOX_GATEWAY:" + (payment.getUpiApplication() != null ? payment.getUpiApplication() : "NETBANKING"));
            order.setStatus("CONFIRMED");
        } else if ("CANCELLED".equals(normOutcome)) {
            payment.setPaymentStatus("PAYMENT_CANCELLED");
            payment.setFailureReason("Customer cancelled Net Banking authentication.");
            order.setStatus("PAYMENT_PENDING");
        } else if ("FAILED".equals(normOutcome) || "INVALID_OTP".equals(normOutcome) || "TIMEOUT".equals(normOutcome)) {
            payment.setPaymentStatus("PAYMENT_FAILED");
            payment.setFailureReason("Net Banking transaction failed: " + normOutcome);
            order.setStatus("PAYMENT_PENDING");
        } else {
            payment.setPaymentStatus("PAYMENT_REQUIRES_VERIFICATION");
            order.setStatus("PAYMENT_PENDING");
        }

        paymentRepository.save(payment);
        orderRepository.save(order);

        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(),
                "NETBANKING_VERIFIED", payment.getId(), "SUCCESS",
                "Net Banking outcome: " + normOutcome + " -> Status: " + payment.getPaymentStatus()
        ));

        return mapToDto(payment);
    }

    /**
     * Handles the callback from the UPI app after the customer returns.
     * NEVER trusts frontend success; always sets PAYMENT_REQUIRES_VERIFICATION
     * unless the callback explicitly indicates cancellation or failure.
     */
    public PaymentStatusDto handleCallback(PaymentCallbackDto dto, User customer) {
        // 1. Find payment by transaction reference
        Payment payment = paymentRepository.findByTransactionReference(dto.getTransactionReference())
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Payment not found for transaction reference: " + dto.getTransactionReference()));

        // 2. Verify order ownership
        Order order = orderRepository.findById(payment.getOrderId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Associated order not found."));
        if (!order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: This payment does not belong to your account.");
        }

        // COD orders never accept UPI callbacks
        if ("COD".equalsIgnoreCase(payment.getPaymentMethod()) || "COD".equalsIgnoreCase(order.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cash on Delivery orders do not accept UPI payment callbacks.");
        }

        // Terminal state protection: never downgrade or mutate an already verified PAYMENT_SUCCESS transaction
        if ("PAYMENT_SUCCESS".equalsIgnoreCase(payment.getPaymentStatus())) {
            auditLogRepository.save(new AuditLog(
                    customer.getId(), customer.getName(), customer.getRole(),
                    "PAYMENT_CALLBACK_REPLAY_IGNORED", payment.getId(), "IGNORED",
                    "Ignored replayed/delayed callback (reported status: " + dto.getStatus()
                            + ") for already verified PAYMENT_SUCCESS TxnRef: " + dto.getTransactionReference()
            ));
            return mapToDto(payment);
        }

        // 3. Set callback fields
        payment.setReturnedAt(Instant.now());
        payment.setRawCallbackData(dto.getRawData());
        if (dto.getPayerUpiId() != null && !dto.getPayerUpiId().trim().isEmpty()) {
            payment.setPayerUpiId(dto.getPayerUpiId().trim());
        }
        if (dto.getUpiApplication() != null && !dto.getUpiApplication().trim().isEmpty()) {
            payment.setUpiApplication(dto.getUpiApplication().trim());
        }

        // 4. Set upiTransactionId if provided
        if (dto.getUpiTransactionId() != null && !dto.getUpiTransactionId().trim().isEmpty()) {
            payment.setUpiTransactionId(dto.getUpiTransactionId().trim());
        }

        // 5. Validate amount if reported using exact BigDecimal comparison
        boolean amountMismatch = false;
        BigDecimal expectedAmount = BigDecimal.valueOf(order.getTotalAmount() != null ? order.getTotalAmount() : 0.0)
                .setScale(2, RoundingMode.HALF_UP);
        if (dto.getAmount() != null) {
            BigDecimal reportedAmount = BigDecimal.valueOf(dto.getAmount()).setScale(2, RoundingMode.HALF_UP);
            if (reportedAmount.compareTo(expectedAmount) != 0) {
                amountMismatch = true;
                payment.setFailureReason(String.format("AMOUNT_MISMATCH: Customer paid INR %s, expected order total INR %s",
                        reportedAmount.toPlainString(), expectedAmount.toPlainString()));
            }
        }

        // 6. Determine new payment status — NEVER trust frontend SUCCESS as proof
        String callbackStatus = dto.getStatus() != null ? dto.getStatus().toLowerCase() : "";
        if (callbackStatus.contains("cancel")) {
            payment.setPaymentStatus("PAYMENT_CANCELLED");
            if (dto.getFailureReason() != null) {
                payment.setFailureReason(dto.getFailureReason());
            }
        } else if (callbackStatus.contains("fail")) {
            payment.setPaymentStatus("PAYMENT_FAILED");
            payment.setFailureReason(dto.getFailureReason() != null ? dto.getFailureReason() : "Transaction failed in UPI application");
        } else {
            // Even if frontend reports success, mark for admin verification
            payment.setPaymentStatus("PAYMENT_REQUIRES_VERIFICATION");
        }

        paymentRepository.save(payment);

        // Keep order in PAYMENT_PENDING until verified
        order.setStatus("PAYMENT_PENDING");
        orderRepository.save(order);

        // 7. Audit log
        String logDesc = "Callback received for TxnRef: " + dto.getTransactionReference()
                + ". Reported status: " + dto.getStatus()
                + ". Stored status: " + payment.getPaymentStatus();
        if (amountMismatch) {
            logDesc += " [FLAGGED: Amount Mismatch]";
        }

        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(),
                "PAYMENT_CALLBACK_RECEIVED", payment.getId(), "SUCCESS",
                logDesc
        ));

        // 8. Return status DTO
        return mapToDto(payment);
    }

    /**
     * Returns the status of the most recent payment for a given order.
     */
    @Transactional(readOnly = true)
    public PaymentStatusDto getPaymentStatus(String orderId, User customer) {
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found."));
        if (!"ADMIN".equals(customer.getRole()) && !order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }

        List<Payment> payments = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
        if (payments.isEmpty()) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND, "No payment found for order: " + orderId);
        }
        return mapToDto(payments.get(0));
    }

    /**
     * Returns payment details by transaction reference.
     */
    @Transactional(readOnly = true)
    public PaymentStatusDto getPaymentByTxnRef(String txnRef, User customer) {
        Payment payment = paymentRepository.findByTransactionReference(txnRef)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Payment not found for reference: " + txnRef));

        Order order = orderRepository.findById(payment.getOrderId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Associated order not found."));
        if (!"ADMIN".equals(customer.getRole()) && !order.getUserId().equals(customer.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied.");
        }
        return mapToDto(payment);
    }

    /**
     * Admin-only: manually reconcile a payment (mark success/failure/etc.).
     */
    public PaymentStatusDto adminReconcile(String paymentId, AdminPaymentReconcileDto dto, User admin) {
        String targetStatus = dto.getNewStatus() != null ? dto.getNewStatus().trim().toUpperCase() : "";
        if (!ALLOWED_RECONCILE_STATUSES.contains(targetStatus)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Invalid payment reconciliation status: " + dto.getNewStatus()
                            + ". Allowed statuses: " + ALLOWED_RECONCILE_STATUSES);
        }

        Payment payment = paymentRepository.findById(paymentId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND,
                        "Payment not found: " + paymentId));

        if ("COD".equalsIgnoreCase(payment.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cash on Delivery orders must use the COD collection workflow, not UPI bank reconciliation.");
        }

        if ("PAYMENT_SUCCESS".equalsIgnoreCase(payment.getPaymentStatus())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Cannot modify or downgrade an already verified PAYMENT_SUCCESS transaction.");
        }

        String previousStatus = payment.getPaymentStatus();
        payment.setPaymentStatus(targetStatus);
        payment.setVerifiedAt(Instant.now());
        payment.setVerificationSource("ADMIN_MANUAL:" + admin.getName());

        if (dto.getUpiTransactionId() != null && !dto.getUpiTransactionId().trim().isEmpty()) {
            payment.setUpiTransactionId(dto.getUpiTransactionId().trim());
        }

        if (dto.getReason() != null && !dto.getReason().trim().isEmpty()) {
            payment.setFailureReason(dto.getReason().trim());
        }

        // Update order status based on reconciliation outcome
        Order order = orderRepository.findById(payment.getOrderId()).orElse(null);
        if (order != null) {
            if ("PAYMENT_SUCCESS".equals(targetStatus)) {
                order.setStatus("CONFIRMED");
                orderRepository.save(order);
            } else if ("PAYMENT_FAILED".equals(targetStatus) || "PAYMENT_CANCELLED".equals(targetStatus)) {
                order.setStatus("PAYMENT_PENDING");
                orderRepository.save(order);
            }
        }

        paymentRepository.save(payment);

        // Audit log
        auditLogRepository.save(new AuditLog(
                admin.getId(), admin.getName(), admin.getRole(),
                "ADMIN_PAYMENT_RECONCILED", paymentId, "SUCCESS",
                "Admin (" + admin.getName() + ") reconciled payment from " + previousStatus + " to: " + targetStatus
                        + ". Reason: " + dto.getReason()
                        + (dto.getUpiTransactionId() != null ? ". UPI TxnId/UTR: " + dto.getUpiTransactionId() : "")
        ));

        return mapToDto(payment);
    }

    /**
     * Staff/Admin-only: record Cash on Delivery payment collection when cash is actually received.
     * Validates collected amount against persisted order total using BigDecimal.
     */
    public PaymentStatusDto collectCodPayment(String orderId, Double collectedAmount, String notes, User staff) {
        Order order = orderRepository.findById(orderId)
                .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));

        if (!"COD".equalsIgnoreCase(order.getPaymentMethod())) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "This order is not a Cash on Delivery order.");
        }

        BigDecimal expectedAmount = BigDecimal.valueOf(order.getTotalAmount() != null ? order.getTotalAmount() : 0.0)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal actualCollected = collectedAmount != null
                ? BigDecimal.valueOf(collectedAmount).setScale(2, RoundingMode.HALF_UP)
                : expectedAmount;

        if (actualCollected.compareTo(expectedAmount) != 0) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    String.format("Collected amount INR %s does not match order total INR %s.",
                            actualCollected.toPlainString(), expectedAmount.toPlainString()));
        }

        List<Payment> existing = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
        Payment payment = existing.stream()
                .filter(p -> "COD".equalsIgnoreCase(p.getPaymentMethod()))
                .findFirst()
                .orElse(null);

        if (payment == null) {
            payment = new Payment();
            payment.setId("pay-cod-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
            payment.setOrderId(orderId);
            payment.setTransactionReference("ML-COD-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase());
            payment.setPaymentMethod("COD");
            payment.setCurrency("INR");
            payment.setInitiatedAt(order.getCreatedAt() != null ? order.getCreatedAt() : Instant.now());
        }

        if ("PAYMENT_SUCCESS".equalsIgnoreCase(payment.getPaymentStatus())) {
            return mapToDto(payment);
        }

        String previousStatus = payment.getPaymentStatus();
        payment.setAmount(actualCollected.doubleValue());
        payment.setPaymentStatus("PAYMENT_SUCCESS");
        payment.setVerifiedAt(Instant.now());
        payment.setVerificationSource("COD_COLLECTED:" + staff.getName());
        if (notes != null && !notes.trim().isEmpty()) {
            payment.setFailureReason(notes.trim());
        }
        paymentRepository.save(payment);

        auditLogRepository.save(new AuditLog(
                staff.getId(), staff.getName(), staff.getRole(),
                "COD_PAYMENT_COLLECTED", payment.getId(), "SUCCESS",
                String.format("COD payment collected for order %s. Previous: %s, Amount: INR %s, Staff: %s%s",
                        orderId, previousStatus, actualCollected.toPlainString(), staff.getName(),
                        (notes != null && !notes.trim().isEmpty()) ? ". Notes: " + notes.trim() : "")
        ));

        return mapToDto(payment);
    }

    /**
     * Admin-only: returns all payments, most recent first.
     */
    @Transactional(readOnly = true)
    public List<PaymentStatusDto> getAllPaymentsForAdmin() {
        return paymentRepository.findAllByOrderByInitiatedAtDesc()
                .stream()
                .map(this::mapToDto)
                .collect(Collectors.toList());
    }

    // ─── Private helpers ──────────────────────────────────────────────────────

    private PaymentStatusDto mapToDto(Payment p) {
        PaymentStatusDto dto = new PaymentStatusDto();
        dto.setPaymentId(p.getId());
        dto.setOrderId(p.getOrderId());
        dto.setTransactionReference(p.getTransactionReference());
        dto.setUpiTransactionId(p.getUpiTransactionId());
        dto.setPaymentStatus(p.getPaymentStatus());
        dto.setPaymentMethod(p.getPaymentMethod());
        dto.setPayerUpiId(p.getPayerUpiId());
        dto.setRecipientUpiId(p.getRecipientUpiId());
        dto.setRecipientName(p.getRecipientName());
        dto.setAmount(p.getAmount());
        dto.setCurrency(p.getCurrency());
        dto.setUpiApplication(p.getUpiApplication());
        dto.setInitiatedAt(p.getInitiatedAt());
        dto.setReturnedAt(p.getReturnedAt());
        dto.setVerifiedAt(p.getVerifiedAt());
        dto.setVerificationSource(p.getVerificationSource());
        dto.setFailureReason(p.getFailureReason());

        if (p.getOrderId() != null) {
            orderRepository.findById(p.getOrderId()).ifPresent(ord -> {
                dto.setCustomerName(ord.getCustomerName());
                dto.setCustomerEmail(ord.getCustomerEmail());
            });
        }

        return dto;
    }
}
