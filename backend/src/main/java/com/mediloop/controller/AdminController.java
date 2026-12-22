package com.mediloop.controller;

import com.mediloop.dto.AdminStatsDto;
import com.mediloop.dto.StatusUpdateDto;
import com.mediloop.dto.StockUpdateDto;
import com.mediloop.dto.UserDto;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Medicine;
import com.mediloop.model.Order;
import com.mediloop.model.User;
import com.mediloop.service.AdminService;
import com.mediloop.service.AuthService;
import com.mediloop.service.OrderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/admin")
public class AdminController {

    private final AdminService adminService;
    private final OrderService orderService;
    private final AuthService authService;

    public AdminController(AdminService adminService, OrderService orderService, AuthService authService) {
        this.adminService = adminService;
        this.orderService = orderService;
        this.authService = authService;
    }

    @GetMapping("/stats")
    public ResponseEntity<AdminStatsDto> getStats(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.getDashboardStats());
    }

    @GetMapping("/orders")
    public ResponseEntity<List<Order>> getOrders(
            @RequestParam(value = "status", required = false) String status,
            @RequestParam(value = "search", required = false) String search,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.getOrders(status, search));
    }

    @RequestMapping(value = "/orders/{id}/status", method = {RequestMethod.PUT, RequestMethod.PATCH})
    public ResponseEntity<Order> updateOrderStatus(
            @PathVariable("id") String orderId,
            @RequestBody StatusUpdateDto statusDto,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User admin = authService.getAuthenticatedUser(authHeader);
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(orderService.updateOrderStatus(orderId, statusDto.getStatus(), admin));
    }

    @GetMapping("/inventory")
    public ResponseEntity<List<Medicine>> getInventory(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.getInventory());
    }

    @PostMapping("/inventory")
    public ResponseEntity<Medicine> addMedicine(
            @RequestBody Medicine medicine,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User admin = authService.getAuthenticatedUser(authHeader);
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.addMedicine(medicine, admin));
    }

    @PutMapping("/inventory/{id}/stock")
    public ResponseEntity<Medicine> updateStock(
            @PathVariable("id") String medicineId,
            @RequestBody StockUpdateDto stockDto,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User admin = authService.getAuthenticatedUser(authHeader);
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.updateStock(medicineId, stockDto, admin));
    }

    @GetMapping("/users")
    public ResponseEntity<List<UserDto>> getUsers(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.getUsers());
    }

    @PutMapping("/users/{id}/status")
    public ResponseEntity<UserDto> updateUserStatus(
            @PathVariable("id") String userId,
            @RequestBody StatusUpdateDto statusDto,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User admin = authService.getAuthenticatedUser(authHeader);
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.updateUserStatus(userId, statusDto.getStatus(), admin));
    }

    @GetMapping("/audit-log")
    public ResponseEntity<List<AuditLog>> getAuditLog(
            @RequestParam(value = "role", required = false) String role,
            @RequestParam(value = "action", required = false) String action,
            @RequestParam(value = "search", required = false) String search,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        authService.requireAdmin(authHeader);
        return ResponseEntity.ok(adminService.getAuditLogs(role, action, search));
    }
}
