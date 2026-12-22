package com.mediloop.repository;

import com.mediloop.model.User;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.Optional;

@Repository
public interface UserRepository extends JpaRepository<User, String> {
    Optional<User> findByEmail(String email);
    boolean existsByEmail(String email);
    java.util.List<User> findByRole(String role);
    java.util.List<User> findByRoleOrderByCreatedAtDesc(String role);
    long countByRole(String role);
}
