FROM maven:3.9.9-eclipse-temurin-21 AS build
WORKDIR /workspace

COPY pom.xml .
COPY common/authentication-library/pom.xml common/authentication-library/pom.xml
COPY common/observability-library/pom.xml common/observability-library/pom.xml
COPY common/mail-library/pom.xml common/mail-library/pom.xml
COPY 01-junior-expense-tracker/pom.xml 01-junior-expense-tracker/pom.xml
COPY 02-mid-sde2-fintech-wallet/pom.xml 02-mid-sde2-fintech-wallet/pom.xml
COPY 03-fintech-banking-core/pom.xml 03-fintech-banking-core/pom.xml

COPY common/authentication-library/src common/authentication-library/src
COPY common/observability-library/src common/observability-library/src
COPY common/mail-library/src common/mail-library/src
COPY 02-mid-sde2-fintech-wallet/src 02-mid-sde2-fintech-wallet/src

RUN mvn -B -pl 02-mid-sde2-fintech-wallet -am package -DskipTests

FROM eclipse-temurin:21-jre-alpine
RUN addgroup -S app && adduser -S app -G app
WORKDIR /app
COPY --from=build /workspace/02-mid-sde2-fintech-wallet/target/mid-sde2-fintech-wallet-1.0.0.jar app.jar
USER app
EXPOSE 8082
ENTRYPOINT ["java", "-jar", "/app/app.jar"]
