# ==============================
# Stage 1: Build Audit Service
# ==============================
FROM eclipse-temurin:21-jdk-alpine AS build

WORKDIR /app

COPY .mvn/ .mvn/
COPY mvnw pom.xml ./

RUN chmod +x mvnw

RUN ./mvnw dependency:go-offline

COPY src/ src/

# CI runs the tests. They need PostgreSQL, which is not here.
RUN ./mvnw clean package -DskipTests

# ==================================================
# OpenTelemetry Java Agent
# ==================================================
FROM alpine:3.22 AS otel-agent

ARG OTEL_JAVA_AGENT_VERSION=2.31.1

RUN apk add --no-cache curl \
	&& curl -fsSL \
	   "https://github.com/open-telemetry/opentelemetry-java-instrumentation/releases/download/v${OTEL_JAVA_AGENT_VERSION}/opentelemetry-javaagent.jar" \
	   -o /opentelemetry-javaagent.jar

# ==============================
# Stage 2: Runtime
# ==============================
FROM eclipse-temurin:21-jre-alpine

RUN apk update \
	&& apk add --no-cache curl \
	&& apk upgrade --no-cache \
	&& rm -rf /var/cache/apk/*

WORKDIR /app

COPY --from=build /app/target/*.jar app.jar
COPY --from=otel-agent /opentelemetry-javaagent.jar /otel/opentelemetry-javaagent.jar

EXPOSE 8082

# Start the application once without a database, Redis or Kafka, and save the classes it loads.
# Every later start reads them from app.jsa, which matters most on a small processor.
RUN java -Djarmode=tools -jar app.jar extract --destination run && rm app.jar
WORKDIR /app/run
RUN java -XX:ArchiveClassesAtExit=app.jsa \
	-Dspring.context.exit=onRefresh \
	-Dspring.jpa.hibernate.ddl-auto=none \
	-Dspring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect \
	-Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
	-Dspring.kafka.admin.auto-create=false \
	-DAUDIT_DB_PASSWORD=unused \
	-jar app.jar && test -s app.jsa

ENTRYPOINT ["java", "-XX:SharedArchiveFile=app.jsa", "-jar", "app.jar"]