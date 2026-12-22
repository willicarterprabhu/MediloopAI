package com.mediloop;

import com.mediloop.dto.*;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Order;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.MedicineRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.PaymentRepository;
import com.mediloop.service.OrderService;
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

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class CodPaymentWorkflowTests {

    @Mock private OrderRepository orderRepository;
    @Mock private MedicineRepository medicineRepository;
    @Mock private AuditLogRepository auditLogRepository;
    @Mock private PaymentRepository paymentRepository;

    private OrderService orderService;
    private PaymentService paymentService;
    private ReceiptService receiptService;

    private User customer;
    private User staff;

    @BeforeEach
    void setUp() {
        orderService = new OrderService(orderRepository, medicineRepository, auditLogRepository, paymentRepository);
        paymentService = new PaymentService(paymentRepository, orderRepository, auditLogRepository);
        ReflectionTestUtils.setField(paymentService, "recipientUpiId", "mediloop@upi");
        ReflectionTestUtils.setField(paymentService, "recipientName", "MediLoop AI");
        receiptService = new ReceiptService(orderRepository, paymentRepository);

        customer = new User();
        customer.setId("usr-cod-1");
        customer.setName("Test Customer");
        customer.setEmail("customer@mediloop.com");
        customer.setRole("CUSTOMER");

        staff = new User();
        staff.setId("usr-admin-1");
        staff.setName("Admin Staff");
        staff.setEmail("admin@mediloop.com");
        staff.setRole("ADMIN");
    }

    private OrderCreateRequest buildCodRequest() {
        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("Paracetamol");
        item.setStrength("500mg");
        item.setPrescribedUnits(10);
        item.setQuantity(1);
        item.setPackSize("10 Tablets");
        item.setPriceBasis("PACK");
        item.setPrice(50.0);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(item));
        req.setPaymentMethod("COD");
        req.setPincode("600001");
        req.setAddress("10 Mount Road");
        return req;
    }

    @Test
    void testPlaceCodOrder_CreatesPaymentDueOnDelivery_NoUpiData() {
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        Order saved = orderService.placeOrder(buildCodRequest(), customer);
        assertEquals("PLACED", saved.getStatus());
        assertEquals("COD", saved.getPaymentMethod());
        assertEquals(80.0, saved.getTotalAmount(), 0.001);

        ArgumentCaptor<Payment> paymentCaptor = ArgumentCaptor.forClass(Payment.class);
        verify(paymentRepository).save(paymentCaptor.capture());
        Payment codPayment = paymentCaptor.getValue();

        assertEquals("COD", codPayment.getPaymentMethod());
        assertEquals("PAYMENT_DUE_ON_DELIVERY", codPayment.getPaymentStatus());
        assertEquals(80.0, codPayment.getAmount(), 0.001);
        assertTrue(codPayment.getTransactionReference().startsWith("ML-COD-"));
        assertNull(codPayment.getUpiApplication());
        assertNull(codPayment.getRecipientUpiId());
        assertNull(codPayment.getRecipientName());
    }

    @Test
    void testCodOrder_RejectsUpiInitiation() {
        Order codOrder = new Order();
        codOrder.setId("ord-cod-1");
        codOrder.setUserId(customer.getId());
        codOrder.setPaymentMethod("COD");
        codOrder.setStatus("PLACED");
        codOrder.setTotalAmount(80.0);

        when(orderRepository.findById("ord-cod-1")).thenReturn(Optional.of(codOrder));

        assertThrows(ResponseStatusException.class,
                () -> paymentService.initiatePayment("ord-cod-1", "UPI Intent", customer));
    }

    @Test
    void testCodPayment_RejectsUpiReconciliation() {
        Payment codPayment = new Payment();
        codPayment.setId("pay-cod-1");
        codPayment.setOrderId("ord-cod-1");
        codPayment.setPaymentMethod("COD");
        codPayment.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");

        when(paymentRepository.findById("pay-cod-1")).thenReturn(Optional.of(codPayment));

        AdminPaymentReconcileDto dto = new AdminPaymentReconcileDto();
        dto.setNewStatus("PAYMENT_SUCCESS");
        dto.setReason("Trying UPI reconcile on COD");

        assertThrows(ResponseStatusException.class,
                () -> paymentService.adminReconcile("pay-cod-1", dto, staff));
    }

    @Test
    void testCodAcknowledgement_NoUpiFieldsOrReconciliationNotice() {
        Order codOrder = new Order();
        codOrder.setId("ord-cod-2");
        codOrder.setUserId(customer.getId());
        codOrder.setPaymentMethod("COD");
        codOrder.setStatus("PLACED");
        codOrder.setTotalAmount(80.0);

        Payment codPayment = new Payment();
        codPayment.setId("pay-cod-2");
        codPayment.setOrderId("ord-cod-2");
        codPayment.setTransactionReference("ML-COD-ABC123");
        codPayment.setPaymentMethod("COD");
        codPayment.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");
        codPayment.setAmount(80.0);

        when(orderRepository.findById("ord-cod-2")).thenReturn(Optional.of(codOrder));
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-cod-2")).thenReturn(List.of(codPayment));

        PaymentReceiptDto ack = receiptService.getReceiptForOrder("ord-cod-2", customer);
        assertFalse(ack.isVerified());
        assertEquals("COD_ACKNOWLEDGEMENT", ack.getReceiptType());
        assertEquals("COD", ack.getPaymentMethod());
        assertEquals("PAYMENT_DUE_ON_DELIVERY", ack.getPaymentStatus());
        assertNull(ack.getUpiApplication());
        assertNull(ack.getRecipientUpiId());
        assertNull(ack.getRecipientName());
        assertNull(ack.getUpiTransactionId());
        assertEquals(80.0, ack.getTotalAmount(), 0.001);
    }

    @Test
    void testCodCollection_MismatchedAmountRejected() {
        Order codOrder = new Order();
        codOrder.setId("ord-cod-3");
        codOrder.setPaymentMethod("COD");
        codOrder.setTotalAmount(145.50);

        when(orderRepository.findById("ord-cod-3")).thenReturn(Optional.of(codOrder));

        assertThrows(ResponseStatusException.class,
                () -> paymentService.collectCodPayment("ord-cod-3", 100.0, "Short payment", staff));
    }

    @Test
    void testCodCollection_ExactAmount_MarksSuccessAndUnlocksReceipt() {
        Order codOrder = new Order();
        codOrder.setId("ord-cod-4");
        codOrder.setUserId(customer.getId());
        codOrder.setPaymentMethod("COD");
        codOrder.setStatus("DELIVERED");
        codOrder.setTotalAmount(145.50);

        Payment codPayment = new Payment();
        codPayment.setId("pay-cod-4");
        codPayment.setOrderId("ord-cod-4");
        codPayment.setTransactionReference("ML-COD-XYZ789");
        codPayment.setPaymentMethod("COD");
        codPayment.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");
        codPayment.setAmount(145.50);

        when(orderRepository.findById("ord-cod-4")).thenReturn(Optional.of(codOrder));
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-cod-4")).thenReturn(List.of(codPayment));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentStatusDto collected = paymentService.collectCodPayment("ord-cod-4", 145.50, "Cash collected at door", staff);
        assertEquals("PAYMENT_SUCCESS", collected.getPaymentStatus());
        assertEquals("COD", collected.getPaymentMethod());
        assertEquals("COD_COLLECTED:Admin Staff", collected.getVerificationSource());
        assertNotNull(collected.getVerifiedAt());

        verify(auditLogRepository).save(any(AuditLog.class));

        PaymentReceiptDto receipt = receiptService.getReceiptForOrder("ord-cod-4", customer);
        assertTrue(receipt.isVerified());
        assertEquals("COD_RECEIPT", receipt.getReceiptType());
        assertEquals("PAYMENT_SUCCESS", receipt.getPaymentStatus());
        assertEquals(145.50, receipt.getTotalAmount(), 0.001);
    }
}
