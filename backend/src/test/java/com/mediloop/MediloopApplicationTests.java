package com.mediloop;

import com.mediloop.config.EnvConfigLoader;
import com.mediloop.dto.*;
import com.mediloop.service.MedicineComparisonService;
import com.mediloop.service.database.MySqlHealthCheckService;
import com.mediloop.service.pharmacy.PharmacyProvider;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class MediloopApplicationTests {

    @Test
    void testMedicineComparisonServiceCalculation() {
        // Mock provider 1 (Available)
        PharmacyProvider mockProvider1 = new PharmacyProvider() {
            @Override
            public String getName() { return "Tata 1mg"; }
            @Override
            public boolean isConfigured() { return true; }
            @Override
            public PharmacyOffer searchOffer(MedicineItemDto medicine, String city) {
                PharmacyOffer offer = new PharmacyOffer();
                offer.setProvider("Tata 1mg");
                offer.setAvailable(true);
                offer.setProductName("Dolo 650 Tablet");
                offer.setBrand("Micro Labs");
                offer.setPrice(30.0);
                offer.setMrp(34.0);
                offer.setDiscountPercent(12);
                offer.setInStock(true);
                offer.setDeliveryEta("24 hrs");
                offer.setSource("Anakin Wire tmg_search");
                offer.setVerifiedLive(true);
                return offer;
            }
        };

        // Mock provider 2 (Unavailable)
        PharmacyProvider mockProvider2 = new PharmacyProvider() {
            @Override
            public String getName() { return "PharmEasy"; }
            @Override
            public boolean isConfigured() { return false; }
            @Override
            public PharmacyOffer searchOffer(MedicineItemDto medicine, String city) {
                return PharmacyOffer.unavailable("PharmEasy", "No authorized public API");
            }
        };

        MedicineComparisonService service = new MedicineComparisonService(List.of(mockProvider1, mockProvider2));

        ComparisonRequest req = new ComparisonRequest();
        req.setCity("Chennai");
        req.setMedicines(List.of(new MedicineItemDto("Dolo 650", "650mg", "tablet", 10)));

        ComparisonResponse resp = service.compare(req);

        assertNotNull(resp);
        assertEquals(1, resp.getComparisons().size());
        MedicineComparisonDto comp = resp.getComparisons().get(0);
        assertEquals(2, comp.getOffers().size());
        assertNotNull(comp.getBestOffer());
        assertEquals("Tata 1mg", comp.getBestOffer().getProvider());
        assertEquals(30.0, comp.getBestOffer().getPrice());
    }

    @Test
    void testEnvConfigLoaderMasking() {
        String uri = "mongodb+srv://admin_user:mySecretPassword123@cluster0.p1ipsq6.mongodb.net/mediloop?retryWrites=true";
        String masked = EnvConfigLoader.maskUri(uri);
        assertFalse(masked.contains("mySecretPassword123"));
        assertTrue(masked.contains("admin_user:*****@cluster0.p1ipsq6.mongodb.net"));
    }

    @Test
    void testMySqlHealthCheckServiceDiagnosis() {
        MySqlHealthCheckService service = new MySqlHealthCheckService(null);
        ReflectionTestUtils.setField(service, "datasourceUrl", "jdbc:mysql://127.0.0.1:3306/mediloop");
        ReflectionTestUtils.setField(service, "datasourceUsername", "mediloop");

        Map<String, Object> result = service.checkConnectivity();
        assertEquals("NOT_CONFIGURED", result.get("status"));
        assertEquals("MySQL", result.get("type"));
        assertEquals("mediloop", result.get("username"));
    }

    @Test
    void testBcryptPasswordHashing() {
        org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder encoder =
                new org.springframework.security.crypto.bcrypt.BCryptPasswordEncoder();
        String rawPassword = "Customer@SecurePass2026!";
        String encoded = encoder.encode(rawPassword);

        assertNotEquals(rawPassword, encoded);
        assertTrue(encoder.matches(rawPassword, encoded));
        assertFalse(encoder.matches("WrongPassword", encoded));
    }

    @Test
    void testJwtTokenGenerationAndParsing() {
        com.mediloop.security.JwtService jwtService = new com.mediloop.security.JwtService();
        ReflectionTestUtils.setField(jwtService, "jwtSecret", "test-secret-key-that-is-at-least-32-bytes-long!");
        ReflectionTestUtils.setField(jwtService, "expirationMs", 3600000L);

        String token = jwtService.generateToken("u-test-123", "priya@example.com", "CUSTOMER", "Priya Raman");
        assertNotNull(token);
        assertTrue(jwtService.validateToken(token));

        io.jsonwebtoken.Claims claims = jwtService.parseToken(token);
        assertEquals("priya@example.com", claims.getSubject());
        assertEquals("CUSTOMER", claims.get("role"));
        assertEquals("u-test-123", claims.get("userId"));
        assertEquals("Priya Raman", claims.get("name"));
    }
}
