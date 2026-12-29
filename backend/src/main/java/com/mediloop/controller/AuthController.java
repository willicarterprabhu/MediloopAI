package com.mediloop.controller;

import com.mediloop.dto.AuthRequest;
import com.mediloop.dto.AuthResponse;
import com.mediloop.dto.UserDto;
import com.mediloop.model.AuditLog;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.service.AuthService;
import jakarta.servlet.http.HttpServletRequest;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.Map;

@RestController
@RequestMapping("/api/auth")
public class AuthController {

    private final AuthService authService;
    private final AuditLogRepository auditLogRepository;

    public AuthController(AuthService authService, AuditLogRepository auditLogRepository) {
        this.authService = authService;
        this.auditLogRepository = auditLogRepository;
    }

    @PostMapping("/customer/register")
    public ResponseEntity<AuthResponse> registerCustomer(@RequestBody AuthRequest request) {
        return ResponseEntity.ok(authService.registerCustomer(request));
    }

    @PostMapping("/customer/login")
    public ResponseEntity<AuthResponse> loginCustomer(@RequestBody AuthRequest request, HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.loginCustomer(request, resolveClientIp(httpRequest)));
    }

    @PostMapping("/admin/login")
    public ResponseEntity<AuthResponse> loginAdmin(@RequestBody AuthRequest request, HttpServletRequest httpRequest) {
        return ResponseEntity.ok(authService.loginAdmin(request, resolveClientIp(httpRequest)));
    }

    private String resolveClientIp(HttpServletRequest request) {
        if (request == null) {
            return "unknown";
        }
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr() != null ? request.getRemoteAddr() : "unknown";
    }

    @GetMapping("/me")
    public ResponseEntity<UserDto> getMe(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        User user = authService.getAuthenticatedUser(authHeader);
        return ResponseEntity.ok(UserDto.fromEntity(user));
    }

    @PostMapping("/logout")
    public ResponseEntity<Map<String, String>> logout(@RequestHeader(value = "Authorization", required = false) String authHeader) {
        try {
            if (authHeader != null && authHeader.startsWith("Bearer ")) {
                User user = authService.getAuthenticatedUser(authHeader);
                auditLogRepository.save(new AuditLog(
                        user.getId(), user.getName(), user.getRole(), "LOGOUT",
                        user.getId(), "SUCCESS", "User session logged out."
                ));
            }
        } catch (Exception ignored) {}
        return ResponseEntity.ok(Map.of("message", "Logged out successfully"));
    }
}
