package com.cloudpilot.backend.tasks;

import com.cloudpilot.backend.users.User;

import java.time.LocalDateTime;

public record TaskResponse(

        Long id,
        Long projectId,
        String title,
        String description,
        String status,
        String priority,
        Long assignedTo,
        String assignedToName,
        Long createdBy,
        String createdByName,
        String createdByEmail,
        LocalDateTime dueDate,
        LocalDateTime createdAt,
        LocalDateTime updatedAt

) {

    public static TaskResponse from(Task task) {

        return new TaskResponse(
                task.getId(),
                task.getProject().getId(),
                task.getTitle(),
                task.getDescription(),
                task.getStatus(),
                task.getPriority(),

                task.getAssignedTo() == null
                        ? null
                        : task.getAssignedTo().getId(),
                nameOf(task.getAssignedTo()),

                task.getCreatedBy().getId(),
                nameOf(task.getCreatedBy()),
                task.getCreatedBy().getEmail(),
                task.getDueDate(),
                task.getCreatedAt(),
                task.getUpdatedAt()
        );
    }

    private static String nameOf(User user) {
        return user == null
                ? null
                : user.getFirstName() + " " + user.getLastName();
    }
}