package com.fooddelivery.tracker.service;

import com.fooddelivery.tracker.config.TrackerProperties;
import com.fooddelivery.tracker.domain.DeliveryOrderEntity;
import com.fooddelivery.tracker.domain.OrderStatus;
import com.fooddelivery.tracker.dto.ApiDtos.ClearResultResponse;
import com.fooddelivery.tracker.dto.ApiDtos.OrderSummaryDto;
import com.fooddelivery.tracker.dto.ApiDtos.PagedOrdersResponse;
import com.fooddelivery.tracker.dto.ApiDtos.SeedResultResponse;
import com.fooddelivery.tracker.dto.ApiDtos.StatusMetricDto;
import com.fooddelivery.tracker.dto.ApiDtos.TimedItemResponse;
import com.fooddelivery.tracker.dto.ApiDtos.TimedListResponse;
import com.fooddelivery.tracker.dto.ApiDtos.TimingMetrics;
import com.fooddelivery.tracker.dto.ApiDtos.TrackerConfigResponse;
import com.fooddelivery.tracker.dto.ApiDtos.ZoneMetricDto;
import com.fooddelivery.tracker.exception.ResourceNotFoundException;
import com.fooddelivery.tracker.repository.DeliveryOrderRepository;
import com.fooddelivery.tracker.repository.OrderSummaryProjection;
import com.fooddelivery.tracker.service.OrderQueryValidator.ValidatedQueryCriteria;
import jakarta.persistence.EntityManager;
import jakarta.persistence.PersistenceContext;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.Arrays;
import java.util.List;
import java.util.Random;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Core service orchestrating JDBC-batched seeding (flush/clear every 500 entities),
 * parameterized JPQL search/filter/pagination, projections, and System.nanoTime() timing capture.
 */
@Service
public class DeliveryOrderService {

    public static final List<String> ZONES = List.of(
            "Downtown",
            "Midtown",
            "Harborfront",
            "Westside",
            "University District",
            "Eastwood",
            "Northgate",
            "Riverside"
    );

    private static final List<String> RESTAURANTS = List.of(
            "Saffron Hearth",
            "Copper Kettle Ramen",
            "Bayside Tacos",
            "Cedar Wood Pizza",
            "Noodle Republic",
            "Olive & Grain",
            "Harbor Poke Co",
            "Amber Dumpling House",
            "Oak Street Burgers",
            "Verde Bowl Bar",
            "Tamarind Kitchen",
            "Loom Bakery & Deli",
            "Bramble Pho",
            "Red Lantern Wok",
            "Mesa Grill"
    );

    private static final List<String> FIRST_NAMES = List.of(
            "Maya", "Liam", "Priya", "Noah", "Sofia", "Ethan", "Chloe", "Arjun",
            "Hannah", "Mateo", "Avery", "Lucas", "Zoe", "Omar", "Elena", "Daniel",
            "Nadia", "Julian", "Keiko", "Samir"
    );

    private static final List<String> LAST_NAMES = List.of(
            "Patel", "Rivera", "Kim", "Chen", "Brooks", "Nair", "Gomez", "Foster",
            "Bennett", "Shah", "Morgan", "Alvarez", "Takahashi", "Reed", "Haddad",
            "Walker", "Diaz", "Singh", "Keller", "Cho"
    );

    private static final Instant BASE_TIME = Instant.parse("2025-03-19T12:00:00Z");
    private static final long DETERMINISTIC_SEED = 20250319L;

    private final DeliveryOrderRepository repository;
    private final TrackerProperties properties;
    private final OrderQueryValidator validator;

    @PersistenceContext
    private EntityManager entityManager;

    public DeliveryOrderService(
            DeliveryOrderRepository repository,
            TrackerProperties properties,
            OrderQueryValidator validator
    ) {
        this.repository = repository;
        this.properties = properties;
        this.validator = validator;
    }

    @Transactional(readOnly = true)
    public long countOrders() {
        return repository.count();
    }

    @Transactional
    public SeedResultResponse seedDataset(Integer requestedCount, boolean replaceExisting) {
        int targetCount = validator.validateSeedCount(requestedCount);
        int batchSize = properties.getBatchSize();

        long startNanos = System.nanoTime();
        if (replaceExisting) {
            repository.deleteAllOrdersBulk();
        }

        Random rng = new Random(DETERMINISTIC_SEED);
        int batches = 0;

        for (int i = 1; i <= targetCount; i++) {
            DeliveryOrderEntity entity = buildOrder(i, rng);
            entityManager.persist(entity);

            if (i % batchSize == 0) {
                entityManager.flush();
                entityManager.clear();
                batches++;
            }
        }

        if (targetCount % batchSize != 0) {
            entityManager.flush();
            entityManager.clear();
            batches++;
        }

        long elapsedNanos = System.nanoTime() - startNanos;
        long totalRecords = repository.count();
        TimingMetrics timing = TimingMetrics.fromNanos(
                "batch-seed(" + targetCount + ")",
                elapsedNanos,
                properties.getPerformanceBudgets().getSeedMaxMs()
        );
        double seconds = Math.max(elapsedNanos / 1_000_000_000.0, 0.000001);
        double rowsPerSecond = targetCount / seconds;

        return new SeedResultResponse(targetCount, totalRecords, batchSize, batches, rowsPerSecond, timing);
    }

