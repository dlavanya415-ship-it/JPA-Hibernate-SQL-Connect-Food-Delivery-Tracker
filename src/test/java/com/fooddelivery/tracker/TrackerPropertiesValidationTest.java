package com.fooddelivery.tracker;

import static org.assertj.core.api.Assertions.assertThat;

import com.fooddelivery.tracker.config.TrackerProperties;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.context.properties.EnableConfigurationProperties;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.context.runner.ApplicationContextRunner;
import org.springframework.context.annotation.Configuration;

@SpringBootTest
class TrackerPropertiesValidationTest {

    @Autowired
    private TrackerProperties properties;

    @Test
    @DisplayName("application.properties binds validated batch size, dataset size, limits, and budgets")
    void bindsConfiguredProperties() {
        assertThat(properties.getBatchSize()).isEqualTo(500);
        assertThat(properties.getDatasetSize()).isEqualTo(35_000);
        assertThat(properties.getMaxQueryLength()).isEqualTo(80);
        assertThat(properties.getMaxPageSize()).isEqualTo(100);
        assertThat(properties.getDefaultPageSize()).isEqualTo(25);
        assertThat(properties.getPerformanceBudgets().getSeedMaxMs()).isEqualTo(15_000L);
        assertThat(properties.getPerformanceBudgets().getSearchMaxMs()).isEqualTo(250L);
        assertThat(properties.getPerformanceBudgets().getFilterMaxMs()).isEqualTo(200L);
        assertThat(properties.getPerformanceBudgets().getPageMaxMs()).isEqualTo(150L);
        assertThat(properties.getPerformanceBudgets().getAggregationMaxMs()).isEqualTo(200L);
        assertThat(properties.getPerformanceBudgets().getLookupMaxMs()).isEqualTo(100L);
    }

    @Test
    @DisplayName("@Validated rejects invalid batch size or performance budget at startup")
    void rejectsInvalidPropertiesAtStartup() {
        new ApplicationContextRunner()
                .withUserConfiguration(PropsConfig.class)
                .withPropertyValues(
                        "app.tracker.batch-size=0",
                        "app.tracker.dataset-size=35000",
                        "app.tracker.max-query-length=80",
                        "app.tracker.max-page-size=100"
                )
                .run(context -> assertThat(context).hasFailed());
    }

    @Configuration
    @EnableConfigurationProperties(TrackerProperties.class)
    static class PropsConfig {
    }
}
