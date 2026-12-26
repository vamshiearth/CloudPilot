package com.cloudpilot.backend.reliability;

import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.jdbc.core.JdbcTemplate;

import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertTrue;

/** People who join, leave and come back, and the tasks they are given. Real PostgreSQL, through the HTTP API. */
@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
class TeamIntegrationTests {

    @LocalServerPort
    private int port;

    @Autowired
    private JdbcTemplate jdbc;

    private ApiTestClient owner;
    private ApiTestClient guest;

    @BeforeEach
    void signUpTwoCompanies() throws Exception {
        owner = new ApiTestClient(port);
        guest = new ApiTestClient(port);
    }

    @Test
    void someoneInTwoCompaniesCanSignInAndSwitch() throws Exception {
        long own = guest.tenantId;
        owner.bringIn(guest, "MEMBER");

        // Signing in used to fail with a 500 from here on.
        guest.signIn();
        assertEquals(owner.tenantId, guest.tenantId);
        assertEquals("MEMBER", guest.json("/api/auth/context").get("role").asString());
        assertEquals(2, guest.json("/api/auth/companies").size());

        guest.switchTo(own);
        assertEquals(own, guest.json("/api/tenants/current").get("id").asLong());
        assertEquals("OWNER", guest.json("/api/auth/context").get("role").asString());

        assertEquals(403, owner.send("POST", "/api/auth/company", Map.of("tenantId", own)).statusCode());
    }

    @Test
    void someoneWhoWasRemovedCanComeBack() throws Exception {
        owner.bringIn(guest, "MEMBER");
        assertEquals(204, owner.send("DELETE", "/api/tenants/current/members/" + membershipOf(guest), null).statusCode());
        assertEquals(1, owner.json("/api/tenants/current/members").size());

        owner.bringIn(guest, "ADMIN");

        assertEquals(2, owner.json("/api/tenants/current/members").size());
        guest.signIn();
        guest.switchTo(owner.tenantId);
        assertEquals("ADMIN", guest.json("/api/auth/context").get("role").asString());
    }

    @Test
    void anInvitationThatRanOutDoesNotBlockANewOne() throws Exception {
        Map<String, String> invitation = Map.of("email", guest.email, "role", "MEMBER");
        assertEquals(201, owner.send("POST", "/api/tenants/current/invitations", invitation).statusCode());
        assertEquals(409, owner.send("POST", "/api/tenants/current/invitations", invitation).statusCode());

        jdbc.update("UPDATE tenant_invitations SET expires_at = now() - interval '1 day' WHERE email = ?", guest.email);

        assertEquals(201, owner.send("POST", "/api/tenants/current/invitations", invitation).statusCode());
        assertEquals(1, owner.json("/api/tenants/current/invitations").size());
    }

    @Test
    void aLinkThatDoesNotWorkSaysWhy() throws Exception {
        var unknown = guest.get("/api/invitations/not-a-real-link");
        assertEquals(404, unknown.statusCode());
        assertTrue(unknown.body().contains("does not exist"), unknown.body());
    }

    @Test
    void tasksGoToPeopleInTheTeamOnly() throws Exception {
        long project = owner.create("/api/projects", Map.of("name", "Launch"));
        long task = owner.create("/api/projects/" + project + "/tasks", Map.of("title", "Write it"));

        assertEquals(400, owner.send("PUT", "/api/tasks/" + task, given(guest.userId, "TODO")).statusCode());

        owner.bringIn(guest, "MEMBER");
        assertEquals(200, owner.send("PUT", "/api/tasks/" + task, given(guest.userId, "TODO")).statusCode());
        assertEquals("Test Owner", owner.json("/api/tasks/" + task).get("assignedToName").asString());

        long finished = owner.create("/api/projects/" + project + "/tasks",
                Map.of("title", "Plan it", "assignedTo", guest.userId));
        assertEquals(200, owner.send("PUT", "/api/tasks/" + finished, given(guest.userId, "DONE")).statusCode());

        assertEquals(204, owner.send("DELETE", "/api/tenants/current/members/" + membershipOf(guest), null).statusCode());

        assertTrue(owner.json("/api/tasks/" + task).get("assignedTo").isNull());
        assertEquals(guest.userId, owner.json("/api/tasks/" + finished).get("assignedTo").asLong());
        // A finished task can still be changed after its person has left.
        assertEquals(200, owner.send("PUT", "/api/tasks/" + finished, given(guest.userId, "DONE")).statusCode());
    }

    @Test
    void costsAreForPeopleWhoSeeThePlan() throws Exception {
        owner.bringIn(guest, "MEMBER");
        guest.signIn();

        for (String part : new String[]{"summary", "daily", "services", "insights", "anomaly", "budget"}) {
            assertEquals(200, owner.get("/api/costs/" + part).statusCode(), part);
            assertEquals(403, guest.get("/api/costs/" + part).statusCode(), part);
        }
    }

    @Test
    void allTasksComeInOneAnswerAndOnlyTheirOwn() throws Exception {
        long first = owner.create("/api/projects", Map.of("name", "First"));
        long second = owner.create("/api/projects", Map.of("name", "Second"));
        owner.create("/api/projects/" + first + "/tasks", Map.of("title", "One"));
        owner.create("/api/projects/" + second + "/tasks", Map.of("title", "Two"));

        assertEquals(2, owner.json("/api/tasks").size());
        assertEquals(0, guest.json("/api/tasks").size());
    }

    @Test
    void aProjectIsDeletedWithItsTasksOnlyWhenAsked() throws Exception {
        long project = owner.create("/api/projects", Map.of("name", "Old"));
        owner.create("/api/projects/" + project + "/tasks", Map.of("title", "Left over"));

        assertEquals(409, owner.send("DELETE", "/api/projects/" + project, null).statusCode());
        assertEquals(404, guest.send("DELETE", "/api/projects/" + project + "?withTasks=true", null).statusCode());
        assertEquals(1, owner.json("/api/tasks").size());

        assertEquals(204, owner.send("DELETE", "/api/projects/" + project + "?withTasks=true", null).statusCode());
        assertEquals(0, owner.json("/api/projects").size());
        assertEquals(0, owner.json("/api/tasks").size());
    }

    private long membershipOf(ApiTestClient person) throws Exception {
        for (var member : owner.json("/api/tenants/current/members")) {
            if (member.get("userId").asLong() == person.userId) {
                return member.get("membershipId").asLong();
            }
        }
        throw new AssertionError("Not in the team");
    }

    private static Map<String, Object> given(long userId, String status) {
        Map<String, Object> task = new HashMap<>();
        task.put("title", "Changed");
        task.put("status", status);
        task.put("assignedTo", userId);
        return task;
    }
}
