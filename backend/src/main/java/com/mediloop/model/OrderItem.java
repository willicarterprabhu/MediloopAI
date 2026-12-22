package com.mediloop.model;

import com.fasterxml.jackson.annotation.JsonBackReference;
import jakarta.persistence.*;

@Entity
@Table(name = "order_items")
public class OrderItem {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "order_id", nullable = false)
    @JsonBackReference
    private Order order;

    @Column(name = "medicine_name", nullable = false, length = 150)
    private String medicineName;

    @Column(length = 60)
    private String strength;

    @Column(nullable = false)
    private Integer quantity;

    @Column(nullable = false)
    private Double price;

    @Column(length = 100)
    private String provider; // e.g., Tata 1mg, Netmeds, PharmEasy

    @Column(name = "prescribed_units")
    private Integer prescribedUnits;

    @Column(name = "pack_units")
    private Integer packUnits;

    @Column(name = "price_basis", length = 30)
    private String priceBasis; // PACK, PER_UNIT, WHOLE_ORDER

    @Column(name = "pack_size", length = 100)
    private String packSize;

    public OrderItem() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public Order getOrder() { return order; }
    public void setOrder(Order order) { this.order = order; }

    public String getMedicineName() { return medicineName; }
    public void setMedicineName(String medicineName) { this.medicineName = medicineName; }

    public String getStrength() { return strength; }
    public void setStrength(String strength) { this.strength = strength; }

    public Integer getQuantity() { return quantity; }
    public void setQuantity(Integer quantity) { this.quantity = quantity; }

    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }

    public String getProvider() { return provider; }
    public void setProvider(String provider) { this.provider = provider; }

    public Integer getPrescribedUnits() { return prescribedUnits; }
    public void setPrescribedUnits(Integer prescribedUnits) { this.prescribedUnits = prescribedUnits; }

    public Integer getPackUnits() { return packUnits; }
    public void setPackUnits(Integer packUnits) { this.packUnits = packUnits; }

    public String getPriceBasis() { return priceBasis; }
    public void setPriceBasis(String priceBasis) { this.priceBasis = priceBasis; }

    public String getPackSize() { return packSize; }
    public void setPackSize(String packSize) { this.packSize = packSize; }
}
