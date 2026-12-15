package com.fintech.sde2;

import com.fintech.sde2.domain.Wallet;
import com.fintech.sde2.repository.WalletRepository;
import com.fintech.sde2.service.TransferService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.orm.ObjectOptimisticLockingFailureException;
import org.springframework.test.context.ActiveProfiles;

import java.math.BigDecimal;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.*;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

@SpringBootTest
@ActiveProfiles("no-auth")
class WalletLockingConcurrencyTest {

    @Autowired
    private WalletRepository walletRepository;

    @Autowired
    private TransferService transferService;

    @Test
    void optimisticLockRejectsStaleVersionUpdate() {
        Wallet staleCopy = walletRepository.findById(3L).orElseThrow();

        // Concurrent request updates wallet 3 and increments @Version
        transferService.updateDailyLimitOptimistic(3L, new BigDecimal("6500.0000"));

        // Saving the stale copy with old @Version must fail with ObjectOptimisticLockingFailureException
        staleCopy.updateDailyLimit(new BigDecimal("7000.0000"));
        assertThatThrownBy(() -> walletRepository.saveAndFlush(staleCopy))
                .isInstanceOf(ObjectOptimisticLockingFailureException.class);
    }

    @Test
    void pessimisticOrderedLockingPreventsDeadlocksAndConservesTotalFunds() throws Exception {
        BigDecimal initialTotal = totalBalance(1L, 2L);

        int threads = 10;
        ExecutorService pool = Executors.newFixedThreadPool(threads);
        CountDownLatch startGate = new CountDownLatch(1);
        List<Future<?>> futures = new ArrayList<>();

        for (int i = 0; i < threads; i++) {
            final int idx = i;
            futures.add(pool.submit(() -> {
                startGate.await();
                Long from = (idx % 2 == 0) ? 1L : 2L;
                Long to = (idx % 2 == 0) ? 2L : 1L;
                transferService.transferPessimistic(from, to, new BigDecimal("15.0000"), "CONC-" + idx);
                return null;
            }));
        }

        startGate.countDown();
        for (Future<?> f : futures) {
            f.get(10, TimeUnit.SECONDS);
        }
        pool.shutdown();

        assertThat(totalBalance(1L, 2L)).isEqualByComparingTo(initialTotal);
    }

    private BigDecimal totalBalance(Long id1, Long id2) {
        BigDecimal b1 = walletRepository.findById(id1).orElseThrow().getBalance();
        BigDecimal b2 = walletRepository.findById(id2).orElseThrow().getBalance();
        return b1.add(b2);
    }
}
