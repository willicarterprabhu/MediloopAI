package com.mediloop.service.pharmacy;

import com.mediloop.dto.MedicineItemDto;
import com.mediloop.dto.PharmacyOffer;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

@Component
@Order(2)
public class PharmEasyProvider implements PharmacyProvider {

    private static final String PROVIDER_NAME = "PharmEasy";

    @Value("${pharmeasy.api.key:}")
    private String apiKey;

    @Override
    public String getName() {
        return PROVIDER_NAME;
    }

    @Override
    public boolean isConfigured() {
        // PharmEasy requires an enterprise B2B partner agreement and OAuth/API credentials
        return apiKey != null && !apiKey.trim().isEmpty() && !apiKey.equals("your_pharmeasy_key_here");
    }

    @Override
    public PharmacyOffer searchOffer(MedicineItemDto medicine, String city) {
        if (!isConfigured()) {
            return PharmacyOffer.unavailable(PROVIDER_NAME, "No authorized public API or partner connector available for PharmEasy");
        }
        return PharmacyOffer.unavailable(PROVIDER_NAME, "PharmEasy partner connector unconfigured");
    }
}
