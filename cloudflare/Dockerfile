# The Core Backend image, plus Redis and the settings for Cloudflare.
# Build the base first: docker build -t cloudpilot-core:cloudflare ../backend
FROM cloudpilot-core:cloudflare

# Redis only holds a cache and rate limits, and there is one instance, so it can live next to Core
RUN apk add --no-cache redis

# There is no Kafka here. Events wait in the outbox table, and the Activity page stays empty.
# The dev profile only adds sample cost data.
ENV SERVER_PORT=8081 \
    SPRING_PROFILES_ACTIVE=dev \
    SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=3 \
    SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE=1 \
    SPRING_KAFKA_ADMIN_AUTO_CREATE=false \
    SPRING_KAFKA_LISTENER_AUTO_STARTUP=false \
    OUTBOX_INTERVAL_MS=60000 \
    JDK_JAVA_OPTIONS="-XX:MaxRAMPercentage=50 -XX:+UseSerialGC -XX:TieredStopAtLevel=1 -Dspring.jpa.properties.hibernate.default_schema=cloudpilot"

COPY start.sh /start.sh
ENTRYPOINT ["sh", "/start.sh"]
