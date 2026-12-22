package com.mediloop;

import com.mediloop.dto.OrderCreateRequest;
import com.mediloop.model.Medicine;
import com.mediloop.model.Order;
import com.mediloop.model.User;
import com.mediloop.repository.AuditLogRepository;
import com.mediloop.repository.MedicineRepository;
import com.mediloop.repository.OrderRepository;
import com.mediloop.service.OrderService;
import com.mediloop.service.PricingEngine;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.web.server.ResponseStatusException;

import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

public class UniversalPricingEngineTests {

    private OrderRepository orderRepository;
    private MedicineRepository medicineRepository;
    private AuditLogRepository auditLogRepository;
    private OrderService orderService;
    private User testUser;

    @BeforeEach
    void setUp() {
        orderRepository = mock(OrderRepository.class);
        medicineRepository = mock(MedicineRepository.class);
        auditLogRepository = mock(AuditLogRepository.class);
        orderService = new OrderService(orderRepository, medicineRepository, auditLogRepository);

        testUser = new User();
        testUser.setId("u-patient-01");
        testUser.setName("Rajesh Kannan");
        testUser.setEmail("rajesh@example.com");
        testUser.setRole("CUSTOMER");

        when(orderRepository.save(any(Order.class))).thenAnswer(invocation -> invocation.getArgument(0));
    }

    // 1. Pack Units Parsing
    @Test
    @DisplayName("Parse pack units from multiple formats: 10 Tablets, 15'S, strip of 10 capsules, bottle of 60")
    void testPackUnitsParsing() {
        assertEquals(10, PricingEngine.parsePackUnits("10 Tablets"));
        assertEquals(10, PricingEngine.parsePackUnits("strip of 10 capsules"));
        assertEquals(15, PricingEngine.parsePackUnits("Novamox 500mg Capsule 15'S"));
        assertEquals(15, PricingEngine.parsePackUnits("pack of 15"));
        assertEquals(60, PricingEngine.parsePackUnits("bottle of 60 tablets"));
        assertEquals(100, PricingEngine.parsePackUnits("100ml Syrup"));
        assertEquals(1, PricingEngine.parsePackUnits("pack of 1 sachet"));
        assertNull(PricingEngine.parsePackUnits(""));
        assertNull(PricingEngine.parsePackUnits(null));
    }

    // 2. Structured Dosage Schedule & Duration Parsing
    @Test
    @DisplayName("Dosage schedule derivation: 1-0-1, 2-0-2, twice daily, thrice a day, once daily")
    void testDosageScheduleDerivation() {
        // 1-0-1 for 5 days: (1 + 0 + 1) * 5 = 10 units
        PricingEngine.DosageScheduleResult r1 = PricingEngine.parseDosageSchedule("1-0-1", "5 days");
        assertTrue(r1.isComplete());
        assertEquals(2, r1.getAdministrationsPerDay());
        assertEquals(5, r1.getDurationDays());
        assertEquals(10, r1.getDerivedUnits());

        // 2-0-2 for 7 days: (2 + 0 + 2) * 7 = 28 units
        PricingEngine.DosageScheduleResult r2 = PricingEngine.parseDosageSchedule("2-0-2", "7 days");
        assertTrue(r2.isComplete());
        assertEquals(28, r2.getDerivedUnits());

        // twice daily for 10 days: 2 * 10 = 20 units
        PricingEngine.DosageScheduleResult r3 = PricingEngine.parseDosageSchedule("twice daily", "10 days");
        assertTrue(r3.isComplete());
        assertEquals(20, r3.getDerivedUnits());

        // thrice a day for 2 weeks: 3 * 14 = 42 units
        PricingEngine.DosageScheduleResult r4 = PricingEngine.parseDosageSchedule("thrice a day", "2 weeks");
        assertTrue(r4.isComplete());
        assertEquals(42, r4.getDerivedUnits());

        // once daily for 1 month: 1 * 30 = 30 units
        PricingEngine.DosageScheduleResult r5 = PricingEngine.parseDosageSchedule("once daily", "1 month");
        assertTrue(r5.isComplete());
        assertEquals(30, r5.getDerivedUnits());
    }

