package com.mediloop.service.pharmacy;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.mediloop.dto.MedicineItemDto;
import com.mediloop.dto.PharmacyOffer;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

import java.net.URI;
import java.net.URLEncoder;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.time.Duration;
import java.util.*;

@Component
@Order(1)
public class NetmedsApifyProvider implements PharmacyProvider {

    private static final Logger log = LoggerFactory.getLogger(NetmedsApifyProvider.class);
    private static final String PROVIDER_NAME = "Netmeds";
    private static final String WIRE_TASK_URL = "https://api.anakin.io/v1/wire/task";
    private static final String WIRE_JOB_URL = "https://api.anakin.io/v1/wire/jobs/";

    @Value("${anakin.api.key:}")
    private String anakinApiKey;

    @Value("${apify.api.token:}")
    private String apifyToken;

    private final ObjectMapper objectMapper = new ObjectMapper();
    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(10))
            .build();

    @Override
    public String getName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isConfigured() {
        boolean hasAnakin = anakinApiKey != null && !anakinApiKey.trim().isEmpty() && !anakinApiKey.equals("your_anakin_api_key_here");
        boolean hasApify = apifyToken != null && !apifyToken.trim().isEmpty() && !apifyToken.equals("your_apify_api_token_here");
        return hasAnakin || hasApify;
    }

    @Override
    public PharmacyOffer searchOffer(MedicineItemDto medicine, String city) {
        if (!isConfigured()) {
            return PharmacyOffer.unavailable(PROVIDER_NAME, "Neither ANAKIN_API_KEY nor APIFY_API_TOKEN is configured");
        }

        String rawQuery = medicine.getName();
        if (rawQuery == null || rawQuery.trim().isEmpty()) {
            return PharmacyOffer.unavailable(PROVIDER_NAME, "No medicine name specified");
        }

        if (anakinApiKey != null && !anakinApiKey.trim().isEmpty() && !anakinApiKey.equals("your_anakin_api_key_here")) {
            PharmacyOffer offer = searchViaAnakinWire(rawQuery, medicine);
            if (offer != null && offer.isAvailable()) {
                return offer;
            }
            if (offer != null && !offer.isAvailable()) {
                return offer;
            }
        }

        if (apifyToken != null && !apifyToken.trim().isEmpty() && !apifyToken.equals("your_apify_api_token_here")) {
            PharmacyOffer offer = searchViaApify(rawQuery, medicine);
            if (offer != null) {
                return offer;
            }
        }

        return PharmacyOffer.unavailable(PROVIDER_NAME, "No matching products found on Netmeds");
    }

    private PharmacyOffer searchViaAnakinWire(String rawQuery, MedicineItemDto medicine) {
        List<String> candidates = buildCandidates(rawQuery, medicine.getStrength());
        for (String q : candidates) {
            try {
                log.info("Searching Netmeds via Anakin Wire nm_search for: '{}'", q);
                Map<String, Object> params = new HashMap<>();
                params.put("query", q);

                Map<String, Object> taskPayload = new HashMap<>();
                taskPayload.put("action_id", "nm_search");
                taskPayload.put("params", params);

                String requestBodyJson = objectMapper.writeValueAsString(taskPayload);

                HttpRequest taskRequest = HttpRequest.newBuilder()
                        .uri(URI.create(WIRE_TASK_URL))
                        .header("Content-Type", "application/json")
                        .header("Authorization", "Bearer " + anakinApiKey.trim())
                        .header("X-API-Key", anakinApiKey.trim())
                        .timeout(Duration.ofSeconds(10))
                        .POST(HttpRequest.BodyPublishers.ofString(requestBodyJson))
                        .build();

                HttpResponse<String> taskResponse = httpClient.send(taskRequest, HttpResponse.BodyHandlers.ofString());
                if (taskResponse.statusCode() >= 400) {
                    log.warn("Netmeds nm_search task creation returned HTTP {}: {}", taskResponse.statusCode(), taskResponse.body());
                    continue;
                }

                JsonNode taskRoot = objectMapper.readTree(taskResponse.body());
                String jobId = taskRoot.path("id").asText(taskRoot.path("job_id").asText(""));
                if (jobId.isEmpty()) {
                    continue;
                }

                long start = System.currentTimeMillis();
                while (System.currentTimeMillis() - start < 10000) {
                    Thread.sleep(1000);
                    HttpRequest pollRequest = HttpRequest.newBuilder()
                            .uri(URI.create(WIRE_JOB_URL + jobId))
                            .header("Authorization", "Bearer " + anakinApiKey.trim())
                            .header("X-API-Key", anakinApiKey.trim())
                            .timeout(Duration.ofSeconds(6))
                            .GET()
                            .build();

                    HttpResponse<String> pollResp = httpClient.send(pollRequest, HttpResponse.BodyHandlers.ofString());
                    if (pollResp.statusCode() >= 400) continue;

                    JsonNode pollRoot = objectMapper.readTree(pollResp.body());
                    String status = pollRoot.path("status").asText("");
                    if ("completed".equalsIgnoreCase(status) || "success".equalsIgnoreCase(status)) {
                        JsonNode items = pollRoot.path("data").path("data").path("items");
                        if (items.isArray() && items.size() > 0) {
                            PharmacyOffer offer = parseNetmedsItems(items, rawQuery, medicine);
                            if (offer != null) {
                                return offer;
                            }
                        }
                        break;
                    } else if ("failed".equalsIgnoreCase(status)) {
                        break;
                    }
                }
            } catch (Exception e) {
                log.warn("Netmeds Anakin search failed for query '{}': {}", q, e.getMessage());
            }
        }
        return null;
    }

    private List<String> buildCandidates(String rawQuery, String strength) {
        LinkedHashSet<String> candidates = new LinkedHashSet<>();
        String base = rawQuery.replaceAll("(?i)\\(.*?\\)", "").trim();
        String simplified = base.replaceAll("(?i)\\b(capsule|tablet|syrup|injection|drops|ointment|gel|cream)\\b", "").trim();

        String lower = base.toLowerCase();
        if (lower.contains("amoxicillin") || lower.contains("amoxycillin")) {
            candidates.add("Novamox 500 Capsule");
            candidates.add("Cipmox 500");
            candidates.add("Novamox 500");
            candidates.add("Amoxycillin 500");
        } else if (lower.contains("paracetamol")) {
            candidates.add("Paracetamol 500mg Tablet");
            candidates.add("Crocin 500");
            candidates.add("Dolo 500");
        }

        if (strength != null && !strength.isBlank() && !base.toLowerCase().contains(strength.toLowerCase())) {
            candidates.add(base + " " + strength.trim());
        }

        if (!simplified.isEmpty()) candidates.add(simplified);
        candidates.add(base);
        return new ArrayList<>(candidates);
    }

    private PharmacyOffer parseNetmedsItems(JsonNode items, String query, MedicineItemDto medicine) {
        String reqStrength = medicine != null && medicine.getStrength() != null ?
                medicine.getStrength().toLowerCase().replaceAll("[^a-z0-9]", "") : "";
        String lowerQuery = query.toLowerCase();

        boolean isPlainAmoxRequested = (lowerQuery.contains("amoxi") || lowerQuery.contains("amoxy"))
                && !lowerQuery.contains("clav") && !lowerQuery.contains("potassium");

        List<JsonNode> validItems = new ArrayList<>();
        for (JsonNode item : items) {
            String name = item.path("name").asText("");
            if (name == null || name.isBlank()) continue;

            // ENFORCE RULE 4: Plain Amoxicillin must NEVER match Amoxicillin + Clavulanate
            if (isPlainAmoxRequested) {
                String lowerName = name.toLowerCase();
                if (lowerName.contains("clav") || lowerName.contains("potassium") || lowerName.contains("cv") || lowerName.contains("lb")) {
                    continue;
                }
            }

            validItems.add(item);
        }

        if (validItems.isEmpty()) {
            return null;
        }

        String reqForm = medicine != null && medicine.getDosageForm() != null ?
                medicine.getDosageForm().trim().toLowerCase() : "";

        JsonNode selected = null;

        // Pass 1: In stock product matching requested strength and requested dosage form
        for (JsonNode item : validItems) {
            String name = item.path("name").asText("").toLowerCase();
            String cleanName = name.replaceAll("[^a-z0-9]", "");
            boolean sellable = item.path("sellable").asBoolean(true);
            int qty = item.path("attributes").path("quantity").asInt(1);
            boolean inStock = sellable && qty > 0;

            boolean strengthMatches = reqStrength.isEmpty() || cleanName.contains(reqStrength);
            boolean formMatches = reqForm.isEmpty() || name.contains(reqForm);

            if (inStock && strengthMatches && formMatches) {
                selected = item;
                break;
            }
        }

        // Pass 2: In stock product matching requested strength
        if (selected == null && !reqStrength.isEmpty()) {
            for (JsonNode item : validItems) {
                String cleanName = item.path("name").asText("").toLowerCase().replaceAll("[^a-z0-9]", "");
                boolean sellable = item.path("sellable").asBoolean(true);
                int qty = item.path("attributes").path("quantity").asInt(1);
                if (sellable && qty > 0 && cleanName.contains(reqStrength)) {
                    selected = item;
                    break;
                }
            }
        }

        // Pass 3: In stock product matching requested dosage form
        if (selected == null && !reqForm.isEmpty()) {
            for (JsonNode item : validItems) {
                String name = item.path("name").asText("").toLowerCase();
                boolean sellable = item.path("sellable").asBoolean(true);
                int qty = item.path("attributes").path("quantity").asInt(1);
                if (sellable && qty > 0 && name.contains(reqForm)) {
                    selected = item;
                    break;
                }
            }
        }

        // Pass 4: Any sellable product matching formulation
        if (selected == null) {
            for (JsonNode item : validItems) {
                boolean sellable = item.path("sellable").asBoolean(true);
                int qty = item.path("attributes").path("quantity").asInt(1);
                if (sellable && qty > 0) {
                    selected = item;
                    break;
                }
            }
        }

        // Pass 5: Fallback to first valid item
        if (selected == null) {
            selected = validItems.get(0);
        }

        String name = selected.path("name").asText(query);
        String brand = selected.path("brand").path("name").asText("Netmeds Pharmacy");

        JsonNode priceObj = selected.path("price");
        double price = priceObj.path("effective").path("min").asDouble(0.0);
        double mrp = priceObj.path("marked").path("min").asDouble(price);
        if (mrp <= 0) mrp = price;

        int discountPercent = 0;
        String discText = selected.path("discount").asText("");
        if (!discText.isEmpty()) {
            try {
                discountPercent = Integer.parseInt(discText.replaceAll("[^0-9]", ""));
            } catch (Exception ignored) {}
        }
        if (discountPercent <= 0 && mrp > price && mrp > 0) {
            discountPercent = (int) Math.round(((mrp - price) / mrp) * 100);
        }

        boolean sellable = selected.path("sellable").asBoolean(true);
        int qty = selected.path("attributes").path("quantity").asInt(1);
        boolean inStock = sellable && qty > 0;

        String slug = selected.path("slug").asText("");
        String productUrl = slug.isEmpty() ? "https://www.netmeds.com" :
                "https://www.netmeds.com/prescriptions/" + slug;

        String packSize = "Standard Pack";
        if (name.contains("'s") || name.contains("'S")) {
            int idx = name.lastIndexOf(" ");
            if (idx > 0) {
                packSize = name.substring(idx).trim();
            }
        }

        PharmacyOffer offer = new PharmacyOffer();
        offer.setProvider(PROVIDER_NAME);
        offer.setAvailable(inStock && price > 0);
        offer.setProductName(name);
        offer.setBrand(brand);
        offer.setPackSize(packSize);
        offer.setMrp(mrp);
        offer.setPrice(price);
        offer.setDiscountPercent(discountPercent);
        offer.setInStock(inStock);
        offer.setDeliveryEta("Delivery in 24-48 hrs");
        offer.setProductUrl(productUrl);
        offer.setSource("Netmeds Live Catalog");
        offer.setVerifiedLive(true);
        offer.setStockVerified(true);
        offer.setStockStatusLabel(inStock ? "In stock (verified live)" : "Currently out of stock on Netmeds");
        offer.setRetrievedAt(java.time.Instant.now().toString());
        offer.setCheckoutAvailable(inStock && price > 0);
        offer.setCheckoutUrl(productUrl);

        if (!offer.isAvailable()) {
            offer.setReason(inStock ? "Price unavailable" : "Currently out of stock on Netmeds");
        }

        return offer;
    }

    private PharmacyOffer searchViaApify(String query, MedicineItemDto medicine) {
        try {
            log.info("Searching Netmeds via Apify fallback for: '{}'", query);
            String encodedQuery = URLEncoder.encode(query, StandardCharsets.UTF_8);
            String actorUrl = "https://api.apify.com/v2/acts/easyapi~netmeds-product-scraper/run-sync-get-dataset-items?token=" + apifyToken.trim();

            Map<String, Object> input = new HashMap<>();
            input.put("searchUrls", new String[]{"https://www.netmeds.com/catalogsearch/result/" + encodedQuery + "/all"});
            input.put("maxItems", 1);

            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(actorUrl))
                    .header("Content-Type", "application/json")
                    .timeout(Duration.ofSeconds(8))
                    .POST(HttpRequest.BodyPublishers.ofString(objectMapper.writeValueAsString(input)))
                    .build();

            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() < 400) {
                JsonNode items = objectMapper.readTree(response.body());
                if (items.isArray() && items.size() > 0) {
                    JsonNode firstItem = items.get(0);
                    String name = firstItem.path("title").asText(firstItem.path("name").asText(query));
                    double mrp = firstItem.path("mrp").asDouble(0.0);
                    double price = firstItem.path("best_price").asDouble(firstItem.path("price").asDouble(mrp));
                    String productUrl = firstItem.path("url").asText("https://www.netmeds.com");

                    PharmacyOffer offer = new PharmacyOffer();
                    offer.setProvider(PROVIDER_NAME);
                    offer.setAvailable(price > 0);
                    offer.setProductName(name);
                    offer.setBrand(firstItem.path("manufacturer").asText("Netmeds Pharmacy"));
                    offer.setPackSize(firstItem.path("pack_size").asText("Standard Pack"));
                    offer.setMrp(mrp > 0 ? mrp : price);
                    offer.setPrice(price);
                    offer.setDiscountPercent(mrp > price ? (int) Math.round(((mrp - price) / mrp) * 100) : 0);
                    offer.setInStock(true);
                    offer.setDeliveryEta("Delivery in 2-3 days");
                    offer.setProductUrl(productUrl);
                    offer.setSource("Netmeds Catalog");
                    offer.setVerifiedLive(true);
                    offer.setCheckoutAvailable(true);
                    offer.setCheckoutUrl(productUrl);
                    return offer;
                }
            }
        } catch (Exception e) {
            log.debug("Apify fallback skipped/timed out: {}", e.getMessage());
        }
        return null;
    }
}
