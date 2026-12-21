package com.fooddelivery.tracker.repository;

import com.fooddelivery.tracker.domain.OrderStatus;
import java.math.BigDecimal;

public interface StatusMetricProjection {
    OrderStatus getStatus();
    long getOrderCount();
    BigDecimal getTotalRevenue();
    Double getAverageEtaMinutes();
}
