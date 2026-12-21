package com.fooddelivery.tracker.config;

import com.fooddelivery.tracker.dto.ApiDtos.SeedResultResponse;
import com.fooddelivery.tracker.service.DeliveryOrderService;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.stereotype.Component;

@Component
@ConditionalOnProperty(prefix = "app.tracker", name = "seed-on-startup", havingValue = "true")
public class StartupDataSeeder implements ApplicationRunner {

    private static final Logger log = LoggerFactory.getLogger(StartupDataSeeder.class);

    private final DeliveryOrderService orderService;
    private final TrackerProperties properties;

    public StartupDataSeeder(DeliveryOrderService orderService, TrackerProperties properties) {
        this.orderService = orderService;
        this.properties = properties;
    }

    @Override
    public void run(ApplicationArguments args) {
        if (orderService.countOrders() == 0L) {
            SeedResultResponse result = orderService.seedDataset(properties.getDatasetSize(), false);
            log.info(
                    "Seeded {} delivery orders in {} batches (batchSize={}) in {} ms ({} rows/sec, withinBudget={})",
                    result.seededCount(),
                    result.batchCount(),
                    result.batchSize(),
                    result.timing().durationMs(),
                    Math.round(result.rowsPerSecond()),
                    result.timing().withinBudget()
            );
        }
    }
}
