# The backend for the free version on Render. Build from the repository root:
#   docker build -f cloudflare/render/Dockerfile .

FROM eclipse-temurin:21-jdk-alpine AS build
WORKDIR /app
COPY backend/.mvn/ .mvn/
COPY backend/mvnw backend/pom.xml ./
RUN chmod +x mvnw && ./mvnw -q dependency:go-offline
COPY backend/src/ src/
RUN ./mvnw -q package -DskipTests

FROM eclipse-temurin:21-jre-alpine
RUN apk add --no-cache bash postgresql-client redis
WORKDIR /app
COPY --from=build /app/target/*.jar app.jar

# Start once without a database and save the classes it loads. A free service has a tenth of a
# processor, and every later start is much faster with them.
RUN java -Djarmode=tools -jar app.jar extract --destination run && rm app.jar
WORKDIR /app/run
RUN java -Xmx180m -Xss512k -XX:+UseSerialGC -XX:TieredStopAtLevel=1 \
  -XX:ArchiveClassesAtExit=app.jsa -Dspring.context.exit=onRefresh \
  -Dspring.jpa.hibernate.ddl-auto=none \
  -Dspring.jpa.database-platform=org.hibernate.dialect.PostgreSQLDialect \
  -Dspring.jpa.properties.hibernate.boot.allow_jdbc_metadata_access=false \
  -Dspring.kafka.admin.auto-create=false \
  -Djwt.secret="$(head -c 48 /dev/urandom | base64)" \
  -jar app.jar && test -s app.jsa

# Same layout as the repository, so the scripts find each other
COPY cloudflare/db/ /setup/cloudflare/db/
COPY cloudflare/render/start.sh /setup/cloudflare/render/start.sh
ENV SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=3 SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=1
# There is no Kafka here. Events wait in the outbox table, and the Activity page stays empty.
# The dev profile only adds sample cost data.
ENV SPRING_PROFILES_ACTIVE=dev SPRING_KAFKA_ADMIN_AUTO_CREATE=false SPRING_KAFKA_LISTENER_AUTO_STARTUP=false \
    OUTBOX_INTERVAL_MS=60000
CMD ["/setup/cloudflare/render/start.sh"]
