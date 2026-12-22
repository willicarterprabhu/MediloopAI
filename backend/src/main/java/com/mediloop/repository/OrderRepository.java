package com.mediloop.repository;

import com.mediloop.model.Order;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface OrderRepository extends JpaRepository<Order, String> {
    List<Order> findByUserIdOrderByCreatedAtDesc(String userId);
    List<Order> findByUserIdAndHiddenByCustomerFalseOrderByCreatedAtDesc(String userId);
    List<Order> findByStatusOrderByCreatedAtDesc(String status);
    List<Order> findAllByOrderByCreatedAtDesc();
    List<Order> findTop5ByOrderByCreatedAtDesc();
    long countByStatus(String status);
    long countByCreatedAtAfter(java.time.Instant timestamp);
    java.util.Optional<Order> findByIdempotencyKey(String idempotencyKey);
}
