package com.fooddelivery.tracker;

import static org.assertj.core.api.Assertions.assertThat;

import com.fooddelivery.tracker.domain.OrderStatus;
import com.fooddelivery.tracker.dto.ApiDtos.SeedResultResponse;
import com.fooddelivery.tracker.repository.DeliveryOrderRepository;
import com.fooddelivery.tracker.repository.OrderSummaryProjection;
import com.fooddelivery.tracker.repository.StatusMetricProjection;
import com.fooddelivery.tracker.repository.ZoneMetricProjection;
import com.fooddelivery.tracker.service.DeliveryOrderService;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Sort;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
        "app.tracker.seed-on-startup=false",
        "app.tracker.batch-size=500"
})
class BatchPersistenceAndJpqlTest {

    @Autowired
    private DeliveryOrderService orderService;

    @Autowired
    private DeliveryOrderRepository repository;

    @BeforeEach
    void resetDatabase() {
        orderService.clearAllOrders();
    }

    @Test
    @DisplayName("Batch persistence flushes in configured 500-row batches including partial final batch")
    void batchPersistenceCreatesExactCountAndBatchCount() {
        SeedResultResponse result = orderService.seedDataset(1_250, true);

        assertThat(result.seededCount()).isEqualTo(1_250);
        assertThat(result.totalRecords()).isEqualTo(1_250L);
        assertThat(result.batchSize()).isEqualTo(500);
        assertThat(result.batchCount()).isEqualTo(3); // 500 + 500 + 250
        assertThat(result.rowsPerSecond()).isPositive();
        assertThat(result.timing().durationNanos()).isPositive();
    }

    @Test
    @DisplayName("Custom JPQL projections return accurate filtered pages, point lookups, and aggregations")
    void customJpqlQueriesAndProjectionsWorkCorrectly() {
        orderService.seedDataset(1_500, true);

        Optional<OrderSummaryProjection> lookup = repository.findSummaryByOrderCode("ORD-000042");
        assertThat(lookup).isPresent();
        assertThat(lookup.get().getOrderCode()).isEqualTo("ORD-000042");
        assertThat(lookup.get().getTotalAmount()).isPositive();

        Page<OrderSummaryProjection> filtered = repository.findProjectedSummariesByFilters(
                false,
                "",
                OrderStatus.DELIVERED,
                true,
                "Downtown",
                new BigDecimal("20.00"),
                new BigDecimal("150.00"),
                PageRequest.of(0, 15, Sort.by(Sort.Direction.DESC, "totalAmount"))
        );

        assertThat(filtered.getContent()).isNotEmpty();
        assertThat(filtered.getContent()).allSatisfy(row -> {
            assertThat(row.getStatus()).isEqualTo(OrderStatus.DELIVERED);
            assertThat(row.getZone()).isEqualTo("Downtown");
            assertThat(row.getTotalAmount()).isBetween(new BigDecimal("20.00"), new BigDecimal("150.00"));
        });

        List<StatusMetricProjection> byStatus = repository.summarizeByStatus();
        assertThat(byStatus).hasSize(OrderStatus.values().length);
        assertThat(byStatus.stream().mapToLong(StatusMetricProjection::getOrderCount).sum()).isEqualTo(1_500L);

        List<ZoneMetricProjection> byZone = repository.summarizeByZone();
        assertThat(byZone).hasSize(DeliveryOrderService.ZONES.size());
        assertThat(byZone.stream().mapToLong(ZoneMetricProjection::getOrderCount).sum()).isEqualTo(1_500L);

        List<OrderSummaryProjection> delayed = repository.findDelayedOrdersByStatus(
                OrderStatus.OUT_FOR_DELIVERY,
                30,
                PageRequest.of(0, 10)
        );
        assertThat(delayed).isNotEmpty();
        assertThat(delayed).allSatisfy(row -> {
            assertThat(row.getStatus()).isEqualTo(OrderStatus.OUT_FOR_DELIVERY);
            assertThat(row.getEtaMinutes()).isGreaterThanOrEqualTo(30);
        });
    }

    @Test
    @DisplayName("Parameterized JPQL treats SQL injection payloads as literal text without altering data")
    void sqlInjectionPayloadIsSafelyParameterized() {
        orderService.seedDataset(500, true);

        String[] payloads = {
                "' OR 1=1 --",
                "'; DROP TABLE delivery_orders; --",
                "%') OR ('1'='1"
        };

        for (String payload : payloads) {
            Page<OrderSummaryProjection> page = repository.findProjectedSummariesByFilters(
                    true,
                    payload,
                    null,
                    false,
                    "",
                    null,
                    null,
                    PageRequest.of(0, 10)
            );
            assertThat(page.getTotalElements()).isZero();
        }

        assertThat(repository.count()).isEqualTo(500L);
    }
}
