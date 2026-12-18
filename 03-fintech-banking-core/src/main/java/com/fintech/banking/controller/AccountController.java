package com.fintech.banking.controller;

import com.fintech.banking.dto.AccountOpenResponse;
import com.fintech.banking.dto.AccountResponse;
import com.fintech.banking.dto.LedgerEntryResponse;
import com.fintech.banking.dto.OpenAccountRequest;
import com.fintech.banking.dto.TransactionRequest;
import com.fintech.banking.dto.TransactionResponse;
import com.fintech.banking.dto.UpdateNicknameRequest;
import com.fintech.banking.security.CurrentPrincipalResolver;
import com.fintech.banking.service.AccountService;
import com.fintech.banking.service.NotificationService;
import com.fintech.banking.service.TransferService;
import com.fintech.common.observability.metrics.MetricsRecorder;
import jakarta.validation.Valid;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PatchMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.ResponseStatus;
import org.springframework.web.bind.annotation.RestController;

import java.util.List;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final CurrentPrincipalResolver principalResolver;
    private final AccountService accountService;
    private final TransferService transferService;
    private final NotificationService notificationService;
    private final MetricsRecorder metrics;

    public AccountController(
            CurrentPrincipalResolver principalResolver,
            AccountService accountService,
            TransferService transferService,
            NotificationService notificationService,
            MetricsRecorder metrics
    ) {
        this.principalResolver = principalResolver;
        this.accountService = accountService;
        this.transferService = transferService;
        this.notificationService = notificationService;
        this.metrics = metrics;
    }

    @GetMapping
    public List<AccountResponse> listAccounts() {
        return accountService.listAccounts(principalResolver.resolve()).stream()
                .map(AccountResponse::from)
                .toList();
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public AccountOpenResponse openAccount(@Valid @RequestBody OpenAccountRequest request) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            AccountService.OpenedAccountResult result = accountService.openAccount(
                    principalResolver.resolve(),
                    new AccountService.OpenAccountCommand(
                            request.type(),
                            request.currency(),
                            request.initialDeposit(),
                            request.nickname()
                    )
            );
            AccountResponse account = AccountResponse.from(result.account());
            boolean notificationQueued = notificationService.queueAccountOpened(
                    result.customerEmail(),
                    result.customerFullName(),
                    account.accountNumber(),
                    account.type(),
                    account.currency()
            );
            outcome = "success";
            return new AccountOpenResponse(account, notificationQueued);
        } finally {
            metrics.increment("fintech.banking.accounts.opened", "outcome", outcome);
            metrics.recordDuration(
                    "fintech.banking.account.open.duration",
                    System.nanoTime() - startNanos,
                    "outcome",
                    outcome
            );
        }
    }

    @GetMapping("/{id}")
    public AccountResponse getAccount(@PathVariable Long id) {
        return AccountResponse.from(accountService.getAccount(principalResolver.resolve(), id));
    }

    @PatchMapping("/{id}")
    public AccountResponse updateNickname(
            @PathVariable Long id,
            @Valid @RequestBody UpdateNicknameRequest request
    ) {
        return AccountResponse.from(accountService.updateNickname(
                principalResolver.resolve(),
                id,
                request.nickname()
        ));
    }

    @GetMapping("/{id}/transactions")
    public List<LedgerEntryResponse> listTransactions(@PathVariable Long id) {
        return accountService.listTransactions(principalResolver.resolve(), id);
    }

    @PostMapping("/{id}/deposits")
    public ResponseEntity<TransactionResponse> deposit(
            @PathVariable Long id,
            @Valid @RequestBody TransactionRequest request
    ) {
        return executeAccountMutation(
                id,
                request,
                true,
                "fintech.banking.deposits",
                "fintech.banking.deposit.duration"
        );
    }

    @PostMapping("/{id}/withdrawals")
    public ResponseEntity<TransactionResponse> withdraw(
            @PathVariable Long id,
            @Valid @RequestBody TransactionRequest request
    ) {
        return executeAccountMutation(
                id,
                request,
                false,
                "fintech.banking.withdrawals",
                "fintech.banking.withdrawal.duration"
        );
    }

    private ResponseEntity<TransactionResponse> executeAccountMutation(
            Long accountId,
            TransactionRequest request,
            boolean deposit,
            String counterName,
            String timerName
    ) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            TransferService.TransactionOutcome result = deposit
                    ? transferService.deposit(
                            principalResolver.resolve(),
                            accountId,
                            request.amount(),
                            request.referenceId(),
                            request.description()
                    )
                    : transferService.withdraw(
                            principalResolver.resolve(),
                            accountId,
                            request.amount(),
                            request.referenceId(),
                            request.description()
                    );
            boolean notificationQueued = deposit
                    ? notificationService.queueDeposit(result)
                    : notificationService.queueWithdrawal(result);
            outcome = result.replay() ? "replay" : "success";
            TransactionResponse body = new TransactionResponse(
                    result.receipt(),
                    result.replay(),
                    notificationQueued
            );
            return ResponseEntity.status(result.replay() ? HttpStatus.OK : HttpStatus.CREATED).body(body);
        } finally {
            metrics.increment(counterName, "outcome", outcome);
            metrics.recordDuration(timerName, System.nanoTime() - startNanos, "outcome", outcome);
        }
    }
}