    @Transactional
    public ClearResultResponse clearAllOrders() {
        long startNanos = System.nanoTime();
        int deleted = repository.deleteAllOrdersBulk();
        long elapsedNanos = System.nanoTime() - startNanos;
        TimingMetrics timing = TimingMetrics.fromNanos(
                "clear-orders",
                elapsedNanos,
                properties.getPerformanceBudgets().getPageMaxMs()
        );
        return new ClearResultResponse(deleted, 0L, timing);
    }

    @Transactional(readOnly = true)
    public PagedOrdersResponse searchOrders(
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
        ValidatedQueryCriteria criteria = validator.validateSearchParams(
                rawQuery, rawStatus, rawZone, minAmount, maxAmount, rawPage, rawSize, rawSortBy, rawSortDir
        );

        Pageable pageable = PageRequest.of(criteria.page(), criteria.size(), criteria.sort());
        long budgetMs = resolveQueryBudget(criteria);
        String opName = criteria.hasQuery() ? "search-and-paginate" :
                (criteria.status() != null || criteria.hasZone() || criteria.minAmount() != null || criteria.maxAmount() != null)
                        ? "filter-and-paginate" : "paginate-orders";

        long startNanos = System.nanoTime();
        Page<OrderSummaryProjection> pageResult = repository.findProjectedSummariesByFilters(
                criteria.hasQuery(),
                criteria.query(),
                criteria.status(),
                criteria.hasZone(),
                criteria.zone(),
                criteria.minAmount(),
                criteria.maxAmount(),
                pageable
        );
        List<OrderSummaryDto> items = pageResult.getContent().stream()
                .map(OrderSummaryDto::from)
                .toList();
        long elapsedNanos = System.nanoTime() - startNanos;

        TimingMetrics timing = TimingMetrics.fromNanos(opName, elapsedNanos, budgetMs);
        return new PagedOrdersResponse(
                items,
                pageResult.getNumber(),
                pageResult.getSize(),
                pageResult.getTotalElements(),
                pageResult.getTotalPages(),
                pageResult.hasNext(),
                pageResult.hasPrevious(),
                criteria.sortBy(),
                criteria.sortDir(),
                timing
        );
    }

    @Transactional(readOnly = true)
    public TimedItemResponse<OrderSummaryDto> findByOrderCode(String rawOrderCode) {
        String orderCode = validator.validateOrderCode(rawOrderCode);
        long startNanos = System.nanoTime();
        OrderSummaryProjection projection = repository.findSummaryByOrderCode(orderCode)
                .orElseThrow(() -> new ResourceNotFoundException("Delivery order '%s' was not found.".formatted(orderCode)));
        long elapsedNanos = System.nanoTime() - startNanos;

        TimingMetrics timing = TimingMetrics.fromNanos(
                "lookup-by-order-code",
                elapsedNanos,
                properties.getPerformanceBudgets().getLookupMaxMs()
        );
        return new TimedItemResponse<>(OrderSummaryDto.from(projection), timing);
    }

    @Transactional(readOnly = true)
    public TimedListResponse<StatusMetricDto> getStatusMetrics() {
        long startNanos = System.nanoTime();
        List<StatusMetricDto> items = repository.summarizeByStatus().stream()
                .map(StatusMetricDto::from)
                .toList();
        long totalOrders = items.stream().mapToLong(StatusMetricDto::orderCount).sum();
        long elapsedNanos = System.nanoTime() - startNanos;

        TimingMetrics timing = TimingMetrics.fromNanos(
                "aggregate-by-status",
                elapsedNanos,
                properties.getPerformanceBudgets().getAggregationMaxMs()
        );
        return new TimedListResponse<>(items, totalOrders, timing);
    }

    @Transactional(readOnly = true)
    public TimedListResponse<ZoneMetricDto> getZoneMetrics() {
        long startNanos = System.nanoTime();
        List<ZoneMetricDto> items = repository.summarizeByZone().stream()
                .map(ZoneMetricDto::from)
                .toList();
        long totalOrders = items.stream().mapToLong(ZoneMetricDto::orderCount).sum();
        long elapsedNanos = System.nanoTime() - startNanos;

        TimingMetrics timing = TimingMetrics.fromNanos(
                "aggregate-by-zone",
                elapsedNanos,
                properties.getPerformanceBudgets().getAggregationMaxMs()
        );
        return new TimedListResponse<>(items, totalOrders, timing);
    }

