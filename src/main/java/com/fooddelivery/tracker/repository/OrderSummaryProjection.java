package com.fooddelivery.tracker.repository;

import com.fooddelivery.tracker.domain.OrderStatus;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Closed Spring Data JPA interface projection returning only the columns needed for
 * order summaries, reducing heap allocation and JDBC column transfer overhead.
 */
public interface OrderSummaryProjection {
    Long getId();
    String getOrderCode();
    String getCustomerName();
    String getRestaurantName();
    String getCourierName();
    String getZone();
    OrderStatus getStatus();
    int getItemCount();
    BigDecimal getTotalAmount();
    BigDecimal getDeliveryFee();
    BigDecimal getDistanceKm();
    int getEtaMinutes();
    Instant getPlacedAt();
    Instant getDeliveredAt();
}
