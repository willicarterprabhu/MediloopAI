package com.mediloop.dto;

import com.mediloop.model.AuditLog;
import com.mediloop.model.Order;

import java.util.List;

public class AdminStatsDto {
    private long totalUsers;
    private long totalOrders;
    private long ordersToday;
    private long ordersAwaitingProcessing;
    private long confirmedOrders;
    private long dispatchedOrders;
    private long deliveredOrders;
    private long cancelledOrders;
    private long totalMedicines;
    private long lowStockMedicines;
    private long pendingPrescriptions;
    private long pendingPaymentVerifications;
    private List<Order> recentOrders;
    private List<AuditLog> recentAuditLogs;

    public AdminStatsDto() {}

    public long getPendingPrescriptions() { return pendingPrescriptions; }
    public void setPendingPrescriptions(long pendingPrescriptions) { this.pendingPrescriptions = pendingPrescriptions; }

    public long getPendingPaymentVerifications() { return pendingPaymentVerifications; }
    public void setPendingPaymentVerifications(long pendingPaymentVerifications) { this.pendingPaymentVerifications = pendingPaymentVerifications; }

    public long getTotalUsers() { return totalUsers; }
    public void setTotalUsers(long totalUsers) { this.totalUsers = totalUsers; }

    public long getTotalOrders() { return totalOrders; }
    public void setTotalOrders(long totalOrders) { this.totalOrders = totalOrders; }

    public long getOrdersToday() { return ordersToday; }
    public void setOrdersToday(long ordersToday) { this.ordersToday = ordersToday; }

    public long getOrdersAwaitingProcessing() { return ordersAwaitingProcessing; }
    public void setOrdersAwaitingProcessing(long ordersAwaitingProcessing) { this.ordersAwaitingProcessing = ordersAwaitingProcessing; }

    public long getConfirmedOrders() { return confirmedOrders; }
    public void setConfirmedOrders(long confirmedOrders) { this.confirmedOrders = confirmedOrders; }

    public long getDispatchedOrders() { return dispatchedOrders; }
    public void setDispatchedOrders(long dispatchedOrders) { this.dispatchedOrders = dispatchedOrders; }

    public long getDeliveredOrders() { return deliveredOrders; }
    public void setDeliveredOrders(long deliveredOrders) { this.deliveredOrders = deliveredOrders; }

    public long getCancelledOrders() { return cancelledOrders; }
    public void setCancelledOrders(long cancelledOrders) { this.cancelledOrders = cancelledOrders; }

    public long getTotalMedicines() { return totalMedicines; }
    public void setTotalMedicines(long totalMedicines) { this.totalMedicines = totalMedicines; }

    public long getLowStockMedicines() { return lowStockMedicines; }
    public void setLowStockMedicines(long lowStockMedicines) { this.lowStockMedicines = lowStockMedicines; }

    public List<Order> getRecentOrders() { return recentOrders; }
    public void setRecentOrders(List<Order> recentOrders) { this.recentOrders = recentOrders; }

    public List<AuditLog> getRecentAuditLogs() { return recentAuditLogs; }
    public void setRecentAuditLogs(List<AuditLog> recentAuditLogs) { this.recentAuditLogs = recentAuditLogs; }
}
