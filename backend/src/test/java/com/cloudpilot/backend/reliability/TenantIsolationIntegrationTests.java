package com.cloudpilot.backend.reliability;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;

import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotEquals;

/** Two organizations in one database. One signs in and tries to reach what the other owns. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TenantIsolationIntegrationTests {

    @LocalServerPort
    private int port;

    private ApiTestClient owner;
    private ApiTestClient outsider;

    @BeforeEach
    void signUpTwoOrganizations() throws Exception {
        owner = new ApiTestClient(port);
        outsider = new ApiTestClient(port);
        assertNotEquals(owner.tenantId, outsider.tenantId);
    }

    @Test
    void anotherOrganizationsProjectsAndTasksCannotBeReadOrChanged() throws Exception {
        long project = owner.create("/api/projects", Map.of("name", "Private", "description", "Test"));
        long task = owner.create("/api/projects/" + project + "/tasks", Map.of("title", "Private task"));
        Map<String, String> projectChange = Map.of("name", "Changed", "description", "Changed", "status", "ACTIVE");
        Map<String, String> taskChange = Map.of("title", "Changed", "status", "DONE");

        assertEquals(0, outsider.json("/api/projects").size());
        assertEquals(404, outsider.get("/api/projects/" + project).statusCode());
        assertEquals(404, outsider.send("PUT", "/api/projects/" + project, projectChange).statusCode());
        assertEquals(404, outsider.send("DELETE", "/api/projects/" + project, null).statusCode());
        assertEquals(404, outsider.get("/api/projects/" + project + "/tasks").statusCode());
        assertEquals(404, outsider.send("POST", "/api/projects/" + project + "/tasks",
                Map.of("title", "Added")).statusCode());
        assertEquals(404, outsider.get("/api/tasks/" + task).statusCode());
        assertEquals(404, outsider.send("PUT", "/api/tasks/" + task, taskChange).statusCode());
        assertEquals(404, outsider.send("DELETE", "/api/tasks/" + task, null).statusCode());

        // The same requests work for the owner, so the refusals above are about who is asking.
        assertEquals("Private", owner.json("/api/projects/" + project).get("name").asString());
        assertEquals("Private task", owner.json("/api/tasks/" + task).get("title").asString());
        assertEquals(1, owner.json("/api/projects/" + project + "/tasks").size());
        assertEquals(200, owner.send("PUT", "/api/projects/" + project, projectChange).statusCode());
        assertEquals(200, owner.send("PUT", "/api/tasks/" + task, taskChange).statusCode());
    }

    @Test
    void anotherOrganizationsMembersCannotBeSeenOrRemoved() throws Exception {
        long member = owner.json("/api/tenants/current/members").get(0).get("membershipId").asLong();

        var visible = outsider.json("/api/tenants/current/members");
        assertEquals(1, visible.size());
        assertNotEquals(member, visible.get(0).get("membershipId").asLong());
        assertEquals(4, outsider.send("DELETE", "/api/tenants/current/members/" + member, null).statusCode() / 100);
        assertEquals(1, owner.json("/api/tenants/current/members").size());
    }

    @Test
    void planChangesStayInsideTheOrganization() throws Exception {
        String before = owner.usage().toString();

        assertEquals(200, outsider.send("PUT", "/api/tenants/current/subscription/plan",
                Map.of("plan", "PRO")).statusCode());

        assertEquals(before, owner.usage().toString());
    }

    @Test
    void namingAnotherOrganizationInTheRequestChangesNothing() throws Exception {
        outsider.create("/api/projects?tenantId=" + owner.tenantId,
                Map.of("name", "Sneaky", "description", "Test", "tenantId", owner.tenantId));

        assertEquals(0, owner.json("/api/projects").size());
        assertEquals(1, outsider.json("/api/projects").size());
    }
}
