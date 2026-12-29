package com.mediloop.service;

import com.mediloop.dto.OrderCreateRequest;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Medicine;
import com.mediloop.model.Order;
import com.mediloop.model.OrderItem;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.MedicineRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.PaymentRepository;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.UUID;

@Service
public class OrderService {

    private final OrderRepository orderRepository;
    private final MedicineRepository medicineRepository;
    private final AuditLogRepository auditLogRepository;
    private final PaymentRepository paymentRepository;

    @Autowired
    public OrderService(OrderRepository orderRepository,
                        MedicineRepository medicineRepository,
                        AuditLogRepository auditLogRepository,
                        PaymentRepository paymentRepository) {
        this.orderRepository = orderRepository;
        this.medicineRepository = medicineRepository;
        this.auditLogRepository = auditLogRepository;
        this.paymentRepository = paymentRepository;
    }

    public OrderService(OrderRepository orderRepository,
                        MedicineRepository medicineRepository,
                        AuditLogRepository auditLogRepository) {
        this(orderRepository, medicineRepository, auditLogRepository, null);
    }

    @Transactional
    public Order placeOrder(OrderCreateRequest request, User customer) {
        // Idempotency check: prevent duplicate submissions
        if (request.getIdempotencyKey() != null && !request.getIdempotencyKey().trim().isEmpty()) {
            Optional<Order> existing = orderRepository.findByIdempotencyKey(request.getIdempotencyKey().trim());
            if (existing.isPresent()) {
                return existing.get();
            }
        }

        if (request.getItems() == null || request.getItems().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Order must contain at least one medicine item.");
        }

        // Address validation
        if (request.getAddress() != null && request.getAddress().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Delivery address cannot be empty.");
        }

        // Pincode and Serviceability validation
        if (request.getPincode() != null && !request.getPincode().trim().isEmpty()) {
            String cleanPin = request.getPincode().trim();
            if (!cleanPin.matches("^\\d{6}$")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Pincode must be exactly 6 digits.");
            }
            if (!cleanPin.startsWith("600")) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        "Delivery is currently available only in the Chennai service area (pincodes starting with 600).");
            }
        }

        String orderId = "ord-" + UUID.randomUUID().toString().substring(0, 8);
        Order order = new Order();
        order.setId(orderId);
        order.setUserId(customer.getId());
        order.setCustomerName(customer.getName());
        order.setCustomerEmail(customer.getEmail());
        order.setPrescriptionId(request.getPrescriptionId());
        order.setAddress(request.getAddress() != null && !request.getAddress().trim().isEmpty() ? request.getAddress().trim() : "Doorstep Delivery");
        order.setCity(request.getCity() != null && !request.getCity().trim().isEmpty() ? request.getCity().trim() : "Chennai");
        order.setPincode(request.getPincode() != null && !request.getPincode().trim().isEmpty() ? request.getPincode().trim() : "600001");
        String requestedPaymentMethod = request.getPaymentMethod() != null ? request.getPaymentMethod().trim() : "COD";
        if ("CARD".equalsIgnoreCase(requestedPaymentMethod)) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Card payments are temporarily unavailable pending gateway integration. Please use UPI, Net Banking, or Cash on Delivery.");
        }
        order.setPaymentMethod(requestedPaymentMethod);
        order.setSelectedProvider(request.getSelectedProvider() != null ? request.getSelectedProvider() : "Tata 1mg");
        order.setIdempotencyKey(request.getIdempotencyKey());
        if ("UPI".equalsIgnoreCase(order.getPaymentMethod())) {
            order.setStatus("PAYMENT_PENDING");
        } else {
            order.setStatus("PLACED");
        }
        order.setCreatedAt(Instant.now());

        BigDecimal calculatedSubtotal = BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        List<OrderItem> items = new ArrayList<>();

        for (OrderCreateRequest.OrderItemDto itemDto : request.getItems()) {
            String medName = itemDto.getName() != null ? itemDto.getName() : "Prescribed Medicine";
            String strength = itemDto.getStrength() != null ? itemDto.getStrength() : "Standard";
            String provider = itemDto.getProvider() != null ? itemDto.getProvider() : order.getSelectedProvider();

            // 1. Determine verified price
            double unitPrice = 0.0;
            if (itemDto.getPrice() != null && itemDto.getPrice() > 0) {
                unitPrice = itemDto.getPrice();
            } else {
                List<Medicine> matchedMeds = medicineRepository.findByNameContainingIgnoreCase(medName);
                if (!matchedMeds.isEmpty() && matchedMeds.get(0).getPrice() != null && matchedMeds.get(0).getPrice() > 0) {
                    unitPrice = matchedMeds.get(0).getPrice();
                }
            }

            // CRITICAL AUDIT RULE 6: Zero/null prices cannot become valid payable checkout items
            if (unitPrice <= 0.0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        String.format("Medicine '%s' has no verified payable price. Cannot place order with unverified or zero-price items.", medName));
            }

            // 2. Determine prescribed quantity (Primary: explicit; Secondary: structured schedule)
            Integer explicitQty = itemDto.getPrescribedUnits() != null && itemDto.getPrescribedUnits() > 0
                    ? itemDto.getPrescribedUnits()
                    : itemDto.getQuantity();

            PricingEngine.QuantityResult qtyResult = PricingEngine.resolvePrescribedQuantity(
                    explicitQty, itemDto.getFrequency(), itemDto.getDuration());

            Integer prescribedUnits = qtyResult.getPrescribedUnits();
            if (prescribedUnits == null || prescribedUnits <= 0) {
                if (explicitQty != null && explicitQty > 0) {
                    prescribedUnits = explicitQty;
                } else {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            String.format("Medicine '%s' has ambiguous or missing prescribed quantity: %s",
                                    medName, qtyResult.getReviewReason()));
                }
            }

            // 3. Determine packSize and priceBasis
            String packSize = itemDto.getPackSize();
            if (packSize == null || packSize.trim().isEmpty()) {
                List<Medicine> matchedMeds = medicineRepository.findByNameContainingIgnoreCase(medName);
                if (!matchedMeds.isEmpty() && matchedMeds.get(0).getPackSize() != null) {
                    packSize = matchedMeds.get(0).getPackSize();
                } else {
                    packSize = "10 Tablets";
                }
            }

            String priceBasis = itemDto.getPriceBasis() != null ? itemDto.getPriceBasis() : "PACK";

            // 4. Calculate universal item pricing via PricingEngine
            PricingEngine.ItemPricingResult pricing = PricingEngine.calculateItemPricing(
                    prescribedUnits, unitPrice, packSize, priceBasis);

            if (!pricing.isValid()) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                        String.format("Invalid pricing calculation for medicine '%s': %s", medName, pricing.getError()));
            }

            OrderItem item = new OrderItem();
            item.setMedicineName(medName);
            item.setStrength(strength);
            // Store the exact multiplier that produces finalPrice when multiplied by unitPrice:
            // - PACK: requiredPacks
            // - PER_UNIT: prescribedUnits
            // - WHOLE_ORDER: 1
            int storedQuantity = "PER_UNIT".equals(pricing.getPriceBasis())
                    ? pricing.getPrescribedUnits()
                    : pricing.getRequiredPacks();
            item.setQuantity(storedQuantity);
            item.setPrice(pricing.getVerifiedUnitPrice()); // Verified price per pack, unit, or whole order
            item.setPrescribedUnits(pricing.getPrescribedUnits());
            item.setPackUnits(pricing.getUnitsPerPack());
            item.setPriceBasis(pricing.getPriceBasis());
            item.setPackSize(packSize);
            item.setProvider(provider);

            order.addItem(item);
            items.add(item);
            calculatedSubtotal = calculatedSubtotal
                    .add(BigDecimal.valueOf(pricing.getFinalPrice()).setScale(2, RoundingMode.HALF_UP))
                    .setScale(2, RoundingMode.HALF_UP);

            // Deduct stock if matching catalog medicine
            try {
                List<Medicine> matched = medicineRepository.findByNameContainingIgnoreCase(medName);
                if (!matched.isEmpty()) {
                    Medicine med = matched.get(0);
                    if (med.getStock() != null && med.getStock() >= storedQuantity) {
                        med.setStock(med.getStock() - storedQuantity);
                        medicineRepository.save(med);
                    }
                }
            } catch (Exception ignored) {}
        }

        // Include OTC add-on items if present, using BigDecimal precision
        if (request.getOtcItems() != null && !request.getOtcItems().isEmpty()) {
            for (OrderCreateRequest.OtcItemDto otcDto : request.getOtcItems()) {
                if (otcDto == null || otcDto.getPrice() == null || otcDto.getPrice() <= 0.0) {
                    continue;
                }
                int otcQty = (otcDto.getQuantity() != null && otcDto.getQuantity() > 0) ? otcDto.getQuantity() : 1;
                BigDecimal otcUnitPrice = BigDecimal.valueOf(otcDto.getPrice()).setScale(2, RoundingMode.HALF_UP);
                BigDecimal otcLineTotal = otcUnitPrice.multiply(BigDecimal.valueOf(otcQty)).setScale(2, RoundingMode.HALF_UP);

                OrderItem otcItem = new OrderItem();
                otcItem.setMedicineName(otcDto.getName() != null ? otcDto.getName().trim() : "OTC Item");
                otcItem.setStrength("OTC");
                otcItem.setQuantity(otcQty);
                otcItem.setPrice(otcUnitPrice.doubleValue());
                otcItem.setPrescribedUnits(otcQty);
                otcItem.setPackUnits(1);
                otcItem.setPriceBasis("PER_UNIT");
                otcItem.setPackSize("1 Unit");
                otcItem.setProvider("MediLoop OTC");

                order.addItem(otcItem);
                items.add(otcItem);
                calculatedSubtotal = calculatedSubtotal.add(otcLineTotal).setScale(2, RoundingMode.HALF_UP);
            }
        }

        // Apply verified delivery fee (30.00 INR standard) once, only if subtotal > 0
        BigDecimal deliveryFee = calculatedSubtotal.compareTo(BigDecimal.ZERO) > 0
                ? new BigDecimal("30.00")
                : BigDecimal.ZERO.setScale(2, RoundingMode.HALF_UP);
        BigDecimal backendCalculatedTotal = calculatedSubtotal.add(deliveryFee).setScale(2, RoundingMode.HALF_UP);

        // Never trust client-submitted total blindly; always persist backend-calculated total
        order.setTotalAmount(backendCalculatedTotal.doubleValue());

        Order savedOrder = orderRepository.save(order);

        // For Cash on Delivery orders, create a dedicated PAYMENT_DUE_ON_DELIVERY record.
        // Never initiate UPI payment or bank reconciliation for COD orders.
        if ("COD".equalsIgnoreCase(savedOrder.getPaymentMethod()) && paymentRepository != null) {
            Payment codPayment = new Payment();
            codPayment.setId("pay-cod-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10));
            codPayment.setOrderId(savedOrder.getId());
            codPayment.setTransactionReference("ML-COD-" + UUID.randomUUID().toString().replace("-", "").substring(0, 10).toUpperCase());
            codPayment.setPaymentMethod("COD");
            codPayment.setUpiApplication(null);
            codPayment.setRecipientUpiId(null);
            codPayment.setRecipientName(null);
            codPayment.setAmount(backendCalculatedTotal.doubleValue());
            codPayment.setCurrency("INR");
            codPayment.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");
            codPayment.setInitiatedAt(Instant.now());
            paymentRepository.save(codPayment);
        }

        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(), "ORDER_PLACED",
                savedOrder.getId(), "SUCCESS",
                String.format("Order placed with %d items. Subtotal: INR %s, Delivery: INR %s, Total: INR %s",
                        items.size(), calculatedSubtotal.toPlainString(), deliveryFee.toPlainString(), backendCalculatedTotal.toPlainString())
        ));

        return savedOrder;
    }

    public List<Order> getOrdersForCustomer(User customer) {
        if (customer == null || customer.getId() == null || customer.getId().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated customer ID is missing.");
        }
        List<Order> orders = orderRepository.findByUserIdAndHiddenByCustomerFalseOrderByCreatedAtDesc(customer.getId());
        for (Order order : orders) {
            enrichPaymentStatus(order);
        }
        return orders;
    }

    @Transactional
    public void hideOrderForCustomer(String orderId, User customer) {
        if (customer == null || customer.getId() == null || customer.getId().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated customer ID is missing.");
        }

        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId)
        );

        if (!order.getUserId().equals(customer.getId())) {
            auditLogRepository.save(new AuditLog(
                    customer.getId(), customer.getName(), customer.getRole(), "ORDER_DELETE_DENIED",
                    orderId, "FAILURE", "Cross-customer unauthorized order deletion attempt."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: You do not own this order.");
        }

        String status = order.getStatus() != null ? order.getStatus().toUpperCase() : "";
        boolean isEligibleStatus = "DELIVERED".equals(status) || "COMPLETED".equals(status) || "CANCELLED".equals(status);
        if (!isEligibleStatus) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                    "Active orders cannot be deleted from order history. Only delivered, completed, or cancelled orders can be removed.");
        }

        // Prevent deletion if payment has unresolved verification or dispute
        if (paymentRepository != null) {
            List<Payment> payments = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(orderId);
            if (!payments.isEmpty()) {
                String ps = payments.get(0).getPaymentStatus() != null
                        ? payments.get(0).getPaymentStatus().toUpperCase() : "";
                if ("PAYMENT_REQUIRES_VERIFICATION".equals(ps) || ("PAYMENT_PENDING".equals(ps) && !"CANCELLED".equals(status))) {
                    throw new ResponseStatusException(HttpStatus.BAD_REQUEST,
                            "Orders with unresolved payment verification cannot be removed from order history.");
                }
            }
        }

        order.setHiddenByCustomer(true);
        orderRepository.save(order);

        auditLogRepository.save(new AuditLog(
                customer.getId(), customer.getName(), customer.getRole(), "ORDER_HIDDEN_BY_CUSTOMER",
                orderId, "SUCCESS", "Customer removed completed/cancelled order from personal order history (preserved for Admin/Audit)."
        ));
    }

    public Order getOrderById(String orderId, User user) {
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId)
        );

        // Security ownership check: Customers can only access their own orders
        if ("CUSTOMER".equals(user.getRole()) && !order.getUserId().equals(user.getId())) {
            auditLogRepository.save(new AuditLog(
                    user.getId(), user.getName(), user.getRole(), "ORDER_ACCESS_DENIED",
                    orderId, "FAILURE", "Cross-customer unauthorized order access attempt."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: You do not own this order.");
        }

        enrichPaymentStatus(order);
        return order;
    }

    private void enrichPaymentStatus(Order order) {
        if (order == null || paymentRepository == null) {
            return;
        }
        List<Payment> payments = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(order.getId());
        if (!payments.isEmpty() && payments.get(0).getPaymentStatus() != null) {
            order.setPaymentStatus(payments.get(0).getPaymentStatus());
        } else if ("COD".equalsIgnoreCase(order.getPaymentMethod())) {
            order.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");
        } else if ("PAYMENT_PENDING".equalsIgnoreCase(order.getStatus())) {
            order.setPaymentStatus("PAYMENT_PENDING");
        }
    }

    public List<Order> getAllOrdersForAdmin() {
        return orderRepository.findAllByOrderByCreatedAtDesc();
    }

    @Transactional
    public Order updateOrderStatus(String orderId, String newStatus, User admin) {
        Order order = orderRepository.findById(orderId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Order not found: " + orderId)
        );

        String previousStatus = order.getStatus();
        order.setStatus(newStatus.toUpperCase().trim());
        Order updated = orderRepository.save(order);

        auditLogRepository.save(new AuditLog(
                admin.getId(), admin.getName(), admin.getRole(), "ORDER_STATUS_CHANGED",
                order.getId(), "SUCCESS",
                String.format("Status transitioned from %s to %s", previousStatus, updated.getStatus())
        ));

        return updated;
    }
}