    // 3. Ambiguous and Missing Dosage Instruction Handling
    @Test
    @DisplayName("Flag ambiguous or missing dosage schedules without guessing values")
    void testAmbiguousDosageSchedules() {
        PricingEngine.DosageScheduleResult r1 = PricingEngine.parseDosageSchedule("as needed", "5 days");
        assertFalse(r1.isComplete());
        assertNotNull(r1.getError());

        PricingEngine.DosageScheduleResult r2 = PricingEngine.parseDosageSchedule("1-0-1", "");
        assertFalse(r2.isComplete());

        PricingEngine.DosageScheduleResult r3 = PricingEngine.parseDosageSchedule("", "7 days");
        assertFalse(r3.isComplete());
    }

    // 4. Prescribed Quantity Resolution Priority (Explicit vs Derived vs Ambiguous)
    @Test
    @DisplayName("Quantity resolution: Explicit prescription quantity takes primary precedence over derived")
    void testPrescribedQuantityResolution() {
        // Explicit 15 units takes precedence even if schedule implies 10
        PricingEngine.QuantityResult q1 = PricingEngine.resolvePrescribedQuantity(15, "1-0-1", "5 days");
        assertFalse(q1.isAmbiguous());
        assertEquals(15, q1.getPrescribedUnits());
        assertEquals("EXPLICIT_PRESCRIPTION", q1.getSource());

        // When explicit is null, structured schedule is used
        PricingEngine.QuantityResult q2 = PricingEngine.resolvePrescribedQuantity(null, "1-0-1", "5 days");
        assertFalse(q2.isAmbiguous());
        assertEquals(10, q2.getPrescribedUnits());
        assertEquals("DERIVED_DOSAGE", q2.getSource());

        // When neither is provided, flags as ambiguous
        PricingEngine.QuantityResult q3 = PricingEngine.resolvePrescribedQuantity(null, "", "");
        assertTrue(q3.isAmbiguous());
        assertNull(q3.getPrescribedUnits());
    }

    // 5. Exact Pack Multiples
    @Test
    @DisplayName("Pack pricing: Exact multiples (10 units with 10-pack requires exactly 1 pack)")
    void testExactPackMultiplePricing() {
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(10, 68.0, "10 Tablets", "PACK");
        assertTrue(res.isValid());
        assertEquals(1, res.getRequiredPacks());
        assertEquals(10, res.getSuppliedUnits());
        assertEquals(68.0, res.getFinalPrice());
        assertFalse(res.isRoundingApplied());
    }

    // 6. Quantities Requiring Partial Additional Packs (Whole-Pack Rounding)
    @Test
    @DisplayName("Pack pricing: 21 prescribed units in 10-pack requires 3 whole packs (30 units supplied)")
    void testPartialAdditionalPackPricing() {
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(21, 105.0, "strip of 10 capsules", "PACK");
        assertTrue(res.isValid());
        assertEquals(3, res.getRequiredPacks());
        assertEquals(30, res.getSuppliedUnits());
        assertEquals(315.0, res.getFinalPrice(), "3 packs * 105.0 = 315.0");
        assertTrue(res.isRoundingApplied());
    }

    // 7. Netmeds 15-pack for 21 prescribed units
    @Test
    @DisplayName("Netmeds 15'S pack: 21 prescribed units requires 2 packs (30 units supplied)")
    void testNetmeds15PackPricing() {
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(21, 104.98, "Novamox 500mg Capsule 15'S", "PACK");
        assertTrue(res.isValid());
        assertEquals(2, res.getRequiredPacks());
        assertEquals(30, res.getSuppliedUnits());
        assertEquals(209.96, res.getFinalPrice(), "2 packs * 104.98 = 209.96");
    }

    // 8. Verified Per-Unit Pricing
    @Test
    @DisplayName("Per-unit pricing: finalPrice = prescribedUnits * verifiedPricePerUnit")
    void testPerUnitPricing() {
        // e.g. Amoxicillin 500mg at statutory verified rate of 7.54 per unit for 10 units = 75.40
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(10, 7.54, "1 Capsule", "PER_UNIT");
        assertTrue(res.isValid());
        assertEquals(1, res.getRequiredPacks());
        assertEquals(10, res.getSuppliedUnits());
        assertEquals(75.40, res.getFinalPrice());
        assertEquals("PER_UNIT", res.getPriceBasis());
    }

