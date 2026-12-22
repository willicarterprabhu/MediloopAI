package com.mediloop.dto;

import java.util.ArrayList;
import java.util.List;

public class ComparisonRequest {
    private List<MedicineItemDto> medicines = new ArrayList<>();
    private String city = "Chennai";

    public ComparisonRequest() {}

    public ComparisonRequest(List<MedicineItemDto> medicines, String city) {
        this.medicines = medicines;
        this.city = city;
    }

    public List<MedicineItemDto> getMedicines() {
        return medicines;
    }

    public void setMedicines(List<MedicineItemDto> medicines) {
        this.medicines = medicines;
    }

    public String getCity() {
        return city;
    }

    public void setCity(String city) {
        this.city = city;
    }
}
