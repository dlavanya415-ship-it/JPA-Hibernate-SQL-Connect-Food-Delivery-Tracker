package com.fooddelivery.tracker.dto;

import com.fooddelivery.tracker.domain.OrderStatus;
import com.fooddelivery.tracker.repository.OrderSummaryProjection;
import com.fooddelivery.tracker.repository.StatusMetricProjection;
import com.fooddelivery.tracker.repository.ZoneMetricProjection;
import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ApiDtos {

    private ApiDtos() {
    }

    public record TimingMetrics(
            String operation,
            long durationNanos,
            double durationMs,
            long budgetMs,
            boolean withinBudget
    ) {
        public static TimingMetrics fromNanos(String operation, long durationNanos, long budgetMs) {
            double durationMs = BigDecimal.valueOf(durationNanos)
                    .divide(BigDecimal.valueOf(1_000_000L), 3, RoundingMode.HALF_UP)
                    .doubleValue();
            return new TimingMetrics(operation, durationNanos, durationMs, budgetMs, durationMs <= budgetMs);
        }
    }

    public record OrderSummaryDto(
            Long id,
            String orderCode,
            String customerName,
            String restaurantName,
            String courierName,
            String zone,
            OrderStatus status,
            int itemCount,
            BigDecimal totalAmount,
            BigDecimal deliveryFee,
            BigDecimal distanceKm,
            int etaMinutes,
            Instant placedAt,
            Instant deliveredAt
    ) {
        public static OrderSummaryDto from(OrderSummaryProjection p) {
            return new OrderSummaryDto(
                    p.getId(),
                    p.getOrderCode(),
                    p.getCustomerName(),
                    p.getRestaurantName(),
                    p.getCourierName(),
                    p.getZone(),
                    p.getStatus(),
                    p.getItemCount(),
                    p.getTotalAmount(),
                    p.getDeliveryFee(),
                    p.getDistanceKm(),
                    p.getEtaMinutes(),
                    p.getPlacedAt(),
                    p.getDeliveredAt()
            );
        }
    }

    public record PagedOrdersResponse(
            List<OrderSummaryDto> items,
            int page,
            int size,
            long totalElements,
            int totalPages,
            boolean hasNext,
            boolean hasPrevious,
            String sortBy,
            String sortDir,
            TimingMetrics timing
    ) {
    }

    public record StatusMetricDto(
            OrderStatus status,
            long orderCount,
            BigDecimal totalRevenue,
            double averageEtaMinutes
    ) {
        public static StatusMetricDto from(StatusMetricProjection p) {
            double avgEta = p.getAverageEtaMinutes() == null ? 0.0 :
                    BigDecimal.valueOf(p.getAverageEtaMinutes()).setScale(2, RoundingMode.HALF_UP).doubleValue();
            return new StatusMetricDto(p.getStatus(), p.getOrderCount(), p.getTotalRevenue(), avgEta);
        }
    }

    public record ZoneMetricDto(
            String zone,
            long orderCount,
            BigDecimal totalRevenue,
            double averageDistanceKm,
            double averageEtaMinutes
    ) {
        public static ZoneMetricDto from(ZoneMetricProjection p) {
            double avgDist = p.getAverageDistanceKm() == null ? 0.0 :
                    BigDecimal.valueOf(p.getAverageDistanceKm()).setScale(2, RoundingMode.HALF_UP).doubleValue();
            double avgEta = p.getAverageEtaMinutes() == null ? 0.0 :
                    BigDecimal.valueOf(p.getAverageEtaMinutes()).setScale(2, RoundingMode.HALF_UP).doubleValue();
            return new ZoneMetricDto(p.getZone(), p.getOrderCount(), p.getTotalRevenue(), avgDist, avgEta);
        }
    }

    public record SeedResultResponse(
            int seededCount,
            long totalRecords,
            int batchSize,
            int batchCount,
            double rowsPerSecond,
            TimingMetrics timing
    ) {
    }

    public record ClearResultResponse(
            int deletedCount,
            long remainingRecords,
            TimingMetrics timing
    ) {
    }

    public record TimedItemResponse<T>(
            T data,
            TimingMetrics timing
    ) {
    }

    public record TimedListResponse<T>(
            List<T> items,
            long totalOrdersInDb,
            TimingMetrics timing
    ) {
    }

    public record TrackerConfigResponse(
            int batchSize,
            int datasetSize,
            int maxQueryLength,
            int maxPageSize,
            int defaultPageSize,
            boolean seedOnStartup,
            long seedMaxMs,
            long searchMaxMs,
            long filterMaxMs,
            long pageMaxMs,
            long aggregationMaxMs,
            long lookupMaxMs,
            List<String> allowedSortFields,
            List<String> allowedStatuses,
            List<String> availableZones
    ) {
    }

    public record ApiErrorResponse(
            Instant timestamp,
            int status,
            String error,
            String message,
            Map<String, String> fieldErrors,
            String path,
            String traceId
    ) {
    }
}
