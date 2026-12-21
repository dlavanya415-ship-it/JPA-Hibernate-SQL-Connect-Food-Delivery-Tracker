package com.fooddelivery.tracker;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import com.fooddelivery.tracker.dto.ApiDtos.PagedOrdersResponse;
import com.fooddelivery.tracker.service.DeliveryOrderService;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

@SpringBootTest
@AutoConfigureMockMvc
@TestPropertySource(properties = "app.tracker.seed-on-startup=false")
class EmptyDatabaseBehaviorTest {

    @Autowired
    private DeliveryOrderService orderService;

    @Autowired
    private MockMvc mockMvc;

    @BeforeEach
    void ensureEmptyDatabase() {
        orderService.clearAllOrders();
    }

    @Test
    @DisplayName("Empty database returns zero orders and clean empty pagination metadata")
    void emptyDatabaseReturnsZeroPage() {
        PagedOrdersResponse response = orderService.searchOrders(
                null, null, null, null, null, 0, 25, "placedAt", "desc"
        );

        assertThat(response.items()).isEmpty();
        assertThat(response.totalElements()).isZero();
        assertThat(response.totalPages()).isZero();
        assertThat(response.hasNext()).isFalse();
        assertThat(response.hasPrevious()).isFalse();
        assertThat(response.timing().durationNanos()).isPositive();
    }

    @Test
    @DisplayName("Empty database REST endpoints respond gracefully without crashing")
    void emptyDatabaseEndpointsReturnSafeResponses() throws Exception {
        mockMvc.perform(get("/api/orders"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items").isArray())
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalElements").value(0));

        mockMvc.perform(get("/api/orders/stats/status"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0))
                .andExpect(jsonPath("$.totalOrdersInDb").value(0));

        mockMvc.perform(get("/api/orders/stats/zones"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));

        mockMvc.perform(get("/api/orders/delayed"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.items.length()").value(0));

        mockMvc.perform(get("/api/orders/ORD-000001"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.message").value("Delivery order 'ORD-000001' was not found."));
    }
}
