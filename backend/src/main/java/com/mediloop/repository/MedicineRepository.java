package com.mediloop.repository;

import com.mediloop.model.Medicine;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.stereotype.Repository;

import java.util.List;

@Repository
public interface MedicineRepository extends JpaRepository<Medicine, String> {
    List<Medicine> findByNameContainingIgnoreCase(String name);
    List<Medicine> findByStockLessThanEqual(int stock);
    long countByStockLessThanEqual(int stock);
}
