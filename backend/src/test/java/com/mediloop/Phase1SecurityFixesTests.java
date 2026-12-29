package com.mediloop;

import com.mediloop.dto.*;
import com.mediloop.model.AuditLog;
import com.mediloop.model.Order;
import com.mediloop.model.Payment;
import com.mediloop.model.User;
import com.mediloop.repository.*;
import com.mediloop.security.JwtService;
import com.mediloop.service.*;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import org.springframework.http.HttpStatus;
import org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.test.util.ReflectionTestUtils;
import org.springframework.web.server.ResponseStatusException;

import java.time.Clock;
import java.time.Instant;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.atomic.AtomicReference;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
class Phase1SecurityFixesTests {

    @Mock
    private PaymentRepository paymentRepository;
    @Mock
    private OrderRepository orderRepository;
    @Mock
    private MedicineRepository medicineRepository;
    @Mock
    private AuditLogRepository auditLogRepository;
    @Mock
    private UserRepository userRepository;

    private JwtService jwtService;

    private PaymentService paymentService;
    private OrderService orderService;
    private PasswordEncoder passwordEncoder;
    private AtomicReference<Instant> testNow;
    private LoginAttemptService loginAttemptService;
    private AuthService authService;

    private User customer;
    private User admin;
    private Order confirmedUpiOrder;
    private Payment verifiedPayment;

    @BeforeEach
    void setUp() {
        paymentService = new PaymentService(paymentRepository, orderRepository, auditLogRepository);
        ReflectionTestUtils.setField(paymentService, "recipientUpiId", "mediloop@upi");
        ReflectionTestUtils.setField(paymentService, "recipientName", "MediLoop AI");

        orderService = new OrderService(orderRepository, medicineRepository, auditLogRepository, paymentRepository);
        passwordEncoder = new BCryptPasswordEncoder();

        testNow = new AtomicReference<>(Instant.parse("2026-12-28T10:00:00Z"));
        Clock mutableClock = new Clock() {
            @Override
            public java.time.ZoneId getZone() { return ZoneOffset.UTC; }
            @Override
            public Clock withZone(java.time.ZoneId zone) { return this; }
            @Override
            public Instant instant() { return testNow.get(); }
        };

        // Instantiate LoginAttemptService with mutable test clock via Reflection/package-private or subclass
        loginAttemptService = createLoginAttemptServiceWithClock(mutableClock);
        jwtService = new JwtService();
        ReflectionTestUtils.setField(jwtService, "expirationMs", 86400000L);
        authService = new AuthService(userRepository, orderRepository, auditLogRepository, passwordEncoder, jwtService, loginAttemptService);

        customer = new User();
        customer.setId("usr-cust-1");
        customer.setName("Test Customer");
        customer.setEmail("customer@mediloop.com");
        customer.setPassword(passwordEncoder.encode("SecurePass123"));
        customer.setRole("CUSTOMER");
        customer.setStatus("ACTIVE");

        admin = new User();
        admin.setId("usr-admin-1");
        admin.setName("Admin User");
        admin.setEmail("admin@mediloop.com");
        admin.setPassword(passwordEncoder.encode("AdminPass123"));
        admin.setRole("ADMIN");
        admin.setStatus("ACTIVE");

        confirmedUpiOrder = new Order();
        confirmedUpiOrder.setId("ord-upi-1");
        confirmedUpiOrder.setUserId(customer.getId());
        confirmedUpiOrder.setTotalAmount(250.0);
        confirmedUpiOrder.setPaymentMethod("UPI");
        confirmedUpiOrder.setStatus("CONFIRMED");

        verifiedPayment = new Payment();
        verifiedPayment.setId("pay-upi-1");
        verifiedPayment.setOrderId(confirmedUpiOrder.getId());
        verifiedPayment.setTransactionReference("ML-TXN-VERIFIED1");
        verifiedPayment.setAmount(250.0);
        verifiedPayment.setPaymentMethod("UPI");
        verifiedPayment.setPaymentStatus("PAYMENT_SUCCESS");
    }

    private LoginAttemptService createLoginAttemptServiceWithClock(Clock clock) {
        try {
            var ctor = LoginAttemptService.class.getDeclaredConstructor(Clock.class);
            ctor.setAccessible(true);
            return ctor.newInstance(clock);
        } catch (Exception e) {
            throw new RuntimeException(e);
        }
    }

