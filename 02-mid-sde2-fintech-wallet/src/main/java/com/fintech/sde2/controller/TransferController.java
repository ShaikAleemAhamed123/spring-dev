package com.fintech.sde2.controller;

import com.fintech.common.observability.metrics.MetricsRecorder;
import com.fintech.sde2.service.ReceiptNotificationService;
import com.fintech.sde2.service.TransferService;
import jakarta.validation.Valid;
import jakarta.validation.constraints.DecimalMin;
import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.NotNull;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.Map;

@RestController
@RequestMapping("/api/transfers")
public class TransferController {

    private final TransferService transferService;
    private final ReceiptNotificationService receiptNotificationService;
    private final MetricsRecorder metrics;

    public TransferController(
            TransferService transferService,
            ReceiptNotificationService receiptNotificationService,
            MetricsRecorder metrics
    ) {
        this.transferService = transferService;
        this.receiptNotificationService = receiptNotificationService;
        this.metrics = metrics;
    }

    public record TransferRequest(
            @NotNull Long fromWalletId,
            @NotNull Long toWalletId,
            @NotNull @DecimalMin("0.01") BigDecimal amount,
            @NotBlank String referenceId
    ) {
    }

    public record TransferApiResponse(
            TransferService.TransferReceipt receipt,
            boolean asyncNotificationDispatched
    ) {
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public TransferApiResponse executeTransfer(@Valid @RequestBody TransferRequest request) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            // 1. DB transaction executes & releases HikariCP connection on return
            TransferService.TransferReceipt receipt = transferService.transferPessimistic(
                    request.fromWalletId(),
                    request.toWalletId(),
                    request.amount(),
                    request.referenceId()
            );

            // 2. Slow downstream webhook/receipt runs asynchronously on bounded thread pool
            receiptNotificationService.sendTransferReceipt(
                    receipt.referenceId(),
                    receipt.fromWalletId(),
                    receipt.toWalletId(),
                    receipt.amount()
            );

            outcome = "success";
            metrics.recordValue("fintech.wallet.transfer.amount", receipt.amount());
            return new TransferApiResponse(receipt, true);
        } finally {
            metrics.increment("fintech.wallet.transfers", "outcome", outcome);
            metrics.recordDuration("fintech.wallet.transfer.duration", System.nanoTime() - startNanos, "outcome", outcome);
        }
    }

    @PostMapping("/pitfall-demo")
    public Map<String, Object> pitfallDemo(@RequestParam(defaultValue = "REF-PITFALL-1") String referenceId) {
        try {
            transferService.demonstrateSelfInvocationPitfallAndFail(referenceId);
        } catch (IllegalStateException ignored) {
            // expected rollback
        }
        return Map.of(
                "referenceId", referenceId,
                "note", "Self-invocation bypassed AOP proxy so REQUIRES_NEW rolled back with outer tx"
        );
    }
}
