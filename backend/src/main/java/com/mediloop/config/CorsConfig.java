package com.mediloop.config;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

import java.util.Arrays;
import java.util.stream.Stream;

@Configuration
public class CorsConfig implements WebMvcConfigurer {

    /** Comma-separated origins of deployed frontends, in addition to local development. */
    @Value("${CORS_ALLOWED_ORIGINS:}")
    private String[] deployedOrigins;

    @Override
    public void addCorsMappings(CorsRegistry registry) {
        String[] localOrigins = {
                "http://localhost:5173",
                "http://localhost:5174",
                "http://localhost:5175",
                "http://127.0.0.1:5173",
                "http://127.0.0.1:5174",
                "http://127.0.0.1:5175"
        };

        registry.addMapping("/**")
                .allowedOrigins(Stream.concat(Arrays.stream(localOrigins), Arrays.stream(deployedOrigins))
                        .toArray(String[]::new))
                .allowedMethods("GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS")
                .allowedHeaders("*")
                .allowCredentials(true);
    }
}