    @Test
    void testUpiCallbackReplay_SuccessFollowedByFailedCancelledOrRequiresVerification_IsIgnored() {
        when(paymentRepository.findByTransactionReference("ML-TXN-VERIFIED1")).thenReturn(Optional.of(verifiedPayment));
        when(orderRepository.findById("ord-upi-1")).thenReturn(Optional.of(confirmedUpiOrder));

        for (String replayStatus : List.of("FAILED", "CANCELLED", "PAYMENT_REQUIRES_VERIFICATION")) {
            PaymentCallbackDto dto = new PaymentCallbackDto();
            dto.setTransactionReference("ML-TXN-VERIFIED1");
            dto.setStatus(replayStatus);

            PaymentStatusDto result = paymentService.handleCallback(dto, customer);

            assertEquals("PAYMENT_SUCCESS", result.getPaymentStatus());
            assertEquals("PAYMENT_SUCCESS", verifiedPayment.getPaymentStatus());
            assertEquals("CONFIRMED", confirmedUpiOrder.getStatus());
        }

        verify(paymentRepository, never()).save(any(Payment.class));
        verify(orderRepository, never()).save(any(Order.class));
        verify(auditLogRepository, times(3)).save(argThat(log ->
                "PAYMENT_CALLBACK_REPLAY_IGNORED".equals(log.getAction())));
    }

