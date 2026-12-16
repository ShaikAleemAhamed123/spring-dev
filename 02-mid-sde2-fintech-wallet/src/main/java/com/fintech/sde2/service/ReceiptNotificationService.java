package com.fintech.sde2.service;

import com.fintech.common.observability.metrics.MetricsRecorder;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.scheduling.annotation.Async;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.concurrent.CompletableFuture;

@Service
public class ReceiptNotificationService {

    private static final Logger log = LoggerFactory.getLogger(ReceiptNotificationService.class);
    private final MetricsRecorder metrics;

    public ReceiptNotificationService(MetricsRecorder metrics) {
        this.metrics = metrics;
    }

    /**
     * Runs on the bounded 'notificationExecutor' pool AFTER the DB transaction has committed
     * and released its HikariCP connection back to the pool.
     */
    @Async("notificationExecutor")
    public CompletableFuture<String> sendTransferReceipt(String referenceId, Long fromId, Long toId, BigDecimal amount) {
        String threadName = Thread.currentThread().getName();
        log.info("Dispatching receipt on thread={} ref={} from={} to={} amount={}",
                threadName, referenceId, fromId, toId, amount);
        metrics.increment("fintech.wallet.notifications", "outcome", "dispatched");
        return CompletableFuture.completedFuture("dispatched:" + referenceId + "@" + threadName);
    }
}
