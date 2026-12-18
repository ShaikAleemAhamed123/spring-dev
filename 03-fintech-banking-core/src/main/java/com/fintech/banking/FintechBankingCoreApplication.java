package com.fintech.banking;

import com.fintech.banking.config.BankingProperties;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.EnableConfigurationProperties;

@SpringBootApplication
@EnableConfigurationProperties(BankingProperties.class)
public class FintechBankingCoreApplication {

    public static void main(String[] args) {
        SpringApplication.run(FintechBankingCoreApplication.class, args);
    }
}
