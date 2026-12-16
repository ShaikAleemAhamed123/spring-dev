package com.fintech.common.observability.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.DistributionSummary;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;

import java.math.BigDecimal;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Domain-level Micrometer helper for consistent counters, timers, and amount summaries across services.
 */
public class FintechMetrics {

    private final MeterRegistry meterRegistry;

    public FintechMetrics(MeterRegistry meterRegistry) {
        this.meterRegistry = meterRegistry;
    }

    public void increment(String name, String... tags) {
        Counter.builder(name)
                .tags(tags)
                .register(meterRegistry)
                .increment();
    }

    public void recordDuration(String name, long elapsedNanos, String... tags) {
        Timer.builder(name)
                .tags(tags)
                .register(meterRegistry)
                .record(elapsedNanos, TimeUnit.NANOSECONDS);
    }

    public void recordAmount(String name, BigDecimal amount, String... tags) {
        if (amount == null) {
            return;
        }
        recordValue(name, amount.doubleValue(), tags);
    }

    public void recordValue(String name, double value, String... tags) {
        DistributionSummary.builder(name)
                .tags(tags)
                .register(meterRegistry)
                .record(value);
    }

    public <T> T time(String timerName, Supplier<T> action, String... tags) {
        long startNanos = System.nanoTime();
        try {
            return action.get();
        } finally {
            recordDuration(timerName, System.nanoTime() - startNanos, tags);
        }
    }
}
