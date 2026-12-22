package com.mediloop.service;

import com.mediloop.dto.*;
import com.mediloop.service.pharmacy.PharmacyProvider;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;

import java.util.ArrayList;
import java.util.Comparator;
import java.util.List;
import java.util.concurrent.*;

@Service
public class MedicineComparisonService {

    private static final Logger log = LoggerFactory.getLogger(MedicineComparisonService.class);
    private final List<PharmacyProvider> providers;
    private final ExecutorService executorService = Executors.newFixedThreadPool(6);

    // Standard presentation order matching user interface: Netmeds, PharmEasy, Tata 1mg
    private static final List<String> PROVIDER_DISPLAY_ORDER = List.of("Netmeds", "PharmEasy", "Tata 1mg");

    public MedicineComparisonService(List<PharmacyProvider> providers) {
        // Sort providers according to standard display order
        List<PharmacyProvider> sorted = new ArrayList<>(providers);
        sorted.sort(Comparator.comparingInt(p -> {
            int idx = PROVIDER_DISPLAY_ORDER.indexOf(p.getName());
            return idx >= 0 ? idx : 99;
        }));
        this.providers = sorted;
    }

    public List<PharmacyProvider> getProviders() {
        return providers;
    }

    public ComparisonResponse compare(ComparisonRequest request) {
        ComparisonResponse response = new ComparisonResponse();
        List<String> providerNames = new ArrayList<>();
        for (PharmacyProvider p : providers) {
            providerNames.add(p.getName());
        }
        response.setProvidersQueried(providerNames);

        List<MedicineComparisonDto> comparisons = new ArrayList<>();

        if (request.getMedicines() == null || request.getMedicines().isEmpty()) {
            response.setComparisons(comparisons);
            response.setSummary("No medicines provided for comparison");
            return response;
        }

        String city = (request.getCity() != null && !request.getCity().isBlank()) ? request.getCity() : "Chennai";

        for (MedicineItemDto med : request.getMedicines()) {
            if (med.getName() == null || med.getName().trim().isEmpty()) {
                continue;
            }

            MedicineComparisonDto comparison = new MedicineComparisonDto(
                    med.getName(),
                    med.getStrength(),
                    med.getQuantity() != null ? med.getQuantity() : 1
            );

            // Submit each provider task with a record of its provider
            List<ProviderTask> providerTasks = new ArrayList<>();
            for (PharmacyProvider provider : providers) {
                Future<PharmacyOffer> f = executorService.submit(() -> {
                    try {
                        return provider.searchOffer(med, city);
                    } catch (Exception e) {
                        log.error("Provider {} failed for {}: {}", provider.getName(), med.getName(), e.getMessage());
                        return PharmacyOffer.unavailable(provider.getName(), "Search error: " + e.getMessage());
                    }
                });
                providerTasks.add(new ProviderTask(provider, f));
            }

            List<PharmacyOffer> offers = new ArrayList<>();
            for (ProviderTask task : providerTasks) {
                PharmacyProvider p = task.provider;
                Future<PharmacyOffer> f = task.future;
                try {
                    // Maximum 16 seconds wait per provider
                    offers.add(f.get(16, TimeUnit.SECONDS));
                } catch (TimeoutException te) {
                    f.cancel(true);
                    offers.add(PharmacyOffer.unavailable(p.getName(), "Live search timed out (16s limit reached)"));
                } catch (Exception e) {
                    offers.add(PharmacyOffer.unavailable(p.getName(), "Search error: " + e.getMessage()));
                }
            }

            // Ensure offers strictly follow the standard card presentation order
            offers.sort(Comparator.comparingInt(o -> {
                int idx = PROVIDER_DISPLAY_ORDER.indexOf(o.getProvider());
                return idx >= 0 ? idx : 99;
            }));

            comparison.setOffers(offers);

            // Find best offer (lowest price among available)
            PharmacyOffer best = offers.stream()
                    .filter(PharmacyOffer::isAvailable)
                    .filter(o -> o.getPrice() != null && o.getPrice() > 0)
                    .min(Comparator.comparingDouble(PharmacyOffer::getPrice))
                    .orElse(null);

            comparison.setBestOffer(best);
            comparisons.add(comparison);
        }

        response.setComparisons(comparisons);

        long availableCount = comparisons.stream()
                .flatMap(c -> c.getOffers().stream())
                .filter(PharmacyOffer::isAvailable)
                .count();

        response.setSummary(String.format("Compared %d medicine(s) across %d provider(s). %d live offer(s) found.",
                comparisons.size(), providers.size(), availableCount));

        return response;
    }

    private static class ProviderTask {
        final PharmacyProvider provider;
        final Future<PharmacyOffer> future;

        ProviderTask(PharmacyProvider provider, Future<PharmacyOffer> future) {
            this.provider = provider;
            this.future = future;
        }
    }
}