    // 9. Verified Whole-Order Pricing
    @Test
    @DisplayName("Whole-order pricing: verified price covering whole order taken directly without re-multiplying")
    void testWholeOrderPricing() {
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(30, 250.0, "Bundle", "WHOLE_ORDER");
        assertTrue(res.isValid());
        assertEquals(250.0, res.getFinalPrice(), "Takes verified total directly");
        assertEquals("WHOLE_ORDER", res.getPriceBasis());
    }

    // 10. Missing or Unparseable Pack Size Error Handling
    @Test
    @DisplayName("Pack pricing fails when pack size is missing or unparseable")
    void testMissingPackSizeHandling() {
        PricingEngine.ItemPricingResult res = PricingEngine.calculateItemPricing(10, 50.0, "", "PACK");
        assertFalse(res.isValid());
        assertTrue(res.getError().contains("Missing or unparseable pack size"));
    }

    // 11. Invalid / Zero Price Rejection
    @Test
    @DisplayName("Pricing calculation rejects zero or negative verified prices")
    void testZeroPriceRejection() {
        PricingEngine.ItemPricingResult res1 = PricingEngine.calculateItemPricing(10, 0.0, "10 Tablets", "PACK");
        assertFalse(res1.isValid());

        PricingEngine.ItemPricingResult res2 = PricingEngine.calculateItemPricing(10, -10.0, "10 Tablets", "PACK");
        assertFalse(res2.isValid());
    }

    // 12. Full Order Flow Validation via OrderService: Subtotal and Total Agreement
    @Test
    @DisplayName("OrderService enforces Universal Pricing Engine calculation: Item subtotal, delivery fee, and persisted total agree")
    void testOrderPlacementCalculationAndPersistence() {
        // Prepare medicine mock
        Medicine med = new Medicine();
        med.setName("Amoxicillin 500mg");
        med.setPrice(68.0);
        med.setPackSize("10 Tablets");
        med.setStock(100);
        when(medicineRepository.findByNameContainingIgnoreCase("Amoxicillin 500mg"))
                .thenReturn(List.of(med));

        OrderCreateRequest req = new OrderCreateRequest();
        req.setAddress("12 GN Chetty Road");
        req.setCity("Chennai");
        req.setPincode("600017");

        OrderCreateRequest.OrderItemDto itemDto = new OrderCreateRequest.OrderItemDto();
        itemDto.setName("Amoxicillin 500mg");
        itemDto.setPrescribedUnits(21); // Prescribed: 21 tablets
        itemDto.setPackSize("10 Tablets"); // 10 tablets/pack -> 3 packs needed
        itemDto.setPrice(68.0); // 68.0/pack -> 3 * 68 = 204.0
        itemDto.setProvider("MediLoop Catalogue");
        itemDto.setPriceBasis("PACK");

        req.setItems(List.of(itemDto));
        req.setTotalAmount(234.0); // 204.0 subtotal + 30.0 delivery = 234.0

        Order saved = orderService.placeOrder(req, testUser);

        assertNotNull(saved);
        assertEquals(1, saved.getItems().size());
        assertEquals(3, saved.getItems().get(0).getQuantity(), "Must order 3 packs for 21 prescribed units");
        assertEquals(68.0, saved.getItems().get(0).getPrice(), "Price per pack is 68.0");
        assertEquals(234.0, saved.getTotalAmount(), "Total must be 204.0 + 30.0 = 234.0 exactly");
        assertEquals(21, saved.getItems().get(0).getPrescribedUnits());
        assertEquals(10, saved.getItems().get(0).getPackUnits());
    }