    @Transactional(readOnly = true)
    public TimedListResponse<OrderSummaryDto> getDelayedOrders(String rawStatus, Integer rawMinEta, Integer rawLimit) {
        OrderStatus status = validator.validateRequiredStatus(rawStatus);
        int minEta = validator.validateMinEta(rawMinEta);
        int limit = validator.validateLimit(rawLimit);

        long startNanos = System.nanoTime();
        List<OrderSummaryDto> items = repository.findDelayedOrdersByStatus(
                        status,
                        minEta,
                        PageRequest.of(0, limit)
                ).stream()
                .map(OrderSummaryDto::from)
                .toList();
        long totalOrders = repository.count();
        long elapsedNanos = System.nanoTime() - startNanos;

        TimingMetrics timing = TimingMetrics.fromNanos(
                "delayed-orders-query",
                elapsedNanos,
                properties.getPerformanceBudgets().getFilterMaxMs()
        );
        return new TimedListResponse<>(items, totalOrders, timing);
    }

    public TrackerConfigResponse getPublicConfig() {
        TrackerProperties.PerformanceBudgets budgets = properties.getPerformanceBudgets();
        return new TrackerConfigResponse(
                properties.getBatchSize(),
                properties.getDatasetSize(),
                properties.getMaxQueryLength(),
                properties.getMaxPageSize(),
                properties.getDefaultPageSize(),
                properties.isSeedOnStartup(),
                budgets.getSeedMaxMs(),
                budgets.getSearchMaxMs(),
                budgets.getFilterMaxMs(),
                budgets.getPageMaxMs(),
                budgets.getAggregationMaxMs(),
                budgets.getLookupMaxMs(),
                OrderQueryValidator.ALLOWED_SORT_FIELDS_LIST,
                Arrays.stream(OrderStatus.values()).map(Enum::name).toList(),
                ZONES
        );
    }

    private long resolveQueryBudget(ValidatedQueryCriteria criteria) {
        if (criteria.hasQuery()) {
            return properties.getPerformanceBudgets().getSearchMaxMs();
        }
        if (criteria.status() != null || criteria.hasZone() || criteria.minAmount() != null || criteria.maxAmount() != null) {
            return properties.getPerformanceBudgets().getFilterMaxMs();
        }
        return properties.getPerformanceBudgets().getPageMaxMs();
    }

    private DeliveryOrderEntity buildOrder(int sequenceNumber, Random rng) {
        String orderCode = "ORD-%06d".formatted(sequenceNumber);
        String customer = FIRST_NAMES.get(rng.nextInt(FIRST_NAMES.size())) + " " +
                LAST_NAMES.get(rng.nextInt(LAST_NAMES.size()));
        String courier = FIRST_NAMES.get(rng.nextInt(FIRST_NAMES.size())) + " " +
                LAST_NAMES.get(rng.nextInt(LAST_NAMES.size()));
        String restaurant = RESTAURANTS.get(rng.nextInt(RESTAURANTS.size()));
        String zone = ZONES.get(rng.nextInt(ZONES.size()));

        // Realistic delivery lifecycle skew: ~62% delivered, ~16% out for delivery, ~11% preparing, ~6% placed, ~5% cancelled
        int statusRoll = rng.nextInt(100);
        OrderStatus status;
        if (statusRoll < 62) {
            status = OrderStatus.DELIVERED;
        } else if (statusRoll < 78) {
            status = OrderStatus.OUT_FOR_DELIVERY;
        } else if (statusRoll < 89) {
            status = OrderStatus.PREPARING;
        } else if (statusRoll < 95) {
            status = OrderStatus.PLACED;
        } else {
            status = OrderStatus.CANCELLED;
        }

        int itemCount = 1 + rng.nextInt(8);
        BigDecimal subtotal = BigDecimal.valueOf(8.50 + itemCount * (5.25 + rng.nextDouble() * 9.50))
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal deliveryFee = BigDecimal.valueOf(1.99 + rng.nextDouble() * 6.50)
                .setScale(2, RoundingMode.HALF_UP);
        BigDecimal totalAmount = subtotal.add(deliveryFee).setScale(2, RoundingMode.HALF_UP);
        BigDecimal distanceKm = BigDecimal.valueOf(0.8 + rng.nextDouble() * 14.2)
                .setScale(2, RoundingMode.HALF_UP);
        int etaMinutes = 14 + (int) Math.round(distanceKm.doubleValue() * 3.1) + rng.nextInt(16);

        Instant placedAt = BASE_TIME.minus(rng.nextInt(60 * 24 * 30), ChronoUnit.MINUTES);
        Instant deliveredAt = status == OrderStatus.DELIVERED
                ? placedAt.plus(Math.max(12, etaMinutes - 4 + rng.nextInt(12)), ChronoUnit.MINUTES)
                : null;

        return new DeliveryOrderEntity(
                orderCode,
                customer,
                restaurant,
                courier,
                zone,
                status,
                itemCount,
                totalAmount,
                deliveryFee,
                distanceKm,
                etaMinutes,
                placedAt,
                deliveredAt
        );
    }
}
