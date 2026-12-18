package com.fintech.banking.controller;

import com.fintech.banking.dto.TransactionResponse;
import com.fintech.banking.dto.TransferRequest;
import com.fintech.banking.security.CurrentPrincipalResolver;
import com.fintech.banking.service.NotificationService;
import com.fintech.banking.service.TransferService;
import com.fintech.common.observability.metrics.MetricsRecorder;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/transfers")
public class TransferController {

    private final CurrentPrincipalResolver principalResolver;
    private final TransferService transferService;
    private final NotificationService notificationService;
    private final MetricsRecorder metrics;

    public TransferController(
            CurrentPrincipalResolver principalResolver,
            TransferService transferService,
            NotificationService notificationService,
            MetricsRecorder metrics
    ) {
        this.principalResolver = principalResolver;
        this.transferService = transferService;
        this.notificationService = notificationService;
        this.metrics = metrics;
    }

    @PostMapping
    public ResponseEntity<TransactionResponse> transfer(@Valid @RequestBody TransferRequest request) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            TransferService.TransactionOutcome result = transferService.transfer(
                    principalResolver.resolve(),
                    request.fromAccountId(),
                    request.toAccountNumber(),
                    request.amount(),
                    request.referenceId(),
                    request.description()
            );
            boolean notificationQueued = notificationService.queueTransfer(result);
            outcome = result.replay() ? "replay" : "success";
            if (!result.replay()) {
                metrics.recordValue("fintech.banking.transfer.amount", result.receipt().amount());
            }
            TransactionResponse body = new TransactionResponse(
                    result.receipt(),
                    result.replay(),
                    notificationQueued
            );
            return ResponseEntity.status(result.replay() ? HttpStatus.OK : HttpStatus.CREATED).body(body);
        } finally {
            metrics.increment("fintech.banking.transfers", "outcome", outcome);
            metrics.recordDuration(
                    "fintech.banking.transfer.duration",
                    System.nanoTime() - startNanos,
                    "outcome",
                    outcome
            );
        }
    }
}