    @Test
    void testAdminReconcile_SuccessfulPaymentDowngradePrevented() {
        when(paymentRepository.findById("pay-upi-1")).thenReturn(Optional.of(verifiedPayment));

        AdminPaymentReconcileDto dto = new AdminPaymentReconcileDto();
        dto.setNewStatus("PAYMENT_FAILED");
        dto.setReason("Attempted downgrade");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> paymentService.adminReconcile("pay-upi-1", dto, admin));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
        assertEquals("PAYMENT_SUCCESS", verifiedPayment.getPaymentStatus());
    }

    @Test
    void testAdminReconcile_InvalidStatusRejected() {
        AdminPaymentReconcileDto dto = new AdminPaymentReconcileDto();
        dto.setNewStatus("HACKED_APPROVED");

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> paymentService.adminReconcile("pay-upi-1", dto, admin));

        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
        verify(paymentRepository, never()).save(any());
    }

    @Test
    void testCardPaymentBypassPrevention_OrderAndPaymentRejected() {
        OrderCreateRequest req = new OrderCreateRequest();
        req.setPaymentMethod("CARD");
        req.setAddress("123 Main St");
        req.setCity("Chennai");
        req.setPincode("600001");

        ResponseStatusException orderEx = assertThrows(ResponseStatusException.class,
                () -> orderService.placeOrder(req, customer));
        assertEquals(HttpStatus.BAD_REQUEST, orderEx.getStatusCode());

        Order cardOrder = new Order();
        cardOrder.setId("ord-card-1");
        cardOrder.setUserId(customer.getId());
        cardOrder.setPaymentMethod("CARD");
        cardOrder.setTotalAmount(150.0);
        cardOrder.setStatus("PAYMENT_PENDING");
        when(orderRepository.findById("ord-card-1")).thenReturn(Optional.of(cardOrder));

        ResponseStatusException payEx = assertThrows(ResponseStatusException.class,
                () -> paymentService.initiatePayment("ord-card-1", "UPI", customer));
        assertEquals(HttpStatus.BAD_REQUEST, payEx.getStatusCode());
    }

    @Test
    void testLoginBruteForce_ProgressiveDelayAndTemporaryAccountLockoutWithRecovery() {
        when(userRepository.findByEmail("customer@mediloop.com")).thenReturn(Optional.of(customer));

        AuthRequest badReq = new AuthRequest();
        badReq.setEmail("customer@mediloop.com");
        badReq.setPassword("WrongPass!");

        // Attempts 1, 2, 3 fail with 401; attempt 3 triggers progressive delay (2s)
        for (int i = 0; i < 3; i++) {
            ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                    () -> authService.loginCustomer(badReq, "10.0.0.1"));
            assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatusCode());
            assertEquals("Invalid email or password.", ex.getReason());
        }

        // Immediate attempt 4 is blocked by progressive delay (429)
        ResponseStatusException delayEx = assertThrows(ResponseStatusException.class,
                () -> authService.loginCustomer(badReq, "10.0.0.1"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, delayEx.getStatusCode());

        // Advance clock past 2s progressive delay -> attempt 4 fails with 401 (triggers 4s delay)
        testNow.set(testNow.get().plusSeconds(3));
        assertEquals(HttpStatus.UNAUTHORIZED, assertThrows(ResponseStatusException.class,
                () -> authService.loginCustomer(badReq, "10.0.0.1")).getStatusCode());

        // Advance clock past 4s progressive delay -> attempt 5 fails with 401 and triggers 5-min lockout
        testNow.set(testNow.get().plusSeconds(5));
        assertEquals(HttpStatus.UNAUTHORIZED, assertThrows(ResponseStatusException.class,
                () -> authService.loginCustomer(badReq, "10.0.0.1")).getStatusCode());

        // Attempt 6 is blocked by ACCOUNT_LOCKED (429) even with correct password
        AuthRequest goodReq = new AuthRequest();
        goodReq.setEmail("customer@mediloop.com");
        goodReq.setPassword("SecurePass123");

        ResponseStatusException lockedEx = assertThrows(ResponseStatusException.class,
                () -> authService.loginCustomer(goodReq, "10.0.0.1"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, lockedEx.getStatusCode());
        verify(auditLogRepository, atLeastOnce()).save(argThat(log -> "LOGIN_LOCKED".equals(log.getAction())));

        // Advance clock past 5-minute lockout -> legitimate user recovers automatically
        testNow.set(testNow.get().plusSeconds(301));
        AuthResponse response = authService.loginCustomer(goodReq, "10.0.0.1");
        assertNotNull(response.getToken());
    }

    @Test
    void testLoginBruteForce_PerIpRateLimitingAcrossMultipleEmails() {
        when(userRepository.findByEmail(anyString())).thenReturn(Optional.empty());

        for (int i = 0; i < LoginAttemptService.MAX_IP_ATTEMPTS; i++) {
            AuthRequest req = new AuthRequest();
            req.setEmail("nonexistent" + i + "@mediloop.com");
            req.setPassword("WrongPass123");
            ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                    () -> authService.loginCustomer(req, "192.168.1.99"));
            assertEquals(HttpStatus.UNAUTHORIZED, ex.getStatusCode());
            assertEquals("Invalid email or password.", ex.getReason());
        }

        // Next attempt from same IP with a fresh email is rate-limited (429)
        AuthRequest blockedReq = new AuthRequest();
        blockedReq.setEmail("freshuser@mediloop.com");
        blockedReq.setPassword("WrongPass123");
        ResponseStatusException ipEx = assertThrows(ResponseStatusException.class,
                () -> authService.loginCustomer(blockedReq, "192.168.1.99"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ipEx.getStatusCode());
        verify(auditLogRepository, atLeastOnce()).save(argThat(log -> "LOGIN_RATE_LIMITED".equals(log.getAction())));
    }

    @Test
    void testLoginBruteForce_CrossPortalCustomerAdminBypassPrevented() {
        when(userRepository.findByEmail("admin@mediloop.com")).thenReturn(Optional.of(admin));

        AuthRequest badReq = new AuthRequest();
        badReq.setEmail("admin@mediloop.com");
        badReq.setPassword("WrongPass!");

        // 3 failures on Customer endpoint + 2 failures on Admin endpoint = 5 total -> locked across both!
        for (int i = 0; i < 3; i++) {
            testNow.set(testNow.get().plusSeconds(10));
            assertEquals(HttpStatus.UNAUTHORIZED, assertThrows(ResponseStatusException.class,
                    () -> authService.loginCustomer(badReq, "10.0.0.5")).getStatusCode());
        }
        for (int i = 0; i < 2; i++) {
            testNow.set(testNow.get().plusSeconds(10));
            assertEquals(HttpStatus.UNAUTHORIZED, assertThrows(ResponseStatusException.class,
                    () -> authService.loginAdmin(badReq, "10.0.0.5")).getStatusCode());
        }

        // Now even Admin login endpoint rejects with 429 TOO_MANY_REQUESTS
        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.loginAdmin(badReq, "10.0.0.5"));
        assertEquals(HttpStatus.TOO_MANY_REQUESTS, ex.getStatusCode());
    }

    @Test
    void testPasswordValidation_MinimumEightCharactersEnforced() {
        AuthRequest shortPassReq = new AuthRequest();
        shortPassReq.setName("New User");
        shortPassReq.setEmail("newuser@mediloop.com");
        shortPassReq.setPassword("1234567"); // 7 chars

        ResponseStatusException ex = assertThrows(ResponseStatusException.class,
                () -> authService.registerCustomer(shortPassReq));
        assertEquals(HttpStatus.BAD_REQUEST, ex.getStatusCode());
        assertTrue(ex.getReason().contains("8 characters"));

        AuthRequest validPassReq = new AuthRequest();
        validPassReq.setName("New User");
        validPassReq.setEmail("newuser@mediloop.com");
        validPassReq.setPassword("12345678"); // 8 chars

        when(userRepository.existsByEmail("newuser@mediloop.com")).thenReturn(false);
        when(userRepository.save(any(User.class))).thenAnswer(inv -> inv.getArgument(0));

        AuthResponse res = authService.registerCustomer(validPassReq);
        assertNotNull(res.getToken());
    }
}
