package com.mediloop.service;

import com.mediloop.dto.PaymentReceiptDto;
import com.mediloop.model.Order;
import com.mediloop.model.OrderItem;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.PaymentRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.util.ArrayList;
import java.util.List;

@Service
@Transactional(readOnly = true)
public class ReceiptService {

    private final OrderRepository orderRepository;
    private final PaymentRepository paymentRepository;

    public ReceiptService(OrderRepository orderRepository, PaymentRepository paymentRepository) {
        this.orderRepository = orderRepository;
        this.paymentRepository = paymentRepository;
    }

    public PaymentReceiptDto getReceiptForOrder(String orderId, User user) {
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId));

        // Customers can only view their own receipts
        if ("CUSTOMER".equals(user.getRole()) && !order.getUserId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: You do not own this order.");
        }

        List<Payment> payments = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
        Payment payment = payments.isEmpty() ? null : payments.get(0);

        return buildReceipt(order, payment);
    }

    public PaymentReceiptDto getReceiptByPaymentId(String paymentId, User user) {
        Payment payment = paymentRepository.findById(paymentId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Payment not found: " + paymentId));

        Order order = orderRepository.findById(payment.getOrderId()).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Associated order not found: " + payment.getOrderId()));

        if ("CUSTOMER".equals(user.getRole()) && !order.getUserId().equals(user.getId())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: You do not own this order.");
        }

        return buildReceipt(order, payment);
    }

    private PaymentReceiptDto buildReceipt(Order order, Payment payment) {
        PaymentReceiptDto receipt = new PaymentReceiptDto();

        boolean isCod = "COD".equalsIgnoreCase(order.getPaymentMethod())
                || (payment != null && "COD".equalsIgnoreCase(payment.getPaymentMethod()));
        boolean isVerified = payment != null && "PAYMENT_SUCCESS".equalsIgnoreCase(payment.getPaymentStatus());

        receipt.setVerified(isVerified);
        receipt.setOrderId(order.getId());
        receipt.setUpiTransactionId(isCod ? null : (payment != null ? payment.getUpiTransactionId() : null));

        if (isCod) {
            receipt.setReceiptType(isVerified ? "COD_RECEIPT" : "COD_ACKNOWLEDGEMENT");
            receipt.setTransactionReference(payment != null ? payment.getTransactionReference() : "COD-" + order.getId());
            receipt.setReceiptNumber("ML-COD-" + order.getId());
            receipt.setPaymentStatus(isVerified ? "PAYMENT_SUCCESS" : "PAYMENT_DUE_ON_DELIVERY");
            receipt.setPaymentMethod("COD");
            receipt.setUpiApplication(null);
            receipt.setPayerUpiId(null);
            receipt.setRecipientUpiId(null);
            receipt.setRecipientName(null);
            receipt.setPaymentDescription("Cash on Delivery — Order #" + order.getId());
        } else {
            receipt.setReceiptType(isVerified ? "VERIFIED_RECEIPT" : "PAYMENT_ACKNOWLEDGEMENT");
            String txnRef = payment != null ? payment.getTransactionReference() : "PENDING";
            receipt.setReceiptNumber("ML-RCP-" + txnRef);
            receipt.setTransactionReference(txnRef);
            receipt.setPaymentStatus(payment != null ? payment.getPaymentStatus() : order.getStatus());
            receipt.setPaymentMethod(payment != null ? payment.getPaymentMethod() : order.getPaymentMethod());
            receipt.setUpiApplication(payment != null && payment.getUpiApplication() != null ? payment.getUpiApplication() : "UPI Intent");
            receipt.setPayerUpiId(maskUpiId(payment != null ? payment.getPayerUpiId() : null));
            receipt.setRecipientUpiId(payment != null && payment.getRecipientUpiId() != null ? payment.getRecipientUpiId() : "mediloop@upi");
            receipt.setRecipientName(payment != null && payment.getRecipientName() != null ? payment.getRecipientName() : "MediLoop AI");
            receipt.setPaymentDescription("Prescription Medicine Order #" + order.getId());
        }

        receipt.setCurrency("INR");

        if (payment != null && payment.getVerifiedAt() != null) {
            receipt.setPaymentDateTime(payment.getVerifiedAt());
        } else if (payment != null && payment.getInitiatedAt() != null) {
            receipt.setPaymentDateTime(payment.getInitiatedAt());
        } else {
            receipt.setPaymentDateTime(order.getCreatedAt());
        }

        receipt.setVerificationSource(payment != null ? payment.getVerificationSource() : null);
        receipt.setCustomerName(order.getCustomerName());
        receipt.setCustomerEmail(order.getCustomerEmail());

        StringBuilder addr = new StringBuilder();
        if (order.getAddress() != null) addr.append(order.getAddress());
        if (order.getCity() != null) addr.append(", ").append(order.getCity());
        if (order.getPincode() != null) addr.append(" - ").append(order.getPincode());
        receipt.setDeliveryAddress(addr.toString());

        BigDecimal subtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<PaymentReceiptDto.ReceiptItemDto> receiptItems = new ArrayList<>();
        if (order.getItems() != null) {
            for (OrderItem oi : order.getItems()) {
                BigDecimal unitPrice = BigDecimal.valueOf(oi.getPrice() != null ? oi.getPrice() : 0.0)
                        .setScale(2, RoundingMode.HALF_UP);
                int qty = oi.getQuantity() != null ? oi.getQuantity() : 1;
                boolean isWholeOrder = "WHOLE_ORDER".equalsIgnoreCase(oi.getPriceBasis());
                BigDecimal finalPrice = isWholeOrder
                        ? unitPrice
                        : unitPrice.multiply(BigDecimal.valueOf(qty)).setScale(2, RoundingMode.HALF_UP);
                subtotal = subtotal.add(finalPrice).setScale(2, RoundingMode.HALF_UP);

                receiptItems.add(new PaymentReceiptDto.ReceiptItemDto(
                        oi.getMedicineName(),
                        oi.getStrength(),
                        qty,
                        unitPrice.doubleValue(),
                        finalPrice.doubleValue(),
                        oi.getPackSize(),
                        oi.getProvider()
                ));
            }
        }
        BigDecimal deliveryFee = subtotal.compareTo(BigDecimal.ZERO) > 0
                ? new BigDecimal("30.00")
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal authoritativeTotal = order.getTotalAmount() != null
                ? BigDecimal.valueOf(order.getTotalAmount()).setScale(2, RoundingMode.HALF_UP)
                : subtotal.add(deliveryFee).setScale(2, RoundingMode.HALF_UP);

        receipt.setAmount(authoritativeTotal.doubleValue());
        receipt.setItems(receiptItems);
        receipt.setSubtotal(subtotal.doubleValue());
        receipt.setDeliveryFee(deliveryFee.doubleValue());
        receipt.setTotalAmount(authoritativeTotal.doubleValue());

        return receipt;
    }

    /**
     * Masks sensitive payer UPI ID (e.g. user@okhdfcbank -> us***@okhdfcbank).
     */
    public static String maskUpiId(String upiId) {
        if (upiId == null || upiId.trim().isEmpty()) {
            return null;
        }
        String clean = upiId.trim();
        int atIndex = clean.indexOf('@');
        if (atIndex > 2) {
            String prefix = clean.substring(0, 2);
            String domain = clean.substring(atIndex);
            return prefix + "***" + domain;
        } else if (atIndex > 0) {
            String prefix = clean.substring(0, 1);
            String domain = clean.substring(atIndex);
            return prefix + "***" + domain;
        } else if (clean.length() > 4) {
            return clean.substring(0, 2) + "***" + clean.substring(clean.length() - 2);
        }
        return "***";
    }
}
