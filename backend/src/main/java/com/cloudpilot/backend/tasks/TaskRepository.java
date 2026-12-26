package com.cloudpilot.backend.tasks;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface TaskRepository
        extends JpaRepository<Task, Long> {

    @EntityGraph(attributePaths = {"createdBy", "assignedTo"})
    List<Task> findAllByTenant_IdOrderById(Long tenantId);

    @EntityGraph(attributePaths = {"createdBy", "assignedTo"})
    List<Task> findAllByProject_IdAndTenant_IdOrderById(
            Long projectId,
            Long tenantId
    );

    Optional<Task> findByIdAndTenant_Id(
            Long id,
            Long tenantId
    );

    boolean existsByProjectId(Long projectId);

    @Modifying
    @Query("delete from Task t where t.project.id = :projectId and t.tenant.id = :tenantId")
    void deleteAllInProject(
            @Param("projectId") Long projectId,
            @Param("tenantId") Long tenantId
    );

    /** Open tasks of someone who left go back to nobody. Finished ones keep the name. */
    @Modifying
    @Query("""
            update Task t set t.assignedTo = null
            where t.tenant.id = :tenantId and t.assignedTo.id = :userId and t.status <> 'DONE'
            """)
    void releaseOpenTasks(
            @Param("tenantId") Long tenantId,
            @Param("userId") Long userId
    );
}
