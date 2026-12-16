package com.fintech.common.observability.metrics;

import io.micrometer.core.instrument.Counter;
import io.micrometer.core.instrument.DistributionSummary;
import io.micrometer.core.instrument.MeterRegistry;
import io.micrometer.core.instrument.Timer;

import java.math.BigDecimal;
import java.time.Duration;
import java.util.Objects;
import java.util.concurrent.TimeUnit;
import java.util.function.Supplier;

/**
 * Generic Micrometer helper providing uniform counter, timer, and summary recording across services.
 */
public class MetricsRecorder {

    private final MeterRegistry meterRegistry;

    public MetricsRecorder(MeterRegistry meterRegistry) {
        this.meterRegistry = Objects.requireNonNull(meterRegistry, "meterRegistry must not be null");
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

    public void recordDuration(String name, Duration duration, String... tags) {
        if (duration == null) {
            return;
        }
        Timer.builder(name)
                .tags(tags)
                .register(meterRegistry)
                .record(duration);
    }

    public void recordValue(String name, double value, String... tags) {
        DistributionSummary.builder(name)
                .tags(tags)
                .register(meterRegistry)
                .record(value);
    }

    public void recordValue(String name, BigDecimal value, String... tags) {
        if (value == null) {
            return;
        }
        recordValue(name, value.doubleValue(), tags);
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
