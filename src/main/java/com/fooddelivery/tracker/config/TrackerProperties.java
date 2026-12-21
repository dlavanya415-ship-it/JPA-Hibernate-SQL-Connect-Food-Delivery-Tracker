package com.fooddelivery.tracker.config;

import jakarta.validation.Valid;
import jakarta.validation.constraints.Max;
import jakarta.validation.constraints.Min;
import jakarta.validation.constraints.NotNull;
import org.springframework.boot.context.properties.ConfigurationProperties;
import org.springframework.validation.annotation.Validated;

@Validated
@ConfigurationProperties(prefix = "app.tracker")
public class TrackerProperties {

    @Min(1)
    @Max(5000)
    private int batchSize = 500;

    @Min(1)
    @Max(200_000)
    private int datasetSize = 35_000;

    @Min(1)
    @Max(255)
    private int maxQueryLength = 80;

    @Min(1)
    @Max(500)
    private int maxPageSize = 100;

    @Min(1)
    @Max(100)
    private int defaultPageSize = 25;

    private boolean seedOnStartup = false;

    @Valid
    @NotNull
    private PerformanceBudgets performanceBudgets = new PerformanceBudgets();

    public int getBatchSize() {
        return batchSize;
    }

    public void setBatchSize(int batchSize) {
        this.batchSize = batchSize;
    }

    public int getDatasetSize() {
        return datasetSize;
    }

    public void setDatasetSize(int datasetSize) {
        this.datasetSize = datasetSize;
    }

    public int getMaxQueryLength() {
        return maxQueryLength;
    }

    public void setMaxQueryLength(int maxQueryLength) {
        this.maxQueryLength = maxQueryLength;
    }

    public int getMaxPageSize() {
        return maxPageSize;
    }

    public void setMaxPageSize(int maxPageSize) {
        this.maxPageSize = maxPageSize;
    }

    public int getDefaultPageSize() {
        return defaultPageSize;
    }

    public void setDefaultPageSize(int defaultPageSize) {
        this.defaultPageSize = defaultPageSize;
    }

    public boolean isSeedOnStartup() {
        return seedOnStartup;
    }

    public void setSeedOnStartup(boolean seedOnStartup) {
        this.seedOnStartup = seedOnStartup;
    }

    public PerformanceBudgets getPerformanceBudgets() {
        return performanceBudgets;
    }

    public void setPerformanceBudgets(PerformanceBudgets performanceBudgets) {
        this.performanceBudgets = performanceBudgets;
    }

    public static class PerformanceBudgets {

        @Min(100)
        @Max(120_000)
        private long seedMaxMs = 15_000L;

        @Min(10)
        @Max(10_000)
        private long searchMaxMs = 250L;

        @Min(10)
        @Max(10_000)
        private long filterMaxMs = 200L;

        @Min(10)
        @Max(10_000)
        private long pageMaxMs = 150L;

        @Min(10)
        @Max(10_000)
        private long aggregationMaxMs = 200L;

        @Min(5)
        @Max(5_000)
        private long lookupMaxMs = 100L;

        public long getSeedMaxMs() {
            return seedMaxMs;
        }

        public void setSeedMaxMs(long seedMaxMs) {
            this.seedMaxMs = seedMaxMs;
        }

        public long getSearchMaxMs() {
            return searchMaxMs;
        }

        public void setSearchMaxMs(long searchMaxMs) {
            this.searchMaxMs = searchMaxMs;
        }

        public long getFilterMaxMs() {
            return filterMaxMs;
        }

        public void setFilterMaxMs(long filterMaxMs) {
            this.filterMaxMs = filterMaxMs;
        }

        public long getPageMaxMs() {
            return pageMaxMs;
        }

        public void setPageMaxMs(long pageMaxMs) {
            this.pageMaxMs = pageMaxMs;
        }

        public long getAggregationMaxMs() {
            return aggregationMaxMs;
        }

        public void setAggregationMaxMs(long aggregationMaxMs) {
            this.aggregationMaxMs = aggregationMaxMs;
        }

        public long getLookupMaxMs() {
            return lookupMaxMs;
        }

        public void setLookupMaxMs(long lookupMaxMs) {
            this.lookupMaxMs = lookupMaxMs;
        }
    }
}
