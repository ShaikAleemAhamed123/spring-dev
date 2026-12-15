package com.fintech.junior.controller;

import com.fintech.junior.entity.Expense;
import com.fintech.junior.service.ExpenseService;
import org.springframework.http.HttpStatus;
import org.springframework.web.bind.annotation.*;

import java.math.BigDecimal;
import java.util.List;

@RestController
@RequestMapping("/api/expenses")
public class ExpenseController {

    private final ExpenseService expenseService;

    public record CreateExpenseRequest(Long accountId, String title, String category, BigDecimal amount) {
    }

    ExpenseController(ExpenseService expenseService) {
        this.expenseService = expenseService;
    }

    @GetMapping
    public List<Expense> listExpenses(@RequestParam(required = false) String category) {
        return expenseService.getAllExpenses(category);
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Expense createExpense(@RequestBody CreateExpenseRequest request) {
        return expenseService.recordExpense(
                request.accountId(),
                request.title(),
                request.category(),
                request.amount()
        );
    }

    @DeleteMapping("/{id}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void deleteExpense(@PathVariable Long id) {
        expenseService.deleteExpense(id);
    }
}
