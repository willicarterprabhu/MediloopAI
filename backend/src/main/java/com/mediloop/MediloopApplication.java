package com.mediloop;

import com.mediloop.config.EnvConfigLoader;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;

@SpringBootApplication
public class MediloopApplication {
    public static void main(String[] args) {
        // Load environment variables from .env and database configurations
        EnvConfigLoader.load();
        SpringApplication.run(MediloopApplication.class, args);
    }
}
