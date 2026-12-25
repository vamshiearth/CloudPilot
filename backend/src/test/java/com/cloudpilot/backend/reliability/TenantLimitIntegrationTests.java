package com.cloudpilot.backend.reliability;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.CyclicBarrier;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** Real PostgreSQL and Redis, through the HTTP API. */
@SpringBootTest(
        webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT,
        properties = {"cloudpilot.rate-limit.burst=30", "cloudpilot.rate-limit.per-minute=60"}
)
class TenantLimitIntegrationTests {

    private static final int FREE_PLAN_PROJECTS = 3;

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    @Test
    void simultaneousRequestsCannotPassTheProjectLimit() throws Exception {
        int simultaneous = 10;
        ExecutorService pool = Executors.newFixedThreadPool(simultaneous);

        try {
            for (int round = 0; round < 5; round++) {
                ApiTestClient tenant = new ApiTestClient(port);
                CyclicBarrier start = new CyclicBarrier(simultaneous);
                List<Callable<Integer>> requests = new ArrayList<>();
                for (int i = 0; i < simultaneous; i++) {
                    String name = "Project " + i;
                    requests.add(() -> {
                        start.await();
                        return tenant.createProject(name).statusCode();
                    });
                }

                List<Integer> statuses = new ArrayList<>();
                for (Future<Integer> result : pool.invokeAll(requests)) {
                    statuses.add(result.get());
                }

                assertEquals(FREE_PLAN_PROJECTS, statuses.stream().filter(s -> s == 201).count(), statuses::toString);
                assertEquals(simultaneous - FREE_PLAN_PROJECTS,
                        statuses.stream().filter(s -> s == 409).count(), statuses::toString);
                assertEquals(FREE_PLAN_PROJECTS, jdbc.queryForObject(
                        "SELECT count(*) FROM projects WHERE tenant_id = ?", Integer.class, tenant.tenantId));
                // One event per saved project, none for the refused ones.
                assertEquals(FREE_PLAN_PROJECTS, jdbc.queryForObject(
                        "SELECT count(*) FROM outbox_events WHERE tenant_id = ?", Integer.class, tenant.tenantId));
            }
        } finally {
            pool.shutdownNow();
        }
    }

    @Test
    void busyTenantIsSlowedDownWithoutAffectingOthers() throws Exception {
        ApiTestClient busy = new ApiTestClient(port);
        ApiTestClient quiet = new ApiTestClient(port);

        int allowed = 0;
        var response = busy.get("/api/projects");
        while (response.statusCode() == 200 && allowed < 200) {
            allowed++;
            response = busy.get("/api/projects");
        }

        assertEquals(429, response.statusCode());
        assertTrue(allowed >= 30 && allowed < 60, "allowed " + allowed);
        assertTrue(response.body().contains("RATE_LIMIT_EXCEEDED"), response.body());
        long retryAfter = Long.parseLong(response.headers().firstValue("Retry-After").orElseThrow());
        assertEquals(1, retryAfter);

        assertEquals(200, quiet.get("/api/projects").statusCode());

        Thread.sleep(retryAfter * 1000 + 100);
        assertEquals(200, busy.get("/api/projects").statusCode());
    }

    @Test
    void metricsArePrivateAndReadinessIsPublic() throws Exception {
        ApiTestClient signedIn = new ApiTestClient(port);
        assertEquals(403, signedIn.get("/actuator/prometheus").statusCode());
        assertEquals(200, signedIn.get("/actuator/health/readiness").statusCode());
    }
}
