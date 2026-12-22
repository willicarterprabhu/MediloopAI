package com.mediloop.service;

import com.mediloop.dto.AuthRequest;
import com.mediloop.dto.AuthResponse;
import com.mediloop.dto.UserDto;
import com.mediloop.model.AuditLog;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.repository.UserRepository;
import com.mediloop.security.JwtService;
import io.jsonwebtoken.Claims;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.web.server.ResponseStatusException;

import java.time.Instant;
import java.util.UUID;

@Service
public class AuthService {

    private final UserRepository userRepository;
    private final OrderRepository orderRepository;
    private final AuditLogRepository auditLogRepository;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserRepository userRepository,
                       OrderRepository orderRepository,
                       AuditLogRepository auditLogRepository,
                       PasswordEncoder passwordEncoder,
                       JwtService jwtService) {
        this.userRepository = userRepository;
        this.orderRepository = orderRepository;
        this.auditLogRepository = auditLogRepository;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResponse registerCustomer(AuthRequest req) {
        if (req.getEmail() == null || req.getEmail().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email address is required.");
        }
        if (req.getPassword() == null || req.getPassword().length() < 6) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Password must be at least 6 characters.");
        }
        if (req.getName() == null || req.getName().trim().isEmpty()) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Name is required.");
        }

        String email = req.getEmail().trim().toLowerCase();
        if (userRepository.existsByEmail(email)) {
            auditLogRepository.save(new AuditLog(
                    null, email, "GUEST", "CUSTOMER_REGISTER_FAILED",
                    null, "FAILURE", "Registration rejected: Email already registered."
            ));
            throw new ResponseStatusException(HttpStatus.CONFLICT, "An account with this email already exists.");
        }

        User user = new User();
        user.setId("u-" + UUID.randomUUID().toString().substring(0, 8));
        user.setName(req.getName().trim());
        user.setEmail(email);
        user.setPassword(passwordEncoder.encode(req.getPassword()));
        user.setRole("CUSTOMER"); // Enforce CUSTOMER role
        user.setPhone(req.getPhone() != null ? req.getPhone().trim() : "");
        user.setStatus("ACTIVE");
        user.setVerifiedContributions(0);
        user.setCreatedAt(Instant.now());
        user.setLastLoginAt(Instant.now());

        User saved = userRepository.save(user);

        auditLogRepository.save(new AuditLog(
                saved.getId(), saved.getName(), "CUSTOMER", "CUSTOMER_REGISTERED",
                saved.getId(), "SUCCESS", "Customer registered successfully."
        ));

        String token = jwtService.generateToken(saved.getId(), saved.getEmail(), saved.getRole(), saved.getName());
        return new AuthResponse(token, UserDto.fromEntity(saved));
    }

    @Transactional
    public AuthResponse loginCustomer(AuthRequest req) {
        if (req.getEmail() == null || req.getPassword() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email and password are required.");
        }

        String email = req.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email).orElse(null);

        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            auditLogRepository.save(new AuditLog(
                    user != null ? user.getId() : null,
                    user != null ? user.getName() : email,
                    "CUSTOMER", "LOGIN_FAILED",
                    user != null ? user.getId() : null, "FAILURE",
                    "Failed customer login attempt for " + email
            ));
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid email or password.");
        }

        if (!"CUSTOMER".equals(user.getRole())) {
            auditLogRepository.save(new AuditLog(
                    user.getId(), user.getName(), user.getRole(), "LOGIN_FAILED",
                    user.getId(), "FAILURE", "Non-customer account attempted Customer Portal login."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "This account must log in through the Administrator Portal.");
        }

        if ("DISABLED".equalsIgnoreCase(user.getStatus())) {
            auditLogRepository.save(new AuditLog(
                    user.getId(), user.getName(), user.getRole(), "LOGIN_FAILED",
                    user.getId(), "FAILURE", "Disabled account attempted login."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Your account has been deactivated. Please contact support.");
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        auditLogRepository.save(new AuditLog(
                user.getId(), user.getName(), "CUSTOMER", "LOGIN_SUCCESS",
                user.getId(), "SUCCESS", "Customer logged in successfully."
        ));

        String token = jwtService.generateToken(user.getId(), user.getEmail(), user.getRole(), user.getName());
        return new AuthResponse(token, UserDto.fromEntity(user));
    }

    @Transactional
    public AuthResponse loginAdmin(AuthRequest req) {
        if (req.getEmail() == null || req.getPassword() == null) {
            throw new ResponseStatusException(HttpStatus.BAD_REQUEST, "Email and password are required.");
        }

        String email = req.getEmail().trim().toLowerCase();
        User user = userRepository.findByEmail(email).orElse(null);

        if (user == null || !passwordEncoder.matches(req.getPassword(), user.getPassword())) {
            auditLogRepository.save(new AuditLog(
                    user != null ? user.getId() : null,
                    user != null ? user.getName() : email,
                    "ADMIN", "ADMIN_LOGIN_FAILED",
                    user != null ? user.getId() : null, "FAILURE",
                    "Failed administrator login attempt for " + email
            ));
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Invalid administrator credentials.");
        }

        if (!"ADMIN".equals(user.getRole())) {
            auditLogRepository.save(new AuditLog(
                    user.getId(), user.getName(), user.getRole(), "ADMIN_LOGIN_FAILED",
                    user.getId(), "FAILURE", "Unauthorized non-admin attempted Administrator Portal access."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Access denied: Unauthorized administrative portal access.");
        }

        if ("DISABLED".equalsIgnoreCase(user.getStatus())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator account is inactive.");
        }

        user.setLastLoginAt(Instant.now());
        userRepository.save(user);

        auditLogRepository.save(new AuditLog(
                user.getId(), user.getName(), "ADMIN", "ADMIN_LOGIN_SUCCESS",
                user.getId(), "SUCCESS", "Administrator authenticated successfully."
        ));

        String token = jwtService.generateToken(user.getId(), user.getEmail(), user.getRole(), user.getName());
        return new AuthResponse(token, UserDto.fromEntity(user));
    }

    public User getAuthenticatedUser(String authHeader) {
        if (authHeader == null || !authHeader.startsWith("Bearer ")) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Missing or invalid authorization token.");
        }
        String token = authHeader.substring(7).trim();
        if (!jwtService.validateToken(token)) {
            throw new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Session expired or invalid. Please sign in again.");
        }
        Claims claims = jwtService.parseToken(token);
        String userId = claims.get("userId", String.class);
        User user;
        if (userId != null && !userId.trim().isEmpty()) {
            user = userRepository.findById(userId.trim()).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user account not found.")
            );
        } else {
            String email = claims.getSubject();
            user = userRepository.findByEmail(email).orElseThrow(() ->
                    new ResponseStatusException(HttpStatus.UNAUTHORIZED, "Authenticated user account not found.")
            );
        }
        if ("DISABLED".equalsIgnoreCase(user.getStatus())) {
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Account has been deactivated.");
        }
        return user;
    }

    public void requireAdmin(String authHeader) {
        User user = getAuthenticatedUser(authHeader);
        if (!"ADMIN".equals(user.getRole())) {
            auditLogRepository.save(new AuditLog(
                    user.getId(), user.getName(), user.getRole(), "ACCESS_DENIED",
                    null, "FAILURE", "Non-administrator attempted to access administrative resource."
            ));
            throw new ResponseStatusException(HttpStatus.FORBIDDEN, "Administrator privileges required.");
        }
    }
}
