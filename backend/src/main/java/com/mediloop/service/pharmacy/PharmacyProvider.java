package com.mediloop.service.pharmacy;

import com.mediloop.dto.MedicineItemDto;
import com.mediloop.dto.PharmacyOffer;

public interface PharmacyProvider {
    String getName();
    boolean isConfigured();
    PharmacyOffer searchOffer(MedicineItemDto medicine, String city);
}