    // 13. Client-submitted Total Manipulation Prevention
    @Test
    @DisplayName("OrderService overrides manipulated or mismatched client total with authoritative backend calculation")
    void testClientTotalManipulationPrevention() {
        Medicine med = new Medicine();
        med.setName("Amoxicillin 500mg");
        med.setPrice(68.0);
        med.setPackSize("10 Tablets");
        med.setStock(100);
        when(medicineRepository.findByNameContainingIgnoreCase("Amoxicillin 500mg"))
                .thenReturn(List.of(med));

        OrderCreateRequest req = new OrderCreateRequest();
        OrderCreateRequest.OrderItemDto itemDto = new OrderCreateRequest.OrderItemDto();
        itemDto.setName("Amoxicillin 500mg");
        itemDto.setPrescribedUnits(10);
        itemDto.setPackSize("10 Tablets");
        itemDto.setPrice(68.0);
        req.setItems(List.of(itemDto));

        // Client maliciously sends 1.00 INR total instead of 68.0 + 30.0 = 98.0
        req.setTotalAmount(1.0);

        Order saved = orderService.placeOrder(req, testUser);

        assertEquals(98.0, saved.getTotalAmount(), "Backend must enforce correct calculated total of 98.0 INR");
    }

    // 14. Delivery Address & Locality Flexibility (Case-insensitive, typed localities)
    @Test
    @DisplayName("OrderService accepts diverse typed Chennai localities case-insensitively with verified service pincode")
    void testDeliveryAddressAcceptsVariousChennaiLocalities() {
        Medicine med = new Medicine();
        med.setName("Paracetamol 650mg");
        med.setPrice(30.0);
        med.setPackSize("10 Tablets");
        med.setStock(50);
        when(medicineRepository.findByNameContainingIgnoreCase("Paracetamol 650mg"))
                .thenReturn(List.of(med));

        String[] testLocalities = {"Anna Nagar", "anna nagar", "ANNA NAGAR", "T. Nagar", "Nungambakkam", "Velachery"};

        for (String locality : testLocalities) {
            OrderCreateRequest req = new OrderCreateRequest();
            req.setAddress("42, Gandhi Road, " + locality);
            req.setCity(locality);
            req.setPincode("600040");

            OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
            item.setName("Paracetamol 650mg");
            item.setPrescribedUnits(10);
            item.setPackSize("10 Tablets");
            item.setPrice(30.0);
            req.setItems(List.of(item));

            Order saved = orderService.placeOrder(req, testUser);
            assertNotNull(saved);
            assertEquals("42, Gandhi Road, " + locality, saved.getAddress());
            assertEquals(locality, saved.getCity());
            assertEquals("600040", saved.getPincode());
        }
    }

    // 15. Delivery Address Serviceability Enforcement
    @Test
    @DisplayName("OrderService rejects unserviceable delivery locations outside the Chennai service region")
    void testDeliveryAddressRejectsUnserviceablePincode() {
        OrderCreateRequest req = new OrderCreateRequest();
        req.setAddress("12 Connaught Place, New Delhi");
        req.setCity("Delhi");
        req.setPincode("110001"); // Delhi pincode outside Chennai 600xxx service region

        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("Paracetamol 650mg");
        item.setPrice(30.0);
        item.setPrescribedUnits(10);
        req.setItems(List.of(item));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> {
            orderService.placeOrder(req, testUser);
        });

        assertEquals(400, ex.getStatusCode().value());
        assertTrue(ex.getReason().contains("Chennai service area"), "Must explain Chennai delivery region constraint");
    }

    @Test
    @DisplayName("OrderService rejects malformed pincode")
    void testDeliveryAddressRejectsMalformedPincode() {
        OrderCreateRequest req = new OrderCreateRequest();
        req.setAddress("12 GN Road");
        req.setPincode("6000"); // Only 4 digits

        OrderCreateRequest.OrderItemDto item = new OrderCreateRequest.OrderItemDto();
        item.setName("Paracetamol 650mg");
        item.setPrice(30.0);
        item.setPrescribedUnits(10);
        req.setItems(List.of(item));

        ResponseStatusException ex = assertThrows(ResponseStatusException.class, () -> {
            orderService.placeOrder(req, testUser);
        });

        assertEquals(400, ex.getStatusCode().value());
        assertTrue(ex.getReason().contains("must be exactly 6 digits"));
    }
}
