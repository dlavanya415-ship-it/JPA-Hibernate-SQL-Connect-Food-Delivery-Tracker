package com.fooddelivery.tracker.repository;

import com.fooddelivery.tracker.domain.DeliveryOrderEntity;
import com.fooddelivery.tracker.domain.OrderStatus;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Spring Data JPA repository using strictly parameterized JPQL queries and interface
 * projections to eliminate SQL injection risk and avoid loading unnecessary entity state.
 */
public interface DeliveryOrderRepository extends JpaRepository<DeliveryOrderEntity, Long> {

    @Query(
            value = """
                    SELECT o.id AS id,
                           o.orderCode AS orderCode,
                           o.customerName AS customerName,
                           o.restaurantName AS restaurantName,
                           o.courierName AS courierName,
                           o.zone AS zone,
                           o.status AS status,
                           o.itemCount AS itemCount,
                           o.totalAmount AS totalAmount,
                           o.deliveryFee AS deliveryFee,
                           o.distanceKm AS distanceKm,
                           o.etaMinutes AS etaMinutes,
                           o.placedAt AS placedAt,
                           o.deliveredAt AS deliveredAt
                    FROM DeliveryOrderEntity o
                    WHERE (:hasQuery = false
                           OR LOWER(o.orderCode) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.customerName) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.restaurantName) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.courierName) LIKE LOWER(CONCAT('%', :query, '%')))
                      AND (:status IS NULL OR o.status = :status)
                      AND (:hasZone = false OR LOWER(o.zone) = LOWER(:zone))
                      AND (:minAmount IS NULL OR o.totalAmount >= :minAmount)
                      AND (:maxAmount IS NULL OR o.totalAmount <= :maxAmount)
                    """,
            countQuery = """
                    SELECT COUNT(o.id)
                    FROM DeliveryOrderEntity o
                    WHERE (:hasQuery = false
                           OR LOWER(o.orderCode) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.customerName) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.restaurantName) LIKE LOWER(CONCAT('%', :query, '%'))
                           OR LOWER(o.courierName) LIKE LOWER(CONCAT('%', :query, '%')))
                      AND (:status IS NULL OR o.status = :status)
                      AND (:hasZone = false OR LOWER(o.zone) = LOWER(:zone))
                      AND (:minAmount IS NULL OR o.totalAmount >= :minAmount)
                      AND (:maxAmount IS NULL OR o.totalAmount <= :maxAmount)
                    """
    )
    Page<OrderSummaryProjection> findProjectedSummariesByFilters(
            @Param("hasQuery") boolean hasQuery,
            @Param("query") String query,
            @Param("status") OrderStatus status,
            @Param("hasZone") boolean hasZone,
            @Param("zone") String zone,
            @Param("minAmount") BigDecimal minAmount,
            @Param("maxAmount") BigDecimal maxAmount,
            Pageable pageable
    );

    @Query("""
            SELECT o.id AS id,
                   o.orderCode AS orderCode,
                   o.customerName AS customerName,
                   o.restaurantName AS restaurantName,
                   o.courierName AS courierName,
                   o.zone AS zone,
                   o.status AS status,
                   o.itemCount AS itemCount,
                   o.totalAmount AS totalAmount,
                   o.deliveryFee AS deliveryFee,
                   o.distanceKm AS distanceKm,
                   o.etaMinutes AS etaMinutes,
                   o.placedAt AS placedAt,
                   o.deliveredAt AS deliveredAt
            FROM DeliveryOrderEntity o
            WHERE o.orderCode = :orderCode
            """)
    Optional<OrderSummaryProjection> findSummaryByOrderCode(@Param("orderCode") String orderCode);

    @Query("""
            SELECT o.status AS status,
                   COUNT(o.id) AS orderCount,
                   COALESCE(SUM(o.totalAmount), 0) AS totalRevenue,
                   COALESCE(AVG(CAST(o.etaMinutes AS double)), 0.0) AS averageEtaMinutes
            FROM DeliveryOrderEntity o
            GROUP BY o.status
            ORDER BY COUNT(o.id) DESC
            """)
    List<StatusMetricProjection> summarizeByStatus();

    @Query("""
            SELECT o.zone AS zone,
                   COUNT(o.id) AS orderCount,
                   COALESCE(SUM(o.totalAmount), 0) AS totalRevenue,
                   COALESCE(AVG(CAST(o.distanceKm AS double)), 0.0) AS averageDistanceKm,
                   COALESCE(AVG(CAST(o.etaMinutes AS double)), 0.0) AS averageEtaMinutes
            FROM DeliveryOrderEntity o
            GROUP BY o.zone
            ORDER BY o.zone ASC
            """)
    List<ZoneMetricProjection> summarizeByZone();

    @Query("""
            SELECT o.id AS id,
                   o.orderCode AS orderCode,
                   o.customerName AS customerName,
                   o.restaurantName AS restaurantName,
                   o.courierName AS courierName,
                   o.zone AS zone,
                   o.status AS status,
                   o.itemCount AS itemCount,
                   o.totalAmount AS totalAmount,
                   o.deliveryFee AS deliveryFee,
                   o.distanceKm AS distanceKm,
                   o.etaMinutes AS etaMinutes,
                   o.placedAt AS placedAt,
                   o.deliveredAt AS deliveredAt
            FROM DeliveryOrderEntity o
            WHERE o.status = :status
              AND o.etaMinutes >= :minEtaMinutes
            ORDER BY o.etaMinutes DESC, o.placedAt ASC
            """)
    List<OrderSummaryProjection> findDelayedOrdersByStatus(
            @Param("status") OrderStatus status,
            @Param("minEtaMinutes") int minEtaMinutes,
            Pageable pageable
    );

    @Modifying(clearAutomatically = true, flushAutomatically = true)
    @Query("DELETE FROM DeliveryOrderEntity o")
    int deleteAllOrdersBulk();
}
