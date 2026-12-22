package com.mediloop.controller;

import com.mediloop.dto.ComparisonRequest;
import com.mediloop.dto.ComparisonResponse;
import com.mediloop.service.MedicineComparisonService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/pharmacy")
public class PharmacyComparisonController {

    private final MedicineComparisonService comparisonService;

    public PharmacyComparisonController(MedicineComparisonService comparisonService) {
        this.comparisonService = comparisonService;
    }

    @PostMapping("/compare")
    public ResponseEntity<ComparisonResponse> compareMedicines(@RequestBody ComparisonRequest request) {
        ComparisonResponse response = comparisonService.compare(request);
        return ResponseEntity.ok(response);
    }
}
