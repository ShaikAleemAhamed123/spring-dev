package com.fintech.junior.service;

import com.fintech.common.observability.metrics.MetricsRecorder;
import com.fintech.junior.entity.Account;
import com.fintech.junior.entity.Expense;
import com.fintech.junior.repository.AccountRepository;
import com.fintech.junior.repository.ExpenseRepository;
import org.springframework.lang.NonNull;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.util.List;

/**
 * Junior-level service demonstrating basic @Autowired field injection and JPA CRUD.
 *
 * Notice what is intentionally missing compared to SDE-2:
 * - No @Transactional boundary around debit + save (partial failure leaves data inconsistent).
 * - No @Version or PESSIMISTIC_WRITE lock (concurrent requests cause lost updates).
 * - No @ControllerAdvice (RuntimeException bubbles up as generic HTTP 500).
 */
@Service
public class ExpenseService {

    private final ExpenseRepository expenseRepository;
    private final AccountRepository accountRepository;
    private final MetricsRecorder metrics;

    ExpenseService(
            ExpenseRepository expenseRepository,
            AccountRepository accountRepository,
            MetricsRecorder metrics
    ) {
        this.expenseRepository = expenseRepository;
        this.accountRepository = accountRepository;
        this.metrics = metrics;
    }

    public List<Expense> getAllExpenses(String category) {
        boolean filtered = category != null && !category.isBlank();
        metrics.increment("fintech.expense.operations", "operation", "list", "outcome", "success");
        if (filtered) {
            return expenseRepository.findByCategoryIgnoreCase(category);
        }
        return expenseRepository.findAll();
    }

    public Expense recordExpense(@NonNull Long accountId, String title, String category, BigDecimal amount) {
        long startNanos = System.nanoTime();
        String outcome = "error";
        try {
            Account account = accountRepository.findById(accountId).orElse(null);
            if (account == null) {
                outcome = "account_not_found";
                throw new RuntimeException("Account not found: " + accountId);
            }

            if (account.getBalance().compareTo(amount) < 0) {
                outcome = "insufficient_balance";
                throw new RuntimeException("Insufficient balance in account " + accountId);
            }

            account.setBalance(account.getBalance().subtract(amount));
            accountRepository.save(account);

            Expense saved = expenseRepository.save(new Expense(title, category, amount, account));
            outcome = "success";
            metrics.recordValue("fintech.expense.recorded.amount", amount);
            return saved;
        } finally {
            metrics.increment("fintech.expense.operations", "operation", "record", "outcome", outcome);
            metrics.recordDuration("fintech.expense.operation.duration", System.nanoTime() - startNanos, "operation", "record");
        }
    }

    public void deleteExpense(@NonNull Long id) {
        expenseRepository.deleteById(id);
        metrics.increment("fintech.expense.operations", "operation", "delete", "outcome", "success");
    }
}
