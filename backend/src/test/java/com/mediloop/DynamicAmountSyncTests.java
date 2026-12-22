package com.mediloop;

import com.mediloop.dto.*;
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
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.test.util.ReflectionTestUtils;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.Collections;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
class DynamicAmountSyncTests {

    @Mock private OrderRepository orderRepository;
    @Mock private MedicineRepository medicineRepository;
    @Mock private AuditLogRepository auditLogRepository;
    @Mock private PaymentRepository paymentRepository;

    private OrderService orderService;
    private PaymentService paymentService;
    private ReceiptService receiptService;
    private User customer;

    @BeforeEach
    void setUp() {
        orderService = new OrderService(orderRepository, medicineRepository, auditLogRepository);
        paymentService = new PaymentService(paymentRepository, orderRepository, auditLogRepository);
        ReflectionTestUtils.setField(paymentService, "recipientUpiId", "mediloop@upi");
        ReflectionTestUtils.setField(paymentService, "recipientName", "MediLoop AI");
        receiptService = new ReceiptService(orderRepository, paymentRepository);

        customer = new User();
        customer.setId("usr-dyn-1");
        customer.setName("Test Customer");
        customer.setEmail("test@mediloop.com");
        customer.setRole("CUSTOMER");

        when(orderRepository.save(any(Order.class))).thenAnswer(inv -> inv.getArgument(0));
        when(paymentRepository.save(any(Payment.class))).thenAnswer(inv -> inv.getArgument(0));
    }

    private void assertSyncedAmount(Order savedOrder, double expectedSubtotal, double expectedDelivery, double expectedTotal) {
        assertEquals(expectedTotal, savedOrder.getTotalAmount(), 0.001, "Persisted order total mismatch");

        when(orderRepository.findById(savedOrder.getId())).thenReturn(Optional.of(savedOrder));
        when(paymentRepository.existsByOrderIdAndPaymentStatus(anyString(), anyString())).thenReturn(false);

        UpiPaymentInitDto initDto = paymentService.initiatePayment(savedOrder.getId(), "UPI Intent", customer);
        assertEquals(expectedTotal, initDto.getAmount(), 0.001, "UPI init amount must match persisted order total");

        Payment simulatedPayment = new Payment();
        simulatedPayment.setId("pay-sync-test");
        simulatedPayment.setOrderId(savedOrder.getId());
        simulatedPayment.setTransactionReference(initDto.getTransactionReference());
        simulatedPayment.setAmount(initDto.getAmount());
        simulatedPayment.setCurrency("INR");
        simulatedPayment.setPaymentStatus("PAYMENT_SUCCESS");
        simulatedPayment.setRecipientUpiId(initDto.getRecipientUpiId());
        simulatedPayment.setRecipientName(initDto.getRecipientName());
        when(paymentRepository.findByOrderIdOrderByInitiatedAtDesc(savedOrder.getId()))
                .thenReturn(List.of(simulatedPayment));

        PaymentReceiptDto receipt = receiptService.getReceiptForOrder(savedOrder.getId(), customer);
        assertEquals(expectedSubtotal, receipt.getSubtotal(), 0.001, "Receipt subtotal mismatch");
        assertEquals(expectedDelivery, receipt.getDeliveryFee(), 0.001, "Receipt delivery fee mismatch");
        assertEquals(expectedTotal, receipt.getTotalAmount(), 0.001, "Receipt total amount mismatch");
        assertEquals(expectedTotal, receipt.getAmount(), 0.001, "Receipt payment amount mismatch");
    }

    @Test
    void testMultiPackMedicine_PreservesPrescribedUnits_NoUndercount() {
        // 20 tablets prescribed, pack of 10 tablets, ₹100.00 per pack -> 2 packs = ₹200.00 + ₹30.00 = ₹230.00
        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("Metformin");
        item.setStrength("500mg");
        item.setPrescribedUnits(20);
        item.setQuantity(2);
        item.setPackSize("10 Tablets");
        item.setPriceBasis("PACK");
        item.setPrice(100.0);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(item));
        req.setPaymentMethod("UPI");
        req.setPincode("600001");
        req.setAddress("12 Anna Salai");
        req.setTotalAmount(999.0); // Deliberately wrong client total — backend MUST ignore

