package com.mediloop.repository;

import com.mediloop.model.Prescription;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface PrescriptionRepository extends JpaRepository<Prescription, String> {
    List<Prescription> findByUserIdOrderByCreatedAtDesc(String userId);
    List<Prescription> findByStatusOrderByCreatedAtDesc(String status);
    long countByStatus(String status);
}
