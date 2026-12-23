package com.mediloop.service.database;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;

import javax.sql.DataSource;
import java.sql.Connection;
import java.sql.ResultSet;
import java.sql.Statement;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * Verifies database connectivity by executing a real {@code SELECT 1} query.
 * Reports CONNECTED only after the query succeeds. Never logs or exposes the password.
 */
@Service
public class MySqlHealthCheckService {

    private static final Logger log = LoggerFactory.getLogger(MySqlHealthCheckService.class);

    private final DataSource dataSource;

    @Value("${spring.datasource.url:}")
    private String datasourceUrl;

    @Value("${spring.datasource.username:}")
    private String datasourceUsername;

    public MySqlHealthCheckService(DataSource dataSource) {
        this.dataSource = dataSource;
    }

    public Map<String, Object> checkConnectivity() {
        Map<String, Object> result = new LinkedHashMap<>();

        // Mask password from URL if accidentally embedded (shouldn't happen with env-var config)
        String safeUrl = datasourceUrl.replaceAll("(?i)(password=)([^&;]+)", "$1*****");
        result.put("type", "MySQL");
        result.put("url", safeUrl);
        result.put("username", datasourceUsername);

        if (dataSource == null) {
            result.put("status", "NOT_CONFIGURED");
            result.put("message", "DataSource bean is not available.");
            return result;
        }

        try {
            long start = System.currentTimeMillis();
            try (Connection conn = dataSource.getConnection();
                 Statement stmt = conn.createStatement();
                 ResultSet rs = stmt.executeQuery("SELECT 1")) {

                long latencyMs = System.currentTimeMillis() - start;
                if (rs.next() && rs.getInt(1) == 1) {
                    result.put("status", "CONNECTED");
                    result.put("ping", "SELECT 1 → 1");
                    result.put("latencyMs", latencyMs);
                    result.put("database", conn.getCatalog());
                    result.put("message", "MySQL connection verified successfully.");
                    log.info("MySQL health check: CONNECTED [latency={}ms, db={}]", latencyMs, conn.getCatalog());
                } else {
                    result.put("status", "UNEXPECTED_RESPONSE");
                    result.put("message", "SELECT 1 did not return the expected value.");
                }
            }
        } catch (Exception e) {
            String sanitized = e.getMessage() == null ? "unknown error"
                    : e.getMessage().replaceAll("(?i)(password=)([^&;]+)", "$1*****");
            result.put("status", "DISCONNECTED");
            result.put("error", sanitized);
            result.put("diagnosis", diagnose(sanitized));
            log.warn("MySQL health check: FAILED — {}", sanitized);
        }

        return result;
    }

    private String diagnose(String error) {
        if (error == null) return "Unknown error";
        String lower = error.toLowerCase();
        if (lower.contains("access denied")) {
            return "Authentication failed: DB_USERNAME or DB_PASSWORD is incorrect. Check credentials.";
        }
        if (lower.contains("communications link failure") || lower.contains("connection refused")) {
            return "Cannot reach MySQL at 127.0.0.1:3306. Ensure MySQL is running.";
        }
        if (lower.contains("unknown database")) {
            return "Database 'mediloop' does not exist. Run: CREATE DATABASE mediloop;";
        }
        if (lower.contains("db_password is not set") || lower.contains("password is empty")) {
            return "DB_PASSWORD is not set. Add it to your .env file or environment.";
        }
        return "Database connection failed: " + error;
    }
}
