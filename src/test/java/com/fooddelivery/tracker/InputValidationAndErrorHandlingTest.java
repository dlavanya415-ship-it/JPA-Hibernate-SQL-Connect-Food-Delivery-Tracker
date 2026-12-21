package com.fooddelivery.tracker;

import static org.hamcrest.Matchers.containsString;
import static org.hamcrest.Matchers.not;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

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
class InputValidationAndErrorHandlingTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private DeliveryOrderService orderService;

    @BeforeEach
    void seedSmallSample() {
        orderService.seedDataset(200, true);
    }

    @Test
    @DisplayName("Null/omitted and blank query parameters resolve safely with defaults")
    void nullAndBlankInputsUseSafeDefaults() throws Exception {
        mockMvc.perform(get("/api/orders").param("q", "   ").param("status", "").param("zone", ""))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.size").value(25))
                .andExpect(jsonPath("$.totalElements").value(200));
    }

    @Test
    @DisplayName("Wrong-type query parameters return clean 400 JSON without stack traces")
    void wrongTypeInputsReturnBadRequest() throws Exception {
        mockMvc.perform(get("/api/orders").param("page", "not-a-number"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.page").exists())
                .andExpect(content().string(not(containsString("Exception"))));

        mockMvc.perform(get("/api/orders").param("minAmount", "abc"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.minAmount").exists());

        mockMvc.perform(get("/api/orders").param("status", "UNKNOWN_STATUS"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.status").exists());
    }

    @Test
    @DisplayName("Oversized query string exceeding maxQueryLength is rejected upfront")
    void oversizedQueryRejected() throws Exception {
        String oversized = "x".repeat(81);
        mockMvc.perform(get("/api/orders").param("q", oversized))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.status").value(400))
                .andExpect(jsonPath("$.fieldErrors.q").exists());
    }

    @Test
    @DisplayName("Out-of-bounds pagination, amount range, and seed count return 400")
    void outOfBoundsInputsRejected() throws Exception {
        mockMvc.perform(get("/api/orders").param("page", "-1"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.page").exists());

        mockMvc.perform(get("/api/orders").param("size", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.size").exists());

        mockMvc.perform(get("/api/orders").param("size", "101"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.size").exists());

        mockMvc.perform(get("/api/orders").param("minAmount", "90").param("maxAmount", "20"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.amountRange").exists());

        mockMvc.perform(post("/api/orders/seed").param("count", "0"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.count").exists());

        mockMvc.perform(post("/api/orders/seed").param("count", "500000"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.count").exists());
    }

    @Test
    @DisplayName("Dynamic sortBy injection attempts are blocked by strict allowlist")
    void invalidSortFieldBlocked() throws Exception {
        mockMvc.perform(get("/api/orders").param("sortBy", "id; DROP TABLE delivery_orders"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.sortBy").exists());

        mockMvc.perform(get("/api/orders").param("sortDir", "sideways"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.sortDir").exists());
    }

    @Test
    @DisplayName("Malformed orderCode is rejected with 400 rather than leaking lookup errors")
    void malformedOrderCodeRejected() throws Exception {
        mockMvc.perform(get("/api/orders/ORD!BAD$CODE"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.fieldErrors.orderCode").exists());
    }

    @Test
    @DisplayName("SQL injection payload in search term executes safely and matches zero rows")
    void sqlInjectionViaHttpIsHarmless() throws Exception {
        mockMvc.perform(get("/api/orders").param("q", "' OR 1=1 --"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.totalElements").value(0));
    }
}
