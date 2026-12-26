package com.cloudpilot.backend.tasks;

import com.cloudpilot.backend.exception.ProjectNotFoundException;
import com.cloudpilot.backend.exception.TaskNotFoundException;
import com.cloudpilot.backend.projects.Project;
import com.cloudpilot.backend.projects.ProjectRepository;
import com.cloudpilot.backend.tenants.TenantMembership;
import com.cloudpilot.backend.tenants.TenantMembershipRepository;
import com.cloudpilot.backend.users.User;
import org.springframework.http.HttpStatus;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.stereotype.Service;
import org.springframework.web.server.ResponseStatusException;

import java.util.List;
import java.util.Objects;

@Service
public class TaskService {

    private final TaskRepository taskRepository;
    private final ProjectRepository projectRepository;
    private final TenantMembershipRepository membershipRepository;

    public TaskService(
            TaskRepository taskRepository,
            ProjectRepository projectRepository,
            TenantMembershipRepository membershipRepository) {

        this.taskRepository = taskRepository;
        this.projectRepository = projectRepository;
        this.membershipRepository = membershipRepository;
    }

        @PreAuthorize("hasAuthority('TASK_CREATE')")
        public TaskResponse createTask(
            Long projectId,
            CreateTaskRequest request,
            User currentUser,
            Long tenantId) {

        Project project = projectRepository
                .findByIdAndTenant_Id(projectId, tenantId)
                .orElseThrow(() ->
                        new ProjectNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        String priority =
                request.priority() == null ||
                request.priority().isBlank()
                        ? "MEDIUM"
                        : request.priority().trim().toUpperCase();

        Task task = Task.builder()
                .tenant(project.getTenant())
                .project(project)
                .title(request.title().trim())
                .description(request.description())
                .status("TODO")
                .priority(priority)
                .assignedTo(findAssignee(request.assignedTo(), tenantId))
                .createdBy(currentUser)
                .dueDate(request.dueDate())
                .build();

        Task savedTask = taskRepository.save(task);

        return TaskResponse.from(savedTask);
    }

        /** Everything in one answer, instead of one request for every project. */
        @PreAuthorize("hasAuthority('TASK_READ')")
        public List<TaskResponse> getAllTasks(Long tenantId) {
            return taskRepository
                    .findAllByTenant_IdOrderById(tenantId)
                    .stream()
                    .map(TaskResponse::from)
                    .toList();
        }

        @PreAuthorize("hasAuthority('TASK_READ')")
        public List<TaskResponse> getTasksByProject(
            Long projectId,
            Long tenantId) {

        projectRepository
                .findByIdAndTenant_Id(projectId, tenantId)
                .orElseThrow(() ->
                        new ProjectNotFoundException(
                                "Project not found with id: " + projectId
                        )
                );

        return taskRepository
                .findAllByProject_IdAndTenant_IdOrderById(projectId, tenantId)
                .stream()
                .map(TaskResponse::from)
                .toList();
    }

        @PreAuthorize("hasAuthority('TASK_READ')")
        public TaskResponse getTaskById(
            Long id,
            Long tenantId) {

        Task task = findTaskForTenant(id, tenantId);

        return TaskResponse.from(task);
    }

        @PreAuthorize("hasAuthority('TASK_UPDATE')")
        public TaskResponse updateTask(
            Long id,
            UpdateTaskRequest request,
            Long tenantId) {

        Task task = findTaskForTenant(id, tenantId);

        task.setTitle(request.title().trim());
        task.setDescription(request.description());
        task.setStatus(request.status().trim().toUpperCase());

        if (request.priority() != null &&
                !request.priority().isBlank()) {

            task.setPriority(
                    request.priority().trim().toUpperCase()
            );
        }

        task.setDueDate(request.dueDate());

        // Someone who has left keeps the tasks they finished, so only a new name is checked.
        Long assignedTo = task.getAssignedTo() == null
                ? null
                : task.getAssignedTo().getId();

        if (!Objects.equals(request.assignedTo(), assignedTo)) {
            task.setAssignedTo(findAssignee(request.assignedTo(), tenantId));
        }

        Task updatedTask = taskRepository.save(task);

        return TaskResponse.from(updatedTask);
    }

        @PreAuthorize("hasAuthority('TASK_DELETE')")
        public void deleteTask(
            Long id,
            Long tenantId) {

        Task task = findTaskForTenant(id, tenantId);

        taskRepository.delete(task);
    }

    private User findAssignee(Long userId, Long tenantId) {

        if (userId == null) {
            return null;
        }

        return membershipRepository
                .findByUserIdAndTenantIdAndStatus(userId, tenantId, "ACTIVE")
                .map(TenantMembership::getUser)
                .orElseThrow(() -> new ResponseStatusException(
                        HttpStatus.BAD_REQUEST,
                        "A task can only go to someone in your team"
                ));
    }

    private Task findTaskForTenant(
            Long taskId,
            Long tenantId) {

        return taskRepository
                .findByIdAndTenant_Id(taskId, tenantId)
                .orElseThrow(() ->
                        new TaskNotFoundException(
                                "Task not found with id: " + taskId
                        )
                );
    }
}
