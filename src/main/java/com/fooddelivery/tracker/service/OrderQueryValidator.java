package com.fooddelivery.tracker.service;

import com.fooddelivery.tracker.config.TrackerProperties;
import com.fooddelivery.tracker.domain.OrderStatus;
import com.fooddelivery.tracker.exception.InvalidRequestException;
import java.math.BigDecimal;
import java.util.Arrays;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.regex.Pattern;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Component;

/**
 * Performs strict upfront input validation before any query reaches Hibernate.
 * Enforces configured length/page bounds, numeric sanity, and strict allowlists
 * for dynamic sort properties to prevent JPQL/ORDER BY injection.
 */
@Component
public class OrderQueryValidator {

    public static final Set<String> ALLOWED_SORT_FIELDS = Set.of(
            "placedAt",
            "totalAmount",
            "etaMinutes",
            "orderCode",
            "customerName",
            "restaurantName",
            "zone",
            "status",
            "distanceKm"
    );

    public static final List<String> ALLOWED_SORT_FIELDS_LIST = List.of(
            "placedAt",
            "totalAmount",
            "etaMinutes",
            "orderCode",
            "customerName",
            "restaurantName",
            "zone",
            "status",
            "distanceKm"
    );

    private static final Pattern ORDER_CODE_PATTERN = Pattern.compile("^[A-Za-z0-9-]{3,24}$");
    private static final BigDecimal MAX_AMOUNT = new BigDecimal("10000.00");

    private final TrackerProperties properties;

    public OrderQueryValidator(TrackerProperties properties) {
        this.properties = properties;
    }

    public record ValidatedQueryCriteria(
            boolean hasQuery,
            String query,
            OrderStatus status,
            boolean hasZone,
            String zone,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            int page,
            int size,
            String sortBy,
            String sortDir,
            Sort sort
    ) {
    }

    public ValidatedQueryCriteria validateSearchParams(
            String rawQuery,
            String rawStatus,
            String rawZone,
            BigDecimal minAmount,
            BigDecimal maxAmount,
            Integer rawPage,
            Integer rawSize,
            String rawSortBy,
            String rawSortDir
    ) {
        Map<String, String> errors = new LinkedHashMap<>();

        String query = normalizeText(rawQuery, "q", properties.getMaxQueryLength(), errors);
        String zone = normalizeText(rawZone, "zone", 48, errors);

        OrderStatus status = null;
        if (rawStatus != null && !rawStatus.isBlank()) {
            String normalizedStatus = rawStatus.trim().toUpperCase(Locale.ROOT);
            try {
                status = OrderStatus.valueOf(normalizedStatus);
            } catch (IllegalArgumentException ex) {
                errors.put("status", "Must be one of " + Arrays.toString(OrderStatus.values()));
            }
        }

        if (minAmount != null) {
            if (minAmount.compareTo(BigDecimal.ZERO) < 0 || minAmount.compareTo(MAX_AMOUNT) > 0) {
                errors.put("minAmount", "Must be between 0.00 and " + MAX_AMOUNT);
            }
        }
        if (maxAmount != null) {
            if (maxAmount.compareTo(BigDecimal.ZERO) < 0 || maxAmount.compareTo(MAX_AMOUNT) > 0) {
                errors.put("maxAmount", "Must be between 0.00 and " + MAX_AMOUNT);
            }
        }
        if (minAmount != null && maxAmount != null && minAmount.compareTo(maxAmount) > 0) {
            errors.put("amountRange", "minAmount cannot exceed maxAmount");
        }

        int page = rawPage == null ? 0 : rawPage;
        if (page < 0 || page > 100_000) {
            errors.put("page", "Must be between 0 and 100000");
        }

        int size = rawSize == null ? properties.getDefaultPageSize() : rawSize;
        if (size < 1 || size > properties.getMaxPageSize()) {
            errors.put("size", "Must be between 1 and " + properties.getMaxPageSize());
        }

        String sortBy = (rawSortBy == null || rawSortBy.isBlank()) ? "placedAt" : rawSortBy.trim();
        if (!ALLOWED_SORT_FIELDS.contains(sortBy)) {
            errors.put("sortBy", "Unsupported sort field. Allowed: " + ALLOWED_SORT_FIELDS_LIST);
        }

        String sortDir = (rawSortDir == null || rawSortDir.isBlank()) ? "desc" : rawSortDir.trim().toLowerCase(Locale.ROOT);
        if (!"asc".equals(sortDir) && !"desc".equals(sortDir)) {
            errors.put("sortDir", "Must be 'asc' or 'desc'");
        }

        if (!errors.isEmpty()) {
            throw new InvalidRequestException("Invalid query parameters.", errors);
        }

        Sort.Direction direction = "asc".equals(sortDir) ? Sort.Direction.ASC : Sort.Direction.DESC;
        // Tie-break on primary key id for deterministic pagination across identical timestamps/values
        Sort sort = Sort.by(direction, sortBy).and(Sort.by(Sort.Direction.ASC, "id"));

        boolean hasQuery = !query.isEmpty();
        boolean hasZone = !zone.isEmpty();
        return new ValidatedQueryCriteria(
                hasQuery,
                query,
                status,
                hasZone,
                zone,
                minAmount,
                maxAmount,
                page,
                size,
                sortBy,
                sortDir,
                sort
        );
    }

