package com.fintech.junior.service;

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

    ExpenseService(ExpenseRepository expenseRepository, AccountRepository accountRepository) {
        this.expenseRepository = expenseRepository;
        this.accountRepository = accountRepository;
    }

    public List<Expense> getAllExpenses(String category) {
        if (category != null && !category.isBlank()) {
            return expenseRepository.findByCategoryIgnoreCase(category);
        }
        return expenseRepository.findAll();
    }

    public Expense recordExpense(@NonNull Long accountId, String title, String category, BigDecimal amount) {
        Account account = accountRepository.findById(accountId)
                .orElseThrow(() -> new RuntimeException("Account not found: " + accountId));

        if (account.getBalance().compareTo(amount) < 0) {
            throw new RuntimeException("Insufficient balance in account " + accountId);
        }

        account.setBalance(account.getBalance().subtract(amount));
        accountRepository.save(account);

        Expense expense = new Expense(title, category, amount, account);
        return expenseRepository.save(expense);
    }

    public void deleteExpense(@NonNull Long id) {
        expenseRepository.deleteById(id);
    }
}
