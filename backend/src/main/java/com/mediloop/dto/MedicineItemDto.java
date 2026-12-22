package com.mediloop.dto;

public class MedicineItemDto {
    private String name;
    private String strength;
    private String dosageForm;
    private Integer quantity;

    public MedicineItemDto() {}

    public MedicineItemDto(String name, String strength, String dosageForm, Integer quantity) {
        this.name = name;
        this.strength = strength;
        this.dosageForm = dosageForm;
        this.quantity = quantity;
    }

    public String getName() {
        return name;
    }

    public void setName(String name) {
        this.name = name;
    }

    public String getStrength() {
        return strength;
    }

    public void setStrength(String strength) {
        this.strength = strength;
    }

    public String getDosageForm() {
        return dosageForm;
    }

    public void setDosageForm(String dosageForm) {
        this.dosageForm = dosageForm;
    }

    public Integer getQuantity() {
        return quantity;
    }

    public void setQuantity(Integer quantity) {
        this.quantity = quantity;
    }
}
