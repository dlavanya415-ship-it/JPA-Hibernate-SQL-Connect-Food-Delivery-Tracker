package com.fooddelivery.tracker;

import static org.assertj.core.api.Assertions.assertThat;

import com.fooddelivery.tracker.config.TrackerProperties;
import com.fooddelivery.tracker.dto.ApiDtos.OrderSummaryDto;
import com.fooddelivery.tracker.dto.ApiDtos.PagedOrdersResponse;
import com.fooddelivery.tracker.dto.ApiDtos.SeedResultResponse;
import com.fooddelivery.tracker.dto.ApiDtos.StatusMetricDto;
import com.fooddelivery.tracker.dto.ApiDtos.TimedItemResponse;
import com.fooddelivery.tracker.dto.ApiDtos.TimedListResponse;
import com.fooddelivery.tracker.dto.ApiDtos.ZoneMetricDto;
import com.fooddelivery.tracker.service.DeliveryOrderService;
import java.math.BigDecimal;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;

@SpringBootTest
@TestPropertySource(properties = {
        "app.tracker.seed-on-startup=false",
        "spring.jpa.properties.hibernate.generate_statistics=true"
})
class DeliveryOrderBenchmarkTest {

    private static final Logger log = LoggerFactory.getLogger(DeliveryOrderBenchmarkTest.class);

    @Autowired
    private DeliveryOrderService orderService;

    @Autowired
    private TrackerProperties properties;

    @Test
    @DisplayName("35,000-record batch seed, search, filter, paginate, and aggregation stay within configured budgets")
    void benchmarkThirtyFiveThousandRecords() {
        int datasetSize = properties.getDatasetSize();
        assertThat(datasetSize).isEqualTo(35_000);

        SeedResultResponse seed = orderService.seedDataset(datasetSize, true);
        log.info("BENCHMARK seed({}) = {} ms ({} ns) | budget={} ms | batches={} | rows/sec={}",
                seed.seededCount(),
                seed.timing().durationMs(),
                seed.timing().durationNanos(),
                seed.timing().budgetMs(),
                seed.batchCount(),
                Math.round(seed.rowsPerSecond()));

        assertThat(seed.totalRecords()).isEqualTo(35_000L);
        assertThat(seed.batchCount()).isEqualTo(70); // 35,000 / 500
        assertThat(seed.timing().withinBudget())
                .as("Seed took %s ms (budget %s ms)", seed.timing().durationMs(), seed.timing().budgetMs())
                .isTrue();

        // Warm-up page query then measure deep pagination
        orderService.searchOrders(null, null, null, null, null, 0, 25, "placedAt", "desc");
        PagedOrdersResponse deepPage = orderService.searchOrders(
                null, null, null, null, null, 100, 25, "placedAt", "desc"
        );
        log.info("BENCHMARK deep-page(100, size=25) = {} ms ({} ns) | budget={} ms",
                deepPage.timing().durationMs(), deepPage.timing().durationNanos(), deepPage.timing().budgetMs());
        assertThat(deepPage.items()).hasSize(25);
        assertThat(deepPage.totalElements()).isEqualTo(35_000L);
        assertThat(deepPage.timing().withinBudget()).isTrue();

        // Filtered query by status, zone, and price range
        PagedOrdersResponse filtered = orderService.searchOrders(
                null, "DELIVERED", "Downtown", new BigDecimal("25.00"), new BigDecimal("95.00"), 0, 50, "totalAmount", "desc"
        );
        log.info("BENCHMARK filtered-query = {} ms ({} ns) | matches={} | budget={} ms",
                filtered.timing().durationMs(), filtered.timing().durationNanos(), filtered.totalElements(), filtered.timing().budgetMs());
        assertThat(filtered.items()).isNotEmpty();
        assertThat(filtered.timing().withinBudget()).isTrue();

        // Full-text parameterized LIKE search
        PagedOrdersResponse searched = orderService.searchOrders(
                "Saffron", null, null, null, null, 0, 25, "placedAt", "desc"
        );
        log.info("BENCHMARK search('Saffron') = {} ms ({} ns) | matches={} | budget={} ms",
                searched.timing().durationMs(), searched.timing().durationNanos(), searched.totalElements(), searched.timing().budgetMs());
        assertThat(searched.items()).isNotEmpty();
        assertThat(searched.timing().withinBudget()).isTrue();

        // Point lookup by unique indexed order_code
        TimedItemResponse<OrderSummaryDto> lookup = orderService.findByOrderCode("ORD-034999");
        log.info("BENCHMARK lookup('ORD-034999') = {} ms ({} ns) | budget={} ms",
                lookup.timing().durationMs(), lookup.timing().durationNanos(), lookup.timing().budgetMs());
        assertThat(lookup.data().orderCode()).isEqualTo("ORD-034999");
        assertThat(lookup.timing().withinBudget()).isTrue();

        // Aggregations
        TimedListResponse<StatusMetricDto> statusStats = orderService.getStatusMetrics();
        log.info("BENCHMARK stats-by-status = {} ms ({} ns) | budget={} ms",
                statusStats.timing().durationMs(), statusStats.timing().durationNanos(), statusStats.timing().budgetMs());
        assertThat(statusStats.totalOrdersInDb()).isEqualTo(35_000L);
        assertThat(statusStats.timing().withinBudget()).isTrue();

        TimedListResponse<ZoneMetricDto> zoneStats = orderService.getZoneMetrics();
        log.info("BENCHMARK stats-by-zone = {} ms ({} ns) | budget={} ms",
                zoneStats.timing().durationMs(), zoneStats.timing().durationNanos(), zoneStats.timing().budgetMs());
        assertThat(zoneStats.totalOrdersInDb()).isEqualTo(35_000L);
        assertThat(zoneStats.timing().withinBudget()).isTrue();
    }
}
