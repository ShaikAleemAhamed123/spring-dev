package com.fintech.junior.controller;

import com.fintech.common.observability.metrics.MetricsRecorder;
import com.fintech.junior.entity.Account;
import com.fintech.junior.repository.AccountRepository;
import org.springframework.http.HttpStatus;
import org.springframework.lang.NonNull;
import org.springframework.web.bind.annotation.*;

import java.util.List;

@RestController
@RequestMapping("/api/accounts")
public class AccountController {

    private final AccountRepository accountRepository;
    private final MetricsRecorder metrics;

    AccountController(AccountRepository accountRepository, MetricsRecorder metrics) {
        this.accountRepository = accountRepository;
        this.metrics = metrics;
    }

    @GetMapping
    public List<Account> listAccounts() {
        return accountRepository.findAll();
    }

    @GetMapping("/{id}")
    public Account getAccount(@PathVariable @NonNull Long id) {
        return accountRepository.findById(id)
                .orElseThrow(() -> new RuntimeException("Account not found: " + id));
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Account createAccount(@RequestBody @NonNull Account account) {
        Account saved = accountRepository.save(account);
        metrics.increment("fintech.account.operations", "operation", "create", "outcome", "success");
        return saved;
    }

    @PutMapping("/{id}")
    public Account updateAccount(@PathVariable @NonNull Long id, @RequestBody Account updated) {
        Account existing = getAccount(id);
        existing.setOwnerName(updated.getOwnerName());
        existing.setAccountType(updated.getAccountType());
        existing.setBalance(updated.getBalance());
        Account saved = accountRepository.save(existing);
        metrics.increment("fintech.account.operations", "operation", "update", "outcome", "success");
        return saved;
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteAccount(@PathVariable @NonNull Long id) {
        accountRepository.deleteById(id);
        metrics.increment("fintech.account.operations", "operation", "delete", "outcome", "success");
    }
}