    public String validateOrderCode(String rawOrderCode) {
        if (rawOrderCode == null || rawOrderCode.isBlank()) {
            throw new InvalidRequestException("Order code must not be blank.", Map.of("orderCode", "Required"));
        }
        String trimmed = rawOrderCode.trim().toUpperCase(Locale.ROOT);
        if (!ORDER_CODE_PATTERN.matcher(trimmed).matches()) {
            throw new InvalidRequestException(
                    "Order code format is invalid (expected 3-24 alphanumeric or hyphen characters).",
                    Map.of("orderCode", "Invalid format")
            );
        }
        return trimmed;
    }

    public int validateSeedCount(Integer requestedCount) {
        int count = requestedCount == null ? properties.getDatasetSize() : requestedCount;
        if (count < 1 || count > 100_000) {
            throw new InvalidRequestException(
                    "Seed count must be between 1 and 100000.",
                    Map.of("count", "Out of bounds (1..100000)")
            );
        }
        return count;
    }

    public int validateMinEta(Integer rawMinEta) {
        int minEta = rawMinEta == null ? 45 : rawMinEta;
        if (minEta < 1 || minEta > 300) {
            throw new InvalidRequestException(
                    "minEtaMinutes must be between 1 and 300.",
                    Map.of("minEtaMinutes", "Out of bounds (1..300)")
            );
        }
        return minEta;
    }

    public int validateLimit(Integer rawLimit) {
        int limit = rawLimit == null ? 25 : rawLimit;
        if (limit < 1 || limit > properties.getMaxPageSize()) {
            throw new InvalidRequestException(
                    "limit must be between 1 and " + properties.getMaxPageSize() + ".",
                    Map.of("limit", "Out of bounds (1.." + properties.getMaxPageSize() + ")")
            );
        }
        return limit;
    }

    public OrderStatus validateRequiredStatus(String rawStatus) {
        if (rawStatus == null || rawStatus.isBlank()) {
            return OrderStatus.OUT_FOR_DELIVERY;
        }
        try {
            return OrderStatus.valueOf(rawStatus.trim().toUpperCase(Locale.ROOT));
        } catch (IllegalArgumentException ex) {
            throw new InvalidRequestException(
                    "Unsupported status value.",
                    Map.of("status", "Must be one of " + Arrays.toString(OrderStatus.values()))
            );
        }
    }

    private String normalizeText(String raw, String field, int maxLength, Map<String, String> errors) {
        if (raw == null) {
            return "";
        }
        for (int i = 0; i < raw.length(); i++) {
            char ch = raw.charAt(i);
            if (ch < 32 || ch == 127) {
                errors.put(field, "Must not contain control characters");
                return "";
            }
        }
        String trimmed = raw.trim();
        if (trimmed.length() > maxLength) {
            errors.put(field, "Length must not exceed " + maxLength + " characters");
            return "";
        }
        return trimmed;
    }
}
