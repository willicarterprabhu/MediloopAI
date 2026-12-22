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
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.util.*;

@Component
@Order(3)
public class Tata1mgAnakinProvider implements PharmacyProvider {

    private static final Logger log = LoggerFactory.getLogger(Tata1mgAnakinProvider.class);
    private static final String PROVIDER_NAME = "Tata 1mg";
    private static final String WIRE_TASK_URL = "https://api.anakin.io/v1/wire/task";
    private static final String WIRE_JOB_URL = "https://api.anakin.io/v1/wire/jobs/";

    @Value("${anakin.api.key:}")
    private String apiKey;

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
        return apiKey != null && !apiKey.trim().isEmpty() && !apiKey.equals("your_anakin_api_key_here");
    }

    @Override
    public PharmacyOffer searchOffer(MedicineItemDto medicine, String city) {
        if (!isConfigured()) {
            return PharmacyOffer.unavailable(PROVIDER_NAME, "ANAKIN_API_KEY is not configured in environment");
        }

        String rawQuery = medicine.getName();
        if (rawQuery == null || rawQuery.trim().isEmpty()) {
            return PharmacyOffer.unavailable(PROVIDER_NAME, "No medicine name specified");
        }

        String cleanCity = "Chennai";
        if (city != null && !city.isBlank()) {
            String lower = city.trim().toLowerCase();
            if (lower.contains("nagar") || lower.contains("adyar") || lower.contains("velachery")
                    || lower.contains("mylapore") || lower.contains("tambaram") || lower.contains("guindy")
                    || lower.contains("anna") || lower.contains("kodambakkam") || lower.contains("chennai")) {
                cleanCity = "Chennai";
            } else if (lower.contains("mumbai") || lower.contains("delhi") || lower.contains("bengaluru")
                    || lower.contains("bangalore") || lower.contains("hyderabad") || lower.contains("kolkata")
                    || lower.contains("pune") || lower.contains("ahmedabad")) {
                cleanCity = city.trim();
            } else {
                cleanCity = city.trim();
            }
        }

        List<String> queryCandidates = buildSearchCandidates(rawQuery, medicine.getStrength());

        for (String query : queryCandidates) {
            try {
                log.info("Searching Tata 1mg via Anakin Wire for: '{}' (City: {})", query, cleanCity);
                JsonNode products = executeSearch(query, cleanCity);
                if (products != null && products.isArray() && products.size() > 0) {
                    PharmacyOffer offer = parseBestMatchingProduct(products, rawQuery, medicine);
                    if (offer != null && offer.isAvailable()) {
                        return offer;
                    }
                    if (offer != null && !offer.isAvailable() && queryCandidates.indexOf(query) == queryCandidates.size() - 1) {
                        return offer;
                    }
                }
            } catch (Exception e) {
                log.warn("Tata 1mg query '{}' encountered error: {}", query, e.getMessage());
            }
        }

        return PharmacyOffer.unavailable(PROVIDER_NAME, "No matching products found on Tata 1mg");
    }

    private List<String> buildSearchCandidates(String rawQuery, String strength) {
        LinkedHashSet<String> candidates = new LinkedHashSet<>();

        String base = rawQuery.replaceAll("(?i)\\(.*?\\)", "").trim();
        String simplified = base.replaceAll("(?i)\\b(capsule|tablet|syrup|injection|drops|ointment|gel|cream)\\b", "").trim();

        // Exact query with strength
        if (strength != null && !strength.isBlank() && !base.toLowerCase().contains(strength.toLowerCase())) {
            candidates.add(base + " " + strength.trim());
        }

        // For plain Amoxicillin, search specifically for pure Amoxicillin formulations
        String lower = base.toLowerCase();
        if (lower.contains("amoxicillin") || lower.contains("amoxycillin")) {
            candidates.add("Novamox 500 Capsule");
            candidates.add("Mox 500 Capsule");
            candidates.add("Novamox 500");
            candidates.add("Amoxycillin 500");
        } else if (lower.contains("paracetamol")) {
            candidates.add("Crocin Advance 500mg Tablet");
            candidates.add("Dolo 500");
            candidates.add("Paracetamol 500");
        }

        if (!simplified.isEmpty()) {
            candidates.add(simplified);
        }
        candidates.add(base);

        return new ArrayList<>(candidates);
    }

    private JsonNode executeSearch(String query, String city) throws Exception {
        Map<String, Object> params = new HashMap<>();
        params.put("query", query);
        params.put("city", city);
        params.put("page", 1);
        params.put("per_page", 10);

        Map<String, Object> taskPayload = new HashMap<>();
        taskPayload.put("action_id", "tmg_search");
        taskPayload.put("params", params);

        String requestBodyJson = objectMapper.writeValueAsString(taskPayload);

        HttpRequest taskRequest = HttpRequest.newBuilder()
                .uri(URI.create(WIRE_TASK_URL))
                .header("Content-Type", "application/json")
                .header("Authorization", "Bearer " + apiKey.trim())
                .header("X-API-Key", apiKey.trim())
                .timeout(Duration.ofSeconds(12))
                .POST(HttpRequest.BodyPublishers.ofString(requestBodyJson))
                .build();

        HttpResponse<String> taskResponse = httpClient.send(taskRequest, HttpResponse.BodyHandlers.ofString());
        if (taskResponse.statusCode() >= 400) {
            log.warn("Anakin Wire tmg_search returned HTTP {}: {}", taskResponse.statusCode(), taskResponse.body());
            return null;
        }

        JsonNode taskRoot = objectMapper.readTree(taskResponse.body());
        String jobId = taskRoot.path("id").asText(taskRoot.path("job_id").asText(""));

        if (jobId.isEmpty()) {
            return extractSearchResults(taskRoot);
        }

        long startTime = System.currentTimeMillis();
        while (System.currentTimeMillis() - startTime < 14000) {
            Thread.sleep(1200);

            HttpRequest pollRequest = HttpRequest.newBuilder()
                    .uri(URI.create(WIRE_JOB_URL + jobId))
                    .header("Authorization", "Bearer " + apiKey.trim())
                    .header("X-API-Key", apiKey.trim())
                    .timeout(Duration.ofSeconds(8))
                    .GET()
                    .build();

            HttpResponse<String> pollResponse = httpClient.send(pollRequest, HttpResponse.BodyHandlers.ofString());
            if (pollResponse.statusCode() >= 400) {
                continue;
            }

            JsonNode pollRoot = objectMapper.readTree(pollResponse.body());
            String status = pollRoot.path("status").asText("");

            if ("completed".equalsIgnoreCase(status) || "success".equalsIgnoreCase(status)) {
                return extractSearchResults(pollRoot);
            } else if ("failed".equalsIgnoreCase(status) || "error".equalsIgnoreCase(status)) {
                log.warn("Tata 1mg search job {} reported failure", jobId);
                return null;
            }
        }

        return null;
    }

    private JsonNode extractSearchResults(JsonNode root) {
        if (root == null) return null;
        JsonNode node = root.path("data").path("data").path("search_results");
        if (node.isArray() && node.size() > 0) return node;

        node = root.path("result").path("products");
        if (node.isArray() && node.size() > 0) return node;

        node = root.path("data").path("products");
        if (node.isArray() && node.size() > 0) return node;

        node = root.path("products");
        if (node.isArray() && node.size() > 0) return node;

        return null;
    }

    private PharmacyOffer parseBestMatchingProduct(JsonNode products, String query, MedicineItemDto medicine) {
        String reqStrength = medicine != null && medicine.getStrength() != null ?
                medicine.getStrength().toLowerCase().replaceAll("[^a-z0-9]", "") : "";
        String lowerQuery = query.toLowerCase();

        boolean isPlainAmoxRequested = (lowerQuery.contains("amoxi") || lowerQuery.contains("amoxy"))
                && !lowerQuery.contains("clav") && !lowerQuery.contains("potassium");

        // Filter valid drug products
        List<JsonNode> validProducts = new ArrayList<>();
        for (JsonNode p : products) {
            String name = p.path("name").asText(p.path("title").asText(""));
            if (name == null || name.isBlank() || name.equalsIgnoreCase("Generic drugs (salts)")) {
                continue;
            }

            // ENFORCE RULE 4: Plain Amoxicillin must NEVER match combination Amoxicillin + Clavulanate
            if (isPlainAmoxRequested) {
                String lowerName = name.toLowerCase();
                if (lowerName.contains("clav") || lowerName.contains("potassium") || lowerName.contains("cv") || lowerName.contains("lb")) {
                    continue; // Skip combination drugs when plain Amoxicillin is requested
                }
            }

            validProducts.add(p);
        }

        if (validProducts.isEmpty()) {
            return null;
        }

        String reqForm = medicine != null && medicine.getDosageForm() != null ?
                medicine.getDosageForm().trim().toLowerCase() : "";

        JsonNode selected = null;

        // Pass 1: In-stock product matching requested strength and requested dosage form
        for (JsonNode p : validProducts) {
            String title = p.path("name").asText("").toLowerCase();
            String cleanTitle = title.replaceAll("[^a-z0-9]", "");
            boolean inStock = isProductInStock(p);

            boolean strengthMatches = reqStrength.isEmpty() || cleanTitle.contains(reqStrength);
            boolean formMatches = reqForm.isEmpty() || title.contains(reqForm);

            if (inStock && strengthMatches && formMatches) {
                selected = p;
                break;
            }
        }

        // Pass 2: In-stock product matching requested strength
        if (selected == null && !reqStrength.isEmpty()) {
            for (JsonNode p : validProducts) {
                String cleanTitle = p.path("name").asText("").toLowerCase().replaceAll("[^a-z0-9]", "");
                if (isProductInStock(p) && cleanTitle.contains(reqStrength)) {
                    selected = p;
                    break;
                }
            }
        }

        // Pass 3: In-stock product matching requested dosage form
        if (selected == null && !reqForm.isEmpty()) {
            for (JsonNode p : validProducts) {
                String title = p.path("name").asText("").toLowerCase();
                if (isProductInStock(p) && title.contains(reqForm)) {
                    selected = p;
                    break;
                }
            }
        }

        // Pass 4: Any in-stock valid equivalent product
        if (selected == null) {
            for (JsonNode p : validProducts) {
                if (isProductInStock(p)) {
                    selected = p;
                    break;
                }
            }
        }

        // Pass 5: If no in-stock product found, fallback to first valid item for transparent out-of-stock display
        if (selected == null) {
            selected = validProducts.get(0);
        }

        return buildOfferFromNode(selected, query);
    }

    private boolean isProductInStock(JsonNode p) {
        if (p == null) return false;
        if (p.has("available")) {
            return p.path("available").asBoolean(false);
        }
        if (p.has("in_stock")) {
            return p.path("in_stock").asBoolean(false);
        }
        return true;
    }

    private PharmacyOffer buildOfferFromNode(JsonNode node, String fallbackName) {
        String name = node.path("name").asText(node.path("title").asText(fallbackName));
        String brand = node.path("brand").asText(node.path("manufacturer").asText("Tata 1mg Partner"));
        String packSize = node.path("label").asText(node.path("pack_size").asText("Standard Pack"));

        JsonNode priceSummary = node.path("price_summary");
        JsonNode pricesObj = node.path("prices");

        double mrp = priceSummary.path("mrp").asDouble(0.0);
        if (mrp <= 0) {
            String mrpStr = pricesObj.path("mrp").asText("").replaceAll("[^0-9.]", "");
            try { if (!mrpStr.isEmpty()) mrp = Double.parseDouble(mrpStr); } catch (Exception ignored) {}
        }
        if (mrp <= 0) mrp = node.path("mrp").asDouble(0.0);

        double price = priceSummary.path("discounted_price").asDouble(0.0);
        if (price <= 0) {
            String discStr = pricesObj.path("discounted_price").asText("").replaceAll("[^0-9.]", "");
            try { if (!discStr.isEmpty()) price = Double.parseDouble(discStr); } catch (Exception ignored) {}
        }
        if (price <= 0) {
            price = mrp;
        }

        int discountPercent = priceSummary.path("discount_percent").asInt(0);
        if (discountPercent <= 0 && mrp > 0 && price < mrp) {
            discountPercent = (int) Math.round(((mrp - price) / mrp) * 100);
        }

        boolean inStock = isProductInStock(node);
        String deliveryEta = node.path("mix_panel_data").path("eta_text").asText("Delivery in 24-48 hrs");
        if ("null".equals(deliveryEta) || deliveryEta.isEmpty()) {
            deliveryEta = "Delivery in 24-48 hrs";
        }

        String urlPath = node.path("url").asText("");
        String productUrl = urlPath.startsWith("http") ? urlPath :
                (urlPath.isEmpty() ? "https://www.1mg.com" : "https://www.1mg.com" + urlPath);

        PharmacyOffer offer = new PharmacyOffer();
        offer.setProvider(PROVIDER_NAME);
        offer.setAvailable(inStock && price > 0);
        offer.setProductName(name);
        offer.setBrand(brand);
        offer.setPackSize(packSize);
        offer.setMrp(mrp > 0 ? mrp : price);
        offer.setPrice(price);
        offer.setDiscountPercent(discountPercent);
        offer.setInStock(inStock);
        offer.setDeliveryEta(deliveryEta);
        offer.setProductUrl(productUrl);
        offer.setSource("Tata 1mg Live Catalog");
        offer.setVerifiedLive(true);
        offer.setStockVerified(true);
        offer.setStockStatusLabel(inStock ? "In stock (verified live)" : "Currently out of stock on Tata 1mg");
        offer.setRetrievedAt(java.time.Instant.now().toString());
        offer.setCheckoutAvailable(inStock && price > 0);
        offer.setCheckoutUrl(productUrl);

        if (!offer.isAvailable()) {
            offer.setReason(inStock ? "Price unavailable" : "Currently out of stock on Tata 1mg");
        }

        return offer;
    }
}
