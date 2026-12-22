package com.mediloop;

import com.mediloop.dto.PaymentStatusDto;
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
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class OrderDeletionAndNetBankingTests {

    @Mock private OrderRepository orderRepository;
    @Mock private MedicineRepository medicineRepository;
    @Mock private AuditLogRepository auditLogRepository;
    @Mock private PaymentRepository paymentRepository;

    private OrderService orderService;
    private PaymentService paymentService;

    private User customerA;
    private User customerB;

    @BeforeEach
    void setUp() {
        orderService = new OrderService(orderRepository, medicineRepository, auditLogRepository, paymentRepository);
        paymentService = new PaymentService(paymentRepository, orderRepository, auditLogRepository);

        customerA = new User();
        customerA.setId("u-cust-a");
        customerA.setName("Customer A");
        customerA.setRole("CUSTOMER");

        customerB = new User();
        customerB.setId("u-cust-b");
        customerB.setName("Customer B");
        customerB.setRole("CUSTOMER");
    }

    @Test
    void testSoftDeleteDeliveredOrder_SetsHiddenFlagAndPreservesRecord() {
        Order order = new Order();
        order.setId("ord-del-1");
        order.setUserId("u-cust-a");
        order.setStatus("DELIVERED");
        order.setHiddenByCustomer(false);

        when(orderRepository.findById("ord-del-1")).thenReturn(Optional.of(order));
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc("ord-del-1")).thenReturn(List.of());
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        orderService.hideOrderForCustomer("ord-del-1", customerA);

        assertTrue(order.getHiddenByCustomer());
        verify(orderRepository).save(order);
        verify(orderRepository, never()).delete(any());
        verify(auditLogRepository).save(any(AuditLog.class));
    }

    @Test
    void testSoftDeleteActiveOrder_Rejected() {
        Order order = new Order();
        order.setId("ord-act-1");
        order.setUserId("u-cust-a");
        order.setStatus("CONFIRMED");

        when(orderRepository.findById("ord-act-1")).thenReturn(Optional.of(order));

        assertThrows(ResponseStatusException.class,
                () -> orderService.hideOrderForCustomer("ord-act-1", customerA));
    }

    @Test
    void testSoftDeleteCrossCustomer_Forbidden() {
        Order order = new Order();
        order.setId("ord-other-1");
        order.setUserId("u-cust-a");
        order.setStatus("DELIVERED");

        when(orderRepository.findById("ord-other-1")).thenReturn(Optional.of(order));

        assertThrows(ResponseStatusException.class,
                () -> orderService.hideOrderForCustomer("ord-other-1", customerB));
    }

    @Test
    void testNetBankingFlow_InitiateAndVerifySuccess() {
        Order order = new Order();
        order.setId("ord-nb-1");
        order.setUserId("u-cust-a");
        order.setPaymentMethod("NETBANKING");
        order.setStatus("PLACED");
        order.setTotalAmount(310.50);

        when(orderRepository.findById("ord-nb-1")).thenReturn(Optional.of(order));
        when(paymentRepository.existsByOrderIdAndPaymentStatus("ord-nb-1", "PAYMENT_PENDING")).thenReturn(false);
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentStatusDto init = paymentService.initiateNetBankingPayment("ord-nb-1", "State Bank of India", customerA);
        assertEquals("PAYMENT_PENDING", init.getPaymentStatus());
        assertEquals("NETBANKING", init.getPaymentMethod());
        assertEquals("State Bank of India", init.getUpiApplication());
        assertEquals(310.50, init.getAmount(), 0.001);
        assertTrue(init.getTransactionReference().startsWith("ML-NB-"));
        assertEquals("PAYMENT_PENDING", order.getStatus());

        Payment persisted = new Payment();
        persisted.setId(init.getPaymentId());
        persisted.setOrderId("ord-nb-1");
        persisted.setTransactionReference(init.getTransactionReference());
        persisted.setPaymentMethod("NETBANKING");
        persisted.setUpiApplication("State Bank of India");
        persisted.setAmount(310.50);
        persisted.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference(init.getTransactionReference()))
                .thenReturn(Optional.of(persisted));

        PaymentStatusDto verified = paymentService.verifyNetBankingPayment(
                init.getTransactionReference(), "SUCCESS", "SBX-NB-123456", 310.50, customerA);

        assertEquals("PAYMENT_SUCCESS", verified.getPaymentStatus());
        assertEquals("CONFIRMED", order.getStatus());
        assertNotNull(verified.getVerifiedAt());
    }

    @Test
    void testNetBankingFlow_FailedOrCancelledDoesNotConfirmOrder() {
        Order order = new Order();
        order.setId("ord-nb-2");
        order.setUserId("u-cust-a");
        order.setPaymentMethod("NETBANKING");
        order.setStatus("PAYMENT_PENDING");
        order.setTotalAmount(195.00);

        Payment persisted = new Payment();
        persisted.setId("pay-nb-2");
        persisted.setOrderId("ord-nb-2");
        persisted.setTransactionReference("ML-NB-FAIL01");
        persisted.setPaymentMethod("NETBANKING");
        persisted.setAmount(195.00);
        persisted.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference("ML-NB-FAIL01")).thenReturn(Optional.of(persisted));
        when(orderRepository.findById("ord-nb-2")).thenReturn(Optional.of(order));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));
        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));

        PaymentStatusDto failed = paymentService.verifyNetBankingPayment(
                "ML-NB-FAIL01", "INVALID_OTP", null, 195.00, customerA);

        assertEquals("PAYMENT_FAILED", failed.getPaymentStatus());
        assertEquals("PAYMENT_PENDING", order.getStatus());
    }
}
