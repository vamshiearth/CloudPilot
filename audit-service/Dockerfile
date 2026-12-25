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

ENTRYPOINT ["java", "-jar", "app.jar"]