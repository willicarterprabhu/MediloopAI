package com.mediloop.controller;

import com.mediloop.dto.AdminPaymentReconcileDto;
import com.mediloop.dto.PaymentCallbackDto;
import com.mediloop.dto.PaymentReceiptDto;
import com.mediloop.dto.PaymentStatusDto;
import com.mediloop.dto.UpiPaymentInitDto;
import com.mediloop.model.User;
import com.mediloop.service.AuthService;
import com.mediloop.service.PaymentService;
import com.mediloop.service.ReceiptService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;
import java.util.Map;

@RestController
@RequestMapping("/api/payments")
public class PaymentController {

    private final PaymentService paymentService;
    private final AuthService authService;
    private final ReceiptService receiptService;

    public PaymentController(PaymentService paymentService, AuthService authService, ReceiptService receiptService) {
        this.paymentService = paymentService;
        this.authService = authService;
        this.receiptService = receiptService;
    }

    /**
     * POST /api/payments/initiate
     * Body: { "orderId": "...", "upiApplication": "GPAY" }
     * Initiates a UPI payment for the authenticated customer.
     */
    @PostMapping("/initiate")
    public ResponseEntity<UpiPaymentInitDto> initiatePayment(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body) {
        User customer = authService.getAuthenticatedUser(authHeader);
        String orderId = body.get("orderId");
        String upiApplication = body.getOrDefault("upiApplication", "OTHER");
        UpiPaymentInitDto result = paymentService.initiatePayment(orderId, upiApplication, customer);
        return ResponseEntity.ok(result);
    }

    /**
     * POST /api/payments/netbanking/initiate
     * Body: { "orderId": "...", "bankName": "State Bank of India" }
     */
    @PostMapping("/netbanking/initiate")
    public ResponseEntity<PaymentStatusDto> initiateNetBanking(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, String> body) {
        User customer = authService.getAuthenticatedUser(authHeader);
        String orderId = body.get("orderId");
        String bankName = body.getOrDefault("bankName", "Net Banking");
        return ResponseEntity.ok(paymentService.initiateNetBankingPayment(orderId, bankName, customer));
    }

    /**
     * POST /api/payments/netbanking/verify
     * Body: { "transactionReference": "...", "outcome": "SUCCESS|FAILED|CANCELLED|INVALID_OTP|TIMEOUT", "gatewayTxnId": "...", "amount": 123.45 }
     */
    @PostMapping("/netbanking/verify")
    public ResponseEntity<PaymentStatusDto> verifyNetBanking(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody Map<String, Object> body) {
        User customer = authService.getAuthenticatedUser(authHeader);
        String txnRef = body.get("transactionReference") != null ? String.valueOf(body.get("transactionReference")) : "";
        String outcome = body.get("outcome") != null ? String.valueOf(body.get("outcome")) : "PENDING";
        String gatewayTxnId = body.get("gatewayTxnId") != null ? String.valueOf(body.get("gatewayTxnId")) : null;
        Double amount = null;
        if (body.get("amount") instanceof Number n) {
            amount = n.doubleValue();
        }
        return ResponseEntity.ok(paymentService.verifyNetBankingPayment(txnRef, outcome, gatewayTxnId, amount, customer));
    }

    /**
     * POST /api/payments/callback
     * Body: PaymentCallbackDto
     * Called when user returns from the UPI app or submits transaction evidence.
     */
    @PostMapping("/callback")
    public ResponseEntity<PaymentStatusDto> handleCallback(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody PaymentCallbackDto dto) {
        User customer = authService.getAuthenticatedUser(authHeader);
        PaymentStatusDto result = paymentService.handleCallback(dto, customer);
        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/payments/status/{orderId}
     * Returns the latest payment status for the given order.
     */
    @GetMapping("/status/{orderId}")
    public ResponseEntity<PaymentStatusDto> getPaymentStatus(
            @PathVariable("orderId") String orderId,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User customer = authService.getAuthenticatedUser(authHeader);
        PaymentStatusDto result = paymentService.getPaymentStatus(orderId, customer);
        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/payments/by-ref/{txnRef}
     * Returns payment details by transaction reference.
     */
    @GetMapping("/by-ref/{txnRef}")
    public ResponseEntity<PaymentStatusDto> getPaymentByTxnRef(
            @PathVariable("txnRef") String txnRef,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User customer = authService.getAuthenticatedUser(authHeader);
        PaymentStatusDto result = paymentService.getPaymentByTxnRef(txnRef, customer);
        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/payments/receipt/{orderId}
     * Returns the payment receipt or acknowledgement for an order.
     */
    @GetMapping("/receipt/{orderId}")
    public ResponseEntity<PaymentReceiptDto> getReceiptForOrder(
            @PathVariable("orderId") String orderId,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User user = authService.getAuthenticatedUser(authHeader);
        PaymentReceiptDto receipt = receiptService.getReceiptForOrder(orderId, user);
        return ResponseEntity.ok(receipt);
    }

    /**
     * GET /api/payments/{paymentId}/receipt
     * Returns the payment receipt by payment ID.
     */
    @GetMapping("/{paymentId}/receipt")
    public ResponseEntity<PaymentReceiptDto> getReceiptByPaymentId(
            @PathVariable("paymentId") String paymentId,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User user = authService.getAuthenticatedUser(authHeader);
        PaymentReceiptDto receipt = receiptService.getReceiptByPaymentId(paymentId, user);
        return ResponseEntity.ok(receipt);
    }

    /**
     * POST /api/payments/admin/{paymentId}/reconcile
     * Admin-only: manually reconcile a payment to SUCCESS/FAILED/CANCELLED.
     */
    @PostMapping("/admin/{paymentId}/reconcile")
    public ResponseEntity<PaymentStatusDto> adminReconcile(
            @PathVariable("paymentId") String paymentId,
            @RequestBody AdminPaymentReconcileDto dto,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        User admin = authService.getAuthenticatedUser(authHeader);
        PaymentStatusDto result = paymentService.adminReconcile(paymentId, dto, admin);
        return ResponseEntity.ok(result);
    }

    /**
     * POST /api/payments/admin/cod/{orderId}/collect
     * Admin/Staff-only: record Cash on Delivery payment collection when actually received.
     */
    @PostMapping("/admin/cod/{orderId}/collect")
    public ResponseEntity<PaymentStatusDto> collectCodPayment(
            @PathVariable("orderId") String orderId,
            @RequestBody(required = false) Map<String, Object> body,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        User admin = authService.getAuthenticatedUser(authHeader);
        Double collectedAmount = null;
        String notes = null;
        if (body != null) {
            if (body.get("collectedAmount") instanceof Number n) {
                collectedAmount = n.doubleValue();
            } else if (body.get("collectedAmount") instanceof String s && !s.isBlank()) {
                collectedAmount = Double.parseDouble(s.trim());
            }
            if (body.get("notes") != null) {
                notes = String.valueOf(body.get("notes"));
            }
        }
        PaymentStatusDto result = paymentService.collectCodPayment(orderId, collectedAmount, notes, admin);
        return ResponseEntity.ok(result);
    }

    /**
     * GET /api/payments/admin/all
     * Admin-only: returns all payments, most recent first.
     */
    @GetMapping("/admin/all")
    public ResponseEntity<List<PaymentStatusDto>> getAllPayments(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        List<PaymentStatusDto> result = paymentService.getAllPaymentsForAdmin();
        return ResponseEntity.ok(result);
    }
}
