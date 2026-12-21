package com.fooddelivery.tracker.web;

import com.fooddelivery.tracker.dto.ApiDtos.ClearResultResponse;
import com.fooddelivery.tracker.dto.ApiDtos.OrderSummaryDto;
import com.fooddelivery.tracker.dto.ApiDtos.PagedOrdersResponse;
import com.fooddelivery.tracker.dto.ApiDtos.SeedResultResponse;
import com.fooddelivery.tracker.dto.ApiDtos.StatusMetricDto;
import com.fooddelivery.tracker.dto.ApiDtos.TimedItemResponse;
import com.fooddelivery.tracker.dto.ApiDtos.TimedListResponse;
import com.fooddelivery.tracker.dto.ApiDtos.TrackerConfigResponse;
import com.fooddelivery.tracker.dto.ApiDtos.ZoneMetricDto;
import com.fooddelivery.tracker.service.DeliveryOrderService;
import java.math.BigDecimal;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/orders")
public class DeliveryOrderController {

    private final DeliveryOrderService orderService;

    public DeliveryOrderController(DeliveryOrderService orderService) {
        this.orderService = orderService;
    }

    @GetMapping
    public PagedOrdersResponse listOrders(
            @RequestParam(name = "q", required = false) String query,
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "zone", required = false) String zone,
            @RequestParam(name = "minAmount", required = false) BigDecimal minAmount,
            @RequestParam(name = "maxAmount", required = false) BigDecimal maxAmount,
            @RequestParam(name = "page", required = false) Integer page,
            @RequestParam(name = "size", required = false) Integer size,
            @RequestParam(name = "sortBy", required = false) String sortBy,
            @RequestParam(name = "sortDir", required = false) String sortDir
    ) {
        return orderService.searchOrders(query, status, zone, minAmount, maxAmount, page, size, sortBy, sortDir);
    }

    @GetMapping("/{orderCode}")
    public TimedItemResponse<OrderSummaryDto> getOrder(@PathVariable("orderCode") String orderCode) {
        return orderService.findByOrderCode(orderCode);
    }

    @PostMapping("/seed")
    public ResponseEntity<SeedResultResponse> seedOrders(
            @RequestParam(name = "count", required = false) Integer count,
            @RequestParam(name = "replace", defaultValue = "true") boolean replace
    ) {
        SeedResultResponse result = orderService.seedDataset(count, replace);
        return ResponseEntity.status(HttpStatus.CREATED).body(result);
    }

    @DeleteMapping
    public ClearResultResponse clearOrders() {
        return orderService.clearAllOrders();
    }

    @GetMapping("/stats/status")
    public TimedListResponse<StatusMetricDto> statusMetrics() {
        return orderService.getStatusMetrics();
    }

    @GetMapping("/stats/zones")
    public TimedListResponse<ZoneMetricDto> zoneMetrics() {
        return orderService.getZoneMetrics();
    }

    @GetMapping("/delayed")
    public TimedListResponse<OrderSummaryDto> delayedOrders(
            @RequestParam(name = "status", required = false) String status,
            @RequestParam(name = "minEtaMinutes", required = false) Integer minEtaMinutes,
            @RequestParam(name = "limit", required = false) Integer limit
    ) {
        return orderService.getDelayedOrders(status, minEtaMinutes, limit);
    }

    @GetMapping("/config")
    public TrackerConfigResponse config() {
        return orderService.getPublicConfig();
    }
}