        Order saved = orderService.placeOrder(req, customer);
        assertSyncedAmount(saved, 200.0, 30.0, 230.0);
    }

    @Test
    void testMultipleMedicinesWithDifferentPackSizes_AndDecimalPrices() {
        // Item 1: 15 tabs, pack of 10 @ ₹42.55 -> ceil(15/10)=2 packs -> ₹85.10
        // Item 2: 12 tabs, pack of 15 @ ₹119.99 -> ceil(12/15)=1 pack -> ₹119.99
        // Subtotal = 205.09, Delivery = 30.00, Total = 235.09
        OrderCreateRequest.OrderItemDto i1 = new OrderCreateRequest.OrderItemDto();
        i1.setName("Drug A");
        i1.setPrescribedUnits(15);
        i1.setQuantity(2);
        i1.setPackSize("10 Tablets");
        i1.setPriceBasis("PACK");
        i1.setPrice(42.55);

        OrderCreateRequest.OrderItemDto i2 = new OrderCreateRequest.OrderItemDto();
        i2.setName("Drug B");
        i2.setPrescribedUnits(12);
        i2.setQuantity(1);
        i2.setPackSize("15 Capsules");
        i2.setPriceBasis("PACK");
        i2.setPrice(119.99);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(i1, i2));
        req.setPaymentMethod("UPI");
        req.setPincode("600020");

        Order saved = orderService.placeOrder(req, customer);
        assertSyncedAmount(saved, 205.09, 30.0, 235.09);
    }

    @Test
    void testPerUnitPricing_ReceiptMatchesExactSubtotal() {
        // 5 units @ ₹12.50 PER_UNIT = ₹62.50 + ₹30.00 delivery = ₹92.50
        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("ORS Sachet");
        item.setPrescribedUnits(5);
        item.setQuantity(1);
        item.setPackSize("1 Sachet");
        item.setPriceBasis("PER_UNIT");
        item.setPrice(12.50);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(item));
        req.setPaymentMethod("UPI");
        req.setPincode("600004");

        Order saved = orderService.placeOrder(req, customer);
        assertSyncedAmount(saved, 62.50, 30.0, 92.50);
    }

    @Test
    void testWholeOrderPricing_NotMultipliedByUnits() {
        // 10 units prescribed, WHOLE_ORDER rate ₹150.00 -> subtotal ₹150.00 + ₹30.00 = ₹180.00
        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("Compounded Mix");
        item.setPrescribedUnits(10);
        item.setQuantity(1);
        item.setPackSize("10 units");
        item.setPriceBasis("WHOLE_ORDER");
        item.setPrice(150.0);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(item));
        req.setPaymentMethod("UPI");
        req.setPincode("600006");

        Order saved = orderService.placeOrder(req, customer);
        assertSyncedAmount(saved, 150.0, 30.0, 180.0);
    }

    @Test
    void testOtcItemsIncludedInBackendTotalAndReceipt() {
        // Rx: 1 pack @ ₹65.00 = ₹65.00
        // OTC: 2 units @ ₹25.00 = ₹50.00
        // Subtotal = ₹115.00, Delivery = ₹30.00, Total = ₹145.00
        OrderCreateRequest.OrderItemDto rx = new OrderCreateRequest.OrderItemDto();
        rx.setName("Amoxicillin");
        rx.setPrescribedUnits(10);
        rx.setQuantity(1);
        rx.setPackSize("10 Capsules");
        rx.setPriceBasis("PACK");
        rx.setPrice(65.0);

        OrderCreateRequest.OtcItemDto otc = new OrderCreateRequest.OtcItemDto();
        otc.setId("otc-1");
        otc.setName("Digital Thermometer");
        otc.setPrice(25.0);
        otc.setQuantity(2);

        OrderCreateRequest req = new OrderCreateRequest();
        req.setItems(List.of(rx));
        req.setOtcItems(List.of(otc));
        req.setPaymentMethod("UPI");
        req.setPincode("600010");

        Order saved = orderService.placeOrder(req, customer);
        assertSyncedAmount(saved, 115.0, 30.0, 145.0);
    }

    @Test
    void testCallbackAmountMismatch_FlagsRequiresVerification() {
        Order order = new Order();
        order.setId("ord-mismatch");
        order.setUserId(customer.getId());
        order.setPaymentMethod("UPI");
        order.setTotalAmount(235.09);
        order.setStatus("PAYMENT_PENDING");

        Payment pending = new Payment();
        pending.setId("pay-mm-1");
        pending.setOrderId(order.getId());
        pending.setPaymentMethod("UPI");
        pending.setTransactionReference("ML-TXN-MM001");
        pending.setAmount(235.09);
        pending.setPaymentStatus("PAYMENT_PENDING");

        when(paymentRepository.findByTransactionReference("ML-TXN-MM001")).thenReturn(Optional.of(pending));
        when(orderRepository.findById(order.getId())).thenReturn(Optional.of(order));

        PaymentCallbackDto cb = new PaymentCallbackDto();
        cb.setTransactionReference("ML-TXN-MM001");
        cb.setOrderId(order.getId());
        cb.setStatus("SUCCESS");
        cb.setAmount(235.00); // Off by 0.09 — must be flagged

        PaymentStatusDto res = paymentService.handleCallback(cb, customer);
        assertEquals("PAYMENT_REQUIRES_VERIFICATION", res.getPaymentStatus());
        assertNotNull(res.getFailureReason());
        assertTrue(res.getFailureReason().contains("AMOUNT_MISMATCH"));
        assertEquals("PAYMENT_PENDING", order.getStatus());
    }
}
