package com.mediloop.config;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;

import java.io.BufferedReader;
import java.io.File;
import java.io.FileReader;
import java.nio.charset.StandardCharsets;
import java.util.*;

/**
 * Loads environment variables from .env and database files into System properties
 * before Spring Boot initialization, ensuring credentials are kept safe and never printed.
 *
 * Recognises:
 *   DB_USERNAME, DB_PASSWORD                   → spring.datasource.username / .password
 *   SPRING_DATASOURCE_URL                       → spring.datasource.url
 *   OCR_API_KEY, ANAKIN_API_KEY, APIFY_API_TOKEN → forwarded as-is
 */
public class EnvConfigLoader {

    private static final Logger log = LoggerFactory.getLogger(EnvConfigLoader.class);

    public static void load() {
        List<File> candidates = findCandidateFiles();
        for (File file : candidates) {
            if (file.exists() && file.isFile() && file.canRead()) {
                loadFile(file);
            }
        }
    }

    private static List<File> findCandidateFiles() {
        List<File> files = new ArrayList<>();
        String userDir = System.getProperty("user.dir", ".");
        File current = new File(userDir);

        // When running from backend/ directory
        files.add(new File(current, ".env"));
        files.add(new File(current, "database"));

        // When running from monorepo root
        File parent = current.getParentFile();
        if (parent != null) {
            files.add(new File(parent, ".env"));
            files.add(new File(parent, "database"));
        }

        // Explicit backend subfolder
        files.add(new File(current, "backend/.env"));

        return files;
    }

    private static void loadFile(File file) {
        log.info("Inspecting environment configuration source: {}", file.getName());
        try (BufferedReader reader = new BufferedReader(new FileReader(file, StandardCharsets.UTF_8))) {
            String line;
            while ((line = reader.readLine()) != null) {
                line = line.trim();
                if (line.isEmpty() || line.startsWith("#")) {
                    continue;
                }
                int eqIdx = line.indexOf('=');
                if (eqIdx <= 0) {
                    continue;
                }
                String key = line.substring(0, eqIdx).trim();
                String value = line.substring(eqIdx + 1).trim();

                // Strip surrounding quotes
                while (value.startsWith("\"") || value.startsWith("'")) {
                    value = value.substring(1).trim();
                }
                while (value.endsWith("\"") || value.endsWith("'")) {
                    value = value.substring(0, value.length() - 1).trim();
                }

                registerProperty(key, value);
            }
        } catch (Exception e) {
            log.warn("Could not read environment configuration from {}: {}", file.getAbsolutePath(), e.getMessage());
        }
    }

    private static void registerProperty(String key, String value) {
        if (value == null || value.isEmpty()) {
            return;
        }

        // ── MySQL DataSource ─────────────────────────────────────────────
        if ("DB_USERNAME".equalsIgnoreCase(key)) {
            setIfNotPresent("spring.datasource.username", value);
            setIfNotPresent("DB_USERNAME", value);
            log.info("Registered DB_USERNAME: {}", value);
            return;
        }
        if ("DB_PASSWORD".equalsIgnoreCase(key)) {
            setIfNotPresent("spring.datasource.password", value);
            setIfNotPresent("DB_PASSWORD", value);
            log.info("Registered DB_PASSWORD: *****");
            return;
        }
        if ("SPRING_DATASOURCE_URL".equalsIgnoreCase(key)) {
            setIfNotPresent("spring.datasource.url", value);
            setIfNotPresent("SPRING_DATASOURCE_URL", value);
            log.info("Registered SPRING_DATASOURCE_URL: {}", value);
            return;
        }

        // ── Administrator Provisioning ───────────────────────────────────
        if ("ADMIN_EMAIL".equalsIgnoreCase(key)) {
            setIfNotPresent("admin.email", value);
            setIfNotPresent("ADMIN_EMAIL", value);
            log.info("Registered ADMIN_EMAIL: {}", value);
            return;
        }
        if ("ADMIN_PASSWORD".equalsIgnoreCase(key)) {
            setIfNotPresent("admin.password", value);
            setIfNotPresent("ADMIN_PASSWORD", value);
            log.info("Registered ADMIN_PASSWORD: *****");
            return;
        }

        // ── Pharmacy Comparison API Keys ────────────────────────────────
        if ("ANAKIN_API_KEY".equalsIgnoreCase(key) || "Anakin_API_key".equalsIgnoreCase(key)) {
            setIfNotPresent("anakin.api.key", value);
            setIfNotPresent("ANAKIN_API_KEY", value);
            log.info("Registered ANAKIN_API_KEY: length={}", value.length());
            return;
        }
        if ("APIFY_API_TOKEN".equalsIgnoreCase(key) || "netmeds_API_key".equalsIgnoreCase(key) || "NETMEDS_API_KEY".equalsIgnoreCase(key)) {
            setIfNotPresent("apify.api.token", value);
            setIfNotPresent("APIFY_API_TOKEN", value);
            log.info("Registered APIFY_API_TOKEN: length={}", value.length());
            return;
        }

        // ── General pass-through (API keys, OCR URL, etc.) ──────────────
        setIfNotPresent(key, value);
    }

    private static void setIfNotPresent(String key, String value) {
        String existingEnv = System.getenv(key);
        String existingProp = System.getProperty(key);
        if ((existingEnv == null || existingEnv.isEmpty()) &&
            (existingProp == null || existingProp.isEmpty())) {
            System.setProperty(key, value);
        }
    }

    /** Kept for backward compatibility — masks a URI that could contain a password. */
    public static String maskUri(String uri) {
        if (uri == null || uri.isEmpty()) return "<empty>";
        try {
            return uri.replaceAll("(?i)(mongodb(?:\\+srv)?://[^:]+:)([^@]+)(@)", "$1*****$3")
                      .replaceAll("(?i)(password=)([^&]+)", "$1*****");
        } catch (Exception e) {
            return "*****";
        }
    }
}
