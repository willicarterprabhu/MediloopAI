package com.mediloop.controller;

import com.mediloop.service.database.MySqlHealthCheckService;
import com.mediloop.service.pharmacy.PharmacyProvider;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.time.Duration;
import java.time.Instant;
import java.util.*;

@RestController
@RequestMapping("/api")
public class HealthController {

    private final List<PharmacyProvider> providers;
    private final MySqlHealthCheckService mySqlHealthCheckService;

    @Value("${fastapi.ocr.url:http://127.0.0.1:8002}")
    private String ocrUrl;

    private final HttpClient httpClient = HttpClient.newBuilder()
            .connectTimeout(Duration.ofSeconds(3))
            .build();

    public HealthController(List<PharmacyProvider> providers, MySqlHealthCheckService mySqlHealthCheckService) {
        this.providers = providers;
        this.mySqlHealthCheckService = mySqlHealthCheckService;
    }

    @GetMapping("/health")
    public ResponseEntity<Map<String, Object>> health() {
        Map<String, Object> health = new LinkedHashMap<>();
        health.put("status", "UP");
        health.put("service", "MediLoop AI Backend");
        health.put("timestamp", Instant.now().toString());

        // Check FastAPI OCR connectivity
        Map<String, Object> ocrStatus = new LinkedHashMap<>();
        try {
            HttpRequest request = HttpRequest.newBuilder()
                    .uri(URI.create(ocrUrl + "/health"))
                    .timeout(Duration.ofSeconds(2))
                    .GET()
                    .build();
            HttpResponse<String> response = httpClient.send(request, HttpResponse.BodyHandlers.ofString());
            if (response.statusCode() == 200) {
                ocrStatus.put("status", "UP");
                ocrStatus.put("url", ocrUrl);
            } else {
                ocrStatus.put("status", "ERROR");
                ocrStatus.put("httpStatus", response.statusCode());
            }
        } catch (Exception e) {
            ocrStatus.put("status", "DOWN");
            ocrStatus.put("message", "Cannot connect to OCR service at " + ocrUrl);
        }
        health.put("ocrService", ocrStatus);

        // Check configured status of pharmacy providers
        Map<String, Object> pharmacyStatus = new LinkedHashMap<>();
        for (PharmacyProvider provider : providers) {
            Map<String, Object> pInfo = new LinkedHashMap<>();
            pInfo.put("configured", provider.isConfigured());
            pInfo.put("name", provider.getName());
            pharmacyStatus.put(provider.getName(), pInfo);
        }
        health.put("pharmacyProviders", pharmacyStatus);

        // Check MySQL database connectivity
        Map<String, Object> dbStatus = mySqlHealthCheckService.checkConnectivity();
        health.put("database", dbStatus);

        return ResponseEntity.ok(health);
    }

    @GetMapping("/health/db")
    public ResponseEntity<Map<String, Object>> dbHealth() {
        return ResponseEntity.ok(mySqlHealthCheckService.checkConnectivity());
    }

    @GetMapping("/health/mysql")
    public ResponseEntity<Map<String, Object>> mysqlHealth() {
        return ResponseEntity.ok(mySqlHealthCheckService.checkConnectivity());
    }

    @GetMapping("/health/mongodb")
    public ResponseEntity<Map<String, Object>> legacyMongodbHealth() {
        Map<String, Object> legacy = new LinkedHashMap<>();
        legacy.put("status", "MIGRATED_TO_MYSQL");
        legacy.put("message", "Backend has been migrated to MySQL. Call /api/health/mysql or /api/health/db for active database status.");
        legacy.put("activeDatabase", mySqlHealthCheckService.checkConnectivity());
        return ResponseEntity.ok(legacy);
    }
}
