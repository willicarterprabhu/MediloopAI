package com.mediloop.dto;

import java.time.Instant;
import java.util.ArrayList;
import java.util.List;

public class ComparisonResponse {
    private List<MedicineComparisonDto> comparisons = new ArrayList<>();
    private String timestamp = Instant.now().toString();
    private List<String> providersQueried = new ArrayList<>();
    private String summary;

    public ComparisonResponse() {}

    public List<MedicineComparisonDto> getComparisons() {
        return comparisons;
    }

    public void setComparisons(List<MedicineComparisonDto> comparisons) {
        this.comparisons = comparisons;
    }

    public String getTimestamp() {
        return timestamp;
    }

    public void setTimestamp(String timestamp) {
        this.timestamp = timestamp;
    }

    public List<String> getProvidersQueried() {
        return providersQueried;
    }

    public void setProvidersQueried(List<String> providersQueried) {
        this.providersQueried = providersQueried;
    }

    public String getSummary() {
        return summary;
    }

    public void setSummary(String summary) {
        this.summary = summary;
    }
}
