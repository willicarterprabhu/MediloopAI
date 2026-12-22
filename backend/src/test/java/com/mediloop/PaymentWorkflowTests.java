package com.mediloop;

import com.mediloop.dto.*;
import com.mediloop.model.Order;
import com.mediloop.model.OrderItem;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.PaymentRepository;
import com.mediloop.service.PaymentService;
import com.mediloop.service.ReceiptService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class PaymentWorkflowTests {

    @Mock
    private PaymentRepository paymentRepository;

    @Mock
    private OrderRepository orderRepository;

    @Mock
    private AuditLogRepository auditLogRepository;

    private PaymentService paymentService;
    private ReceiptService receiptService;

    private User customer;
    private User admin;
    private Order testOrder;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, orderRepository, auditLogRepository);
        ReflectionTestUtils.setField(paymentService, "recipientUpiId", "mediloop@upi");
        ReflectionTestUtils.setField(paymentService, "recipientName", "MediLoop AI");

        receiptService = new ReceiptService(orderRepository, paymentRepository);

        customer = new User();
        customer.setId("usr-cust-123");
        customer.setName("Ajay Carter");
        customer.setEmail("ajay@licet.ac.in");
        customer.setRole("CUSTOMER");

        admin = new User();
        admin.setId("usr-adm-001");
        admin.setName("Admin Officer");
        admin.setEmail("admin@mediloop.com");
        admin.setRole("ADMIN");

        testOrder = new Order();
        testOrder.setId("ord-test-456");
        testOrder.setUserId("usr-cust-123");
        testOrder.setCustomerName("Ajay Carter");
        testOrder.setCustomerEmail("ajay@licet.ac.in");
        testOrder.setTotalAmount(194.0);
        testOrder.setStatus("PAYMENT_PENDING");
        testOrder.setPaymentMethod("UPI");
        testOrder.setAddress("42 Mount Road");
        testOrder.setCity("Chennai");
        testOrder.setPincode("600002");

        OrderItem item = new OrderItem();
        item.setMedicineName("Dolo 650 Tablet");
        item.setStrength("650mg");
        item.setQuantity(2);
        item.setPrice(30.0);
        item.setPackSize("15 Tablets");
        item.setProvider("Tata 1mg");
        testOrder.addItem(item);
    }

    @Test
    void testInitiatePayment_Success() {
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));
        when(paymentRepository.existsByOrderIdAndPaymentStatus("ord-test-456", "PAYMENT_PENDING")).thenReturn(false);

        UpiPaymentInitDto initDto = paymentService.initiatePayment("ord-test-456", "Google Pay", customer);

        assertNotNull(initDto);
        assertEquals("mediloop@upi", initDto.getRecipientUpiId());
        assertEquals("MediLoop AI", initDto.getRecipientName());
        assertEquals(194.0, initDto.getAmount());
        assertEquals("ord-test-456", initDto.getOrderReference());
        assertNotNull(initDto.getTransactionReference());
        assertTrue(initDto.getTransactionReference().startsWith("ML-TXN-"));

        verify(paymentRepository, times(1)).save(any(Payment.class));
        verify(orderRepository, times(1)).save(testOrder);
        assertEquals("PAYMENT_PENDING", testOrder.getStatus());
    }

    @Test
    void testInitiatePayment_UnauthorizedCustomer_ThrowsForbidden() {
        User impostor = new User();
        impostor.setId("usr-impostor-999");
        impostor.setRole("CUSTOMER");

        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        assertThrows(ResponseStatusException.class, () ->
                paymentService.initiatePayment("ord-test-456", "PhonePe", impostor));
    }

    @Test
    void testInitiatePayment_AlreadyConfirmedOrder_ThrowsBadRequest() {
        testOrder.setStatus("CONFIRMED");
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        assertThrows(ResponseStatusException.class, () ->
                paymentService.initiatePayment("ord-test-456", "Paytm", customer));
    }

    @Test
    void testInitiatePayment_IdempotentExistingPendingPayment() {
        Payment existingPending = new Payment();
        existingPending.setId("pay-existing-1");
        existingPending.setOrderId("ord-test-456");
        existingPending.setTransactionReference("ML-TXN-EXISTING01");
        existingPending.setRecipientUpiId("mediloop@upi");
        existingPending.setRecipientName("MediLoop AI");
        existingPending.setAmount(194.0);
        existingPending.setCurrency("INR");
        existingPending.setPaymentStatus("PAYMENT_PENDING");

        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));
        when(paymentRepository.existsByOrderIdAndPaymentStatus("ord-test-456", "PAYMENT_PENDING")).thenReturn(true);
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-test-456"))
                .thenReturn(List.of(existingPending));

        UpiPaymentInitDto initDto = paymentService.initiatePayment("ord-test-456", "PhonePe", customer);

        assertEquals("ML-TXN-EXISTING01", initDto.getTransactionReference());
        assertEquals(194.0, initDto.getAmount());
        assertEquals("PhonePe", existingPending.getUpiApplication());
    }

    @Test
    void testHandleCallback_DoesNotMarkSuccessDirectly_MovesToRequiresVerification() {
        Payment payment = new Payment();
        payment.setId("pay-001");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-1234567890AB");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference("ML-TXN-1234567890AB")).thenReturn(Optional.of(payment));
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        PaymentCallbackDto callbackDto = new PaymentCallbackDto();
        callbackDto.setTransactionReference("ML-TXN-1234567890AB");
        callbackDto.setStatus("SUCCESS"); // Frontend claims success
        callbackDto.setUpiTransactionId("421100987654");
        callbackDto.setPayerUpiId("ajay@okhdfcbank");
        callbackDto.setUpiApplication("Google Pay");

        PaymentStatusDto statusDto = paymentService.handleCallback(callbackDto, customer);

        // CRITICAL CHECK: Frontend claiming success must NEVER result in PAYMENT_SUCCESS without verification!
        assertEquals("PAYMENT_REQUIRES_VERIFICATION", statusDto.getPaymentStatus());
        assertEquals("PAYMENT_REQUIRES_VERIFICATION", payment.getPaymentStatus());
        assertEquals("421100987654", payment.getUpiTransactionId());
        assertEquals("ajay@okhdfcbank", payment.getPayerUpiId());
        assertEquals("PAYMENT_PENDING", testOrder.getStatus());
    }

    @Test
    void testHandleCallback_CancelledTransaction() {
        Payment payment = new Payment();
        payment.setId("pay-002");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-CANCEL1234");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference("ML-TXN-CANCEL1234")).thenReturn(Optional.of(payment));
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        PaymentCallbackDto callbackDto = new PaymentCallbackDto();
        callbackDto.setTransactionReference("ML-TXN-CANCEL1234");
        callbackDto.setStatus("CANCELLED");

        PaymentStatusDto statusDto = paymentService.handleCallback(callbackDto, customer);

        assertEquals("PAYMENT_CANCELLED", statusDto.getPaymentStatus());
        assertEquals("PAYMENT_CANCELLED", payment.getPaymentStatus());
    }

    @Test
    void testHandleCallback_AmountMismatchFlagged() {
        Payment payment = new Payment();
        payment.setId("pay-003");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-MISMATCH12");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference("ML-TXN-MISMATCH12")).thenReturn(Optional.of(payment));
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        PaymentCallbackDto callbackDto = new PaymentCallbackDto();
        callbackDto.setTransactionReference("ML-TXN-MISMATCH12");
        callbackDto.setStatus("SUBMITTED");
        callbackDto.setAmount(50.0); // Customer tampered / paid partial amount

        PaymentStatusDto statusDto = paymentService.handleCallback(callbackDto, customer);

        assertEquals("PAYMENT_REQUIRES_VERIFICATION", statusDto.getPaymentStatus());
        assertNotNull(payment.getFailureReason());
        assertTrue(payment.getFailureReason().contains("AMOUNT_MISMATCH"));
    }

    @Test
    void testAdminReconcile_Success_ConfirmsOrderAndLogsAudit() {
        Payment payment = new Payment();
        payment.setId("pay-004");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-RECONCILE1");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_REQUIRES_VERIFICATION");

        when(paymentRepository.findById("pay-004")).thenReturn(Optional.of(payment));
        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));

        AdminPaymentReconcileDto reconcileDto = new AdminPaymentReconcileDto();
        reconcileDto.setNewStatus("PAYMENT_SUCCESS");
        reconcileDto.setUpiTransactionId("UTR492819283741");
        reconcileDto.setReason("Verified credit in HDFC corporate bank statement.");

        PaymentStatusDto result = paymentService.adminReconcile("pay-004", reconcileDto, admin);

        assertEquals("PAYMENT_SUCCESS", result.getPaymentStatus());
        assertEquals("PAYMENT_SUCCESS", payment.getPaymentStatus());
        assertEquals("UTR492819283741", payment.getUpiTransactionId());
        assertEquals("ADMIN_MANUAL:Admin Officer", payment.getVerificationSource());
        assertNotNull(payment.getVerifiedAt());

        // Order should now be CONFIRMED
        assertEquals("CONFIRMED", testOrder.getStatus());
        verify(orderRepository, times(1)).save(testOrder);
    }

    @Test
    void testReceiptService_PendingPayment_ReturnsAcknowledgementNotVerifiedReceipt() {
        Payment payment = new Payment();
        payment.setId("pay-005");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-PENDING99");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_REQUIRES_VERIFICATION");
        payment.setPayerUpiId("ajaycarter@okaxis");

        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-test-456")).thenReturn(List.of(payment));

        PaymentReceiptDto receipt = receiptService.getReceiptForOrder("ord-test-456", customer);

        assertNotNull(receipt);
        assertFalse(receipt.isVerified());
        assertEquals("PAYMENT_ACKNOWLEDGEMENT", receipt.getReceiptType());
        assertEquals("aj***@okaxis", receipt.getPayerUpiId()); // Sensitive UPI ID masked
        assertEquals("ord-test-456", receipt.getOrderId());
    }

    @Test
    void testReceiptService_VerifiedPayment_ReturnsVerifiedReceipt() {
        Payment payment = new Payment();
        payment.setId("pay-006");
        payment.setOrderId("ord-test-456");
        payment.setTransactionReference("ML-TXN-VERIFIED99");
        payment.setUpiTransactionId("UTR991122334455");
        payment.setAmount(194.0);
        payment.setPaymentStatus("PAYMENT_SUCCESS");
        payment.setVerifiedAt(Instant.now());
        payment.setVerificationSource("ADMIN_MANUAL:Administrator");
        payment.setPayerUpiId("ajay@okhdfcbank");

        when(orderRepository.findById("ord-test-456")).thenReturn(Optional.of(testOrder));
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-test-456")).thenReturn(List.of(payment));

        PaymentReceiptDto receipt = receiptService.getReceiptForOrder("ord-test-456", customer);

        assertNotNull(receipt);
        assertTrue(receipt.isVerified());
        assertEquals("VERIFIED_RECEIPT", receipt.getReceiptType());
        assertEquals("UTR991122334455", receipt.getUpiTransactionId());
        assertEquals("aj***@okhdfcbank", receipt.getPayerUpiId());
        assertEquals("ML-RCP-ML-TXN-VERIFIED99", receipt.getReceiptNumber());
        assertEquals(1, receipt.getItems().size());
    }
}
