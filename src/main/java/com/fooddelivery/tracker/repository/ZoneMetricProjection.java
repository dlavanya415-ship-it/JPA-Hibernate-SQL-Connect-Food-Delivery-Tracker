package com.fooddelivery.tracker.repository;

import java.math.BigDecimal;

public interface ZoneMetricProjection {
    String getZone();
    long getOrderCount();
    BigDecimal getTotalRevenue();
    Double getAverageDistanceKm();
    Double getAverageEtaMinutes();
}
