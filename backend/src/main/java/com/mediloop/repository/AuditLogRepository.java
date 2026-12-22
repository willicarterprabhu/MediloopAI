package com.mediloop.repository;

import com.mediloop.model.AuditLog;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface AuditLogRepository extends JpaRepository<AuditLog, Long> {
    List<AuditLog> findAllByOrderByTimestampDesc();
    List<AuditLog> findTop5ByOrderByTimestampDesc();
    List<AuditLog> findByActorRoleOrderByTimestampDesc(String actorRole);
    List<AuditLog> findByActionOrderByTimestampDesc(String action);
}
