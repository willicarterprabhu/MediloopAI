package com.mediloop.service;

import com.mediloop.dto.AdminStatsDto;
import com.mediloop.dto.StockUpdateDto;
import com.mediloop.dto.UserDto;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Medicine;
import com.mediloop.model.Order;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.MedicineRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.UserRepository;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;
import java.util.stream.Collectors;

@Service
public class AdminService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final MedicineRepository medicineRepository;
    private final AuditLogRepository auditLogRepository;
    private final com.mediloop.repository.PrescriptionRepository prescriptionRepository;
    private final com.mediloop.repository.PaymentRepository paymentRepository;

    public AdminService(UserRepository userRepository,
                        OrderRepository orderRepository,
                        MedicineRepository medicineRepository,
                        AuditLogRepository auditLogRepository,
                        com.mediloop.repository.PrescriptionRepository prescriptionRepository,
                        com.mediloop.repository.PaymentRepository paymentRepository) {
        this.userRepository = userRepository;
        this.orderRepository = orderRepository;
        this.medicineRepository = medicineRepository;
        this.auditLogRepository = auditLogRepository;
        this.prescriptionRepository = prescriptionRepository;
        this.paymentRepository = paymentRepository;
    }

    public AdminStatsDto getDashboardStats() {
        AdminStatsDto stats = new AdminStatsDto();
        stats.setTotalUsers(userRepository.countByRole("CUSTOMER"));
        stats.setTotalOrders(orderRepository.count());

        Instant startOfToday = Instant.now().truncatedTo(ChronoUnit.DAYS);
        stats.setOrdersToday(orderRepository.countByCreatedAtAfter(startOfToday));

        stats.setOrdersAwaitingProcessing(orderRepository.countByStatus("PLACED"));
        stats.setConfirmedOrders(orderRepository.countByStatus("CONFIRMED"));
        stats.setDispatchedOrders(orderRepository.countByStatus("DISPATCHED"));
        stats.setDeliveredOrders(orderRepository.countByStatus("DELIVERED"));
        stats.setCancelledOrders(orderRepository.countByStatus("CANCELLED"));

        stats.setTotalMedicines(medicineRepository.count());
        stats.setLowStockMedicines(medicineRepository.countByStockLessThanEqual(50));
        stats.setPendingPrescriptions(prescriptionRepository.countByStatus("UNDER_REVIEW"));
        stats.setPendingPaymentVerifications(paymentRepository.countByPaymentStatus("PAYMENT_REQUIRES_VERIFICATION"));

        stats.setRecentOrders(orderRepository.findTop5ByOrderByCreatedAtDesc());
        stats.setRecentAuditLogs(auditLogRepository.findTop5ByOrderByTimestampDesc());

        return stats;
    }

    public List<Order> getOrders(String status, String search) {
        List<Order> orders;
        if (status != null && !status.trim().isEmpty() && !"ALL".equalsIgnoreCase(status.trim())) {
            orders = orderRepository.findByStatusOrderByCreatedAtDesc(status.toUpperCase().trim());
        } else {
            orders = orderRepository.findAllByOrderByCreatedAtDesc();
        }

        if (search != null && !search.trim().isEmpty()) {
            String q = search.trim().toLowerCase();
            orders = orders.stream()
                    .filter(o -> (o.getId() != null && o.getId().toLowerCase().contains(q))
                            || (o.getCustomerName() != null && o.getCustomerName().toLowerCase().contains(q))
                            || (o.getCustomerEmail() != null && o.getCustomerEmail().toLowerCase().contains(q)))
                    .collect(Collectors.toList());
        }
        for (Order o : orders) {
            List<com.mediloop.model.Payment> payments = paymentRepository.findByOrderIdOrderByInitiatedAtDesc(o.getId());
            if (!payments.isEmpty() && payments.get(0).getPaymentStatus() != null) {
                o.setPaymentStatus(payments.get(0).getPaymentStatus());
            } else if ("COD".equalsIgnoreCase(o.getPaymentMethod())) {
                o.setPaymentStatus("PAYMENT_DUE_ON_DELIVERY");
            }
        }
        return orders;
    }

    public List<Medicine> getInventory() {
        return medicineRepository.findAll();
    }

    @Transactional
    public Medicine updateStock(String medicineId, StockUpdateDto dto, User admin) {
        Medicine med = medicineRepository.findById(medicineId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "Medicine not found: " + medicineId)
        );

        if (dto.getStock() != null) {
            if (dto.getStock() < 0) {
                throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Stock cannot be negative.");
            }
            int oldStock = med.getStock();
            med.setStock(dto.getStock());
            auditLogRepository.save(new AuditLog(
                    admin.getId(), admin.getName(), "ADMIN", "STOCK_UPDATED",
                    med.getId(), "SUCCESS",
                    String.format("Stock for %s updated from %d to %d", med.getName(), oldStock, med.getStock())
            ));
        }

        if (dto.getPrice() != null && dto.getPrice() > 0) {
            med.setPrice(dto.getPrice());
        }
        if (dto.getReorderThreshold() != null && dto.getReorderThreshold() >= 0) {
            med.setReorderThreshold(dto.getReorderThreshold());
        }

        return medicineRepository.save(med);
    }

    @Transactional
    public Medicine addMedicine(Medicine medicine, User admin) {
        if (medicine.getId() == null || medicine.getId().trim().isEmpty()) {
            medicine.setId("m-" + UUID.randomUUID().toString().substring(0, 6));
        }
        Medicine saved = medicineRepository.save(medicine);
        auditLogRepository.save(new AuditLog(
                admin.getId(), admin.getName(), "ADMIN", "MEDICINE_ADDED",
                saved.getId(), "SUCCESS", "Added new medicine to inventory: " + saved.getName()
        ));
        return saved;
    }

    public List<UserDto> getUsers() {
        List<User> customers = userRepository.findByRoleOrderByCreatedAtDesc("CUSTOMER");
        List<UserDto> dtos = new ArrayList<>();
        for (User u : customers) {
            UserDto dto = UserDto.fromEntity(u);
            dto.setOrderCount((long) orderRepository.findByUserIdOrderByCreatedAtDesc(u.getId()).size());
            dtos.add(dto);
        }
        return dtos;
    }

    @Transactional
    public UserDto updateUserStatus(String userId, String status, User admin) {
        User user = userRepository.findById(userId).orElseThrow(() ->
                new ResponseStatusException(HttpStatus.NOT_FOUND, "User not found: " + userId)
        );

        String previousStatus = user.getStatus();
        user.setStatus(status.toUpperCase().trim());
        User updated = userRepository.save(user);

        auditLogRepository.save(new AuditLog(
                admin.getId(), admin.getName(), "ADMIN", "USER_STATUS_CHANGED",
                user.getId(), "SUCCESS",
                String.format("User %s status changed from %s to %s", user.getEmail(), previousStatus, updated.getStatus())
        ));

        UserDto dto = UserDto.fromEntity(updated);
        dto.setOrderCount((long) orderRepository.findByUserIdOrderByCreatedAtDesc(user.getId()).size());
        return dto;
    }

    public List<AuditLog> getAuditLogs(String role, String action, String search) {
        List<AuditLog> logs = auditLogRepository.findAllByOrderByTimestampDesc();

        return logs.stream().filter(log -> {
            boolean matches = true;
            if (role != null && !role.trim().isEmpty() && !"ALL".equalsIgnoreCase(role.trim())) {
                matches = matches && role.equalsIgnoreCase(log.getActorRole());
            }
            if (action != null && !action.trim().isEmpty() && !"ALL".equalsIgnoreCase(action.trim())) {
                matches = matches && action.equalsIgnoreCase(log.getAction());
            }
            if (search != null && !search.trim().isEmpty()) {
                String q = search.trim().toLowerCase();
                matches = matches && (
                        (log.getActorName() != null && log.getActorName().toLowerCase().contains(q)) ||
                        (log.getAction() != null && log.getAction().toLowerCase().contains(q)) ||
                        (log.getDetails() != null && log.getDetails().toLowerCase().contains(q))
                );
            }
            return matches;
        }).collect(Collectors.toList());
    }
}
