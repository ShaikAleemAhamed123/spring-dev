package com.fintech.junior;

import com.fintech.junior.entity.Account;
import com.fintech.junior.entity.Expense;
import com.fintech.junior.repository.AccountRepository;
import com.fintech.junior.repository.ExpenseRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;

@Component
public class DataInitializer implements CommandLineRunner {

    private final AccountRepository accountRepository;

    private final ExpenseRepository expenseRepository;

    DataInitializer(AccountRepository accountRepository, ExpenseRepository expenseRepository) {
        this.accountRepository = accountRepository;
        this.expenseRepository = expenseRepository;
    }

    @Override
    public void run(String... args) {
        if (accountRepository.count() > 0) {
            return;
        }
        Account checking = accountRepository.save(new Account("Alice", "CHECKING", new BigDecimal("2500.00")));
        Account savings = accountRepository.save(new Account("Bob", "SAVINGS", new BigDecimal("8000.00")));

        expenseRepository.save(new Expense("Cloud Hosting", "INFRASTRUCTURE", new BigDecimal("120.50"), checking));
        expenseRepository.save(new Expense("Office Coffee", "FOOD", new BigDecimal("18.75"), checking));
        expenseRepository.save(new Expense("Annual Tax Software", "FINANCE", new BigDecimal("299.00"), savings));
    }
}
