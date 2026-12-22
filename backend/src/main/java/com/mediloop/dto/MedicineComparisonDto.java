package com.mediloop.dto;

import java.util.ArrayList;
import java.util.List;

public class MedicineComparisonDto {
    private String medicineName;
    private String requestedStrength;
    private Integer requestedQuantity;
    private List<PharmacyOffer> offers = new ArrayList<>();
    private PharmacyOffer bestOffer;

    public MedicineComparisonDto() {}

    public MedicineComparisonDto(String medicineName, String requestedStrength, Integer requestedQuantity) {
        this.medicineName = medicineName;
        this.requestedStrength = requestedStrength;
        this.requestedQuantity = requestedQuantity;
    }

    public String getMedicineName() {
        return medicineName;
    }

    public void setMedicineName(String medicineName) {
        this.medicineName = medicineName;
    }

    public String getRequestedStrength() {
        return requestedStrength;
    }

    public void setRequestedStrength(String requestedStrength) {
        this.requestedStrength = requestedStrength;
    }

    public Integer getRequestedQuantity() {
        return requestedQuantity;
    }

    public void setRequestedQuantity(Integer requestedQuantity) {
        this.requestedQuantity = requestedQuantity;
    }

    public List<PharmacyOffer> getOffers() {
        return offers;
    }

    public void setOffers(List<PharmacyOffer> offers) {
        this.offers = offers;
    }

    public PharmacyOffer getBestOffer() {
        return bestOffer;
    }

    public void setBestOffer(PharmacyOffer bestOffer) {
        this.bestOffer = bestOffer;
    }
}
