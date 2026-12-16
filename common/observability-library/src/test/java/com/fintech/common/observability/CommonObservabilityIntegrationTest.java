package com.fintech.common.observability;

import com.fintech.common.observability.metrics.FintechMetrics;
import io.micrometer.core.instrument.MeterRegistry;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.test.autoconfigure.actuate.observability.AutoConfigureObservability;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.ActiveProfiles;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.RestController;

import java.math.BigDecimal;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.containsString;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(
        classes = CommonObservabilityIntegrationTest.TestApp.class,
        properties = {
                "spring.application.name=observability-test-service",
                "common.observability.environment=ci"
        }
)
@AutoConfigureObservability
@AutoConfigureMockMvc
@ActiveProfiles("test-profile")
class CommonObservabilityIntegrationTest {

    @SpringBootApplication
    static class TestApp {
        @RestController
        static class PingController {
            private final FintechMetrics metrics;

            PingController(FintechMetrics metrics) {
                this.metrics = metrics;
            }

            @GetMapping("/ping")
            String ping() {
                metrics.increment("fintech.test.events", "outcome", "success");
                metrics.recordAmount("fintech.test.amount", new BigDecimal("42.50"), "currency", "USD");
                return "pong";
            }
        }
    }

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private MeterRegistry meterRegistry;

    @Test
    void exposesPrometheusEndpointWithCommonServiceTagsAndCustomMetrics() throws Exception {
        mockMvc.perform(get("/ping")).andExpect(status().isOk());

        assertThat(meterRegistry.get("fintech.test.events")
                .tag("application", "observability-test-service")
                .tag("environment", "ci")
                .tag("outcome", "success")
                .counter().count()).isEqualTo(1.0);

        mockMvc.perform(get("/actuator/health")).andExpect(status().isOk());
        mockMvc.perform(get("/actuator/prometheus"))
                .andExpect(status().isOk())
                .andExpect(content().string(containsString("application=\"observability-test-service\"")))
                .andExpect(content().string(containsString("fintech_test_events_total")))
                .andExpect(content().string(containsString("fintech_test_amount")));
    }
}
