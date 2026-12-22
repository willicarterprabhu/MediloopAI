package com.mediloop.repository;

import com.mediloop.model.Payment;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;
import java.util.Optional;

@Repository
public interface PaymentRepository extends JpaRepository<Payment, String> {
    Optional<Payment> findByOrderId(String orderId);
    Optional<Payment> findByTransactionReference(String transactionReference);
    List<Payment> findByOrderIdOrderByInitiatedAtDesc(String orderId);
    List<Payment> findAllByOrderByInitiatedAtDesc();
    boolean existsByOrderIdAndPaymentStatus(String orderId, String paymentStatus);
    long countByPaymentStatus(String paymentStatus);
}
