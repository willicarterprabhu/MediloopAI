package com.mediloop.controller;

import com.mediloop.dto.OrderCreateRequest;
import com.mediloop.model.Order;
import com.mediloop.model.User;
import com.mediloop.service.AuthService;
import com.mediloop.service.OrderService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/orders")
public class OrderController {

    private final OrderService orderService;
    private final AuthService authService;

    public OrderController(OrderService orderService, AuthService authService) {
        this.orderService = orderService;
        this.authService = authService;
    }

    @PostMapping
    public ResponseEntity<Order> createOrder(
            @RequestHeader(value = "Authorization", required = false) String authHeader,
            @RequestBody OrderCreateRequest request) {
        User customer = authService.getAuthenticatedUser(authHeader);
        Order order = orderService.placeOrder(request, customer);
        return ResponseEntity.ok(order);
    }

    @GetMapping("/my-orders")
    public ResponseEntity<List<Order>> getMyOrders(
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User customer = authService.getAuthenticatedUser(authHeader);
        if (!"CUSTOMER".equalsIgnoreCase(customer.getRole())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Customer session required to view personal order history."
            );
        }
        return ResponseEntity.ok(orderService.getOrdersForCustomer(customer));
    }

    @GetMapping("/{id}")
    public ResponseEntity<Order> getOrderById(
            @PathVariable("id") String orderId,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User user = authService.getAuthenticatedUser(authHeader);
        return ResponseEntity.ok(orderService.getOrderById(orderId, user));
    }

    @DeleteMapping("/{id}")
    public ResponseEntity<java.util.Map<String, Object>> deleteOrderFromHistory(
            @PathVariable("id") String orderId,
            @RequestHeader(value = "Authorization", required = false) String authHeader) {
        User customer = authService.getAuthenticatedUser(authHeader);
        if (!"CUSTOMER".equalsIgnoreCase(customer.getRole())) {
            throw new org.springframework.web.server.ResponseStatusException(
                    org.springframework.http.HttpStatus.FORBIDDEN,
                    "Customer session required."
            );
        }
        orderService.hideOrderForCustomer(orderId, customer);
        return ResponseEntity.ok(java.util.Map.of("success", true, "orderId", orderId));
    }
}
