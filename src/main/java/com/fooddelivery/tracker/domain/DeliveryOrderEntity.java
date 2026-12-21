package com.fooddelivery.tracker.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.SequenceGenerator;
import jakarta.persistence.Table;
import jakarta.persistence.UniqueConstraint;
import jakarta.persistence.Version;
import java.math.BigDecimal;
import java.time.Instant;

/**
 * Primary Hibernate entity mapped to the {@code delivery_orders} table.
 *
 * <p>Uses {@link GenerationType#SEQUENCE} with {@code allocationSize = 500} instead of
 * {@code IDENTITY} so Hibernate 6 preserves JDBC insert batching (matching
 * {@code hibernate.jdbc.batch_size=500}).</p>
 */
@Entity
@Table(
        name = "delivery_orders",
        uniqueConstraints = {
                @UniqueConstraint(name = "uk_delivery_orders_order_code", columnNames = "order_code")
        },
        indexes = {
                @Index(name = "idx_delivery_orders_status", columnList = "status"),
                @Index(name = "idx_delivery_orders_zone", columnList = "zone"),
                @Index(name = "idx_delivery_orders_placed_at", columnList = "placed_at"),
                @Index(name = "idx_delivery_orders_status_zone", columnList = "status, zone"),
                @Index(name = "idx_delivery_orders_total_amount", columnList = "total_amount")
        }
)
public class DeliveryOrderEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.SEQUENCE, generator = "delivery_order_seq_gen")
    @SequenceGenerator(
            name = "delivery_order_seq_gen",
            sequenceName = "delivery_order_seq",
            initialValue = 1,
            allocationSize = 500
    )
    private Long id;

    @Version
    @Column(name = "version", nullable = false)
    private Long version;

    @Column(name = "order_code", nullable = false, length = 24)
    private String orderCode;

    @Column(name = "customer_name", nullable = false, length = 100)
    private String customerName;

    @Column(name = "restaurant_name", nullable = false, length = 120)
    private String restaurantName;

    @Column(name = "courier_name", nullable = false, length = 100)
    private String courierName;

    @Column(name = "zone", nullable = false, length = 48)
    private String zone;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private OrderStatus status;

    @Column(name = "item_count", nullable = false)
    private int itemCount;

    @Column(name = "total_amount", nullable = false, precision = 10, scale = 2)
    private BigDecimal totalAmount;

    @Column(name = "delivery_fee", nullable = false, precision = 6, scale = 2)
    private BigDecimal deliveryFee;

    @Column(name = "distance_km", nullable = false, precision = 5, scale = 2)
    private BigDecimal distanceKm;

    @Column(name = "eta_minutes", nullable = false)
    private int etaMinutes;

    @Column(name = "placed_at", nullable = false)
    private Instant placedAt;

    @Column(name = "delivered_at")
    private Instant deliveredAt;

    protected DeliveryOrderEntity() {
        // Required by JPA specification
    }

    public DeliveryOrderEntity(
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
        this.orderCode = orderCode;
        this.customerName = customerName;
        this.restaurantName = restaurantName;
        this.courierName = courierName;
        this.zone = zone;
        this.status = status;
        this.itemCount = itemCount;
        this.totalAmount = totalAmount;
        this.deliveryFee = deliveryFee;
        this.distanceKm = distanceKm;
        this.etaMinutes = etaMinutes;
        this.placedAt = placedAt;
        this.deliveredAt = deliveredAt;
    }

    public Long getId() {
        return id;
    }

    public Long getVersion() {
        return version;
    }

    public String getOrderCode() {
        return orderCode;
    }

    public String getCustomerName() {
        return customerName;
    }

    public String getRestaurantName() {
        return restaurantName;
    }

    public String getCourierName() {
        return courierName;
    }

    public String getZone() {
        return zone;
    }

    public OrderStatus getStatus() {
        return status;
    }

    public int getItemCount() {
        return itemCount;
    }

    public BigDecimal getTotalAmount() {
        return totalAmount;
    }

    public BigDecimal getDeliveryFee() {
        return deliveryFee;
    }

    public BigDecimal getDistanceKm() {
        return distanceKm;
    }

    public int getEtaMinutes() {
        return etaMinutes;
    }

    public Instant getPlacedAt() {
        return placedAt;
    }

    public Instant getDeliveredAt() {
        return deliveredAt;
    }

    public void setStatus(OrderStatus status) {
        this.status = status;
    }

    public void setDeliveredAt(Instant deliveredAt) {
        this.deliveredAt = deliveredAt;
    }
}
