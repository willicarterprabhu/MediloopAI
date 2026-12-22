package com.mediloop.dto;

public class StockUpdateDto {
    private Integer stock;
    private Double price;
    private Integer reorderThreshold;

    public StockUpdateDto() {}

    public Integer getStock() { return stock; }
    public void setStock(Integer stock) { this.stock = stock; }

    public Double getPrice() { return price; }
    public void setPrice(Double price) { this.price = price; }

    public Integer getReorderThreshold() { return reorderThreshold; }
    public void setReorderThreshold(Integer reorderThreshold) { this.reorderThreshold = reorderThreshold; }
}
