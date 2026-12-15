package com.unilend.backend.entity;

import com.unilend.backend.common.entity.BaseEntity;
import jakarta.persistence.*;
import lombok.*;

import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "items", indexes = {
        @Index(name = "idx_items_owner", columnList = "owner_id"),
        @Index(name = "idx_items_category", columnList = "category_id"),
        @Index(name = "idx_items_status", columnList = "status"),
        @Index(name = "idx_items_listing_type", columnList = "listing_type")
})
@Getter
@Setter
@NoArgsConstructor
@AllArgsConstructor
@Builder
@ToString(onlyExplicitlyIncluded = true)
public class Item extends BaseEntity {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    @ToString.Include
    private Long id;

    @Column(nullable = false, length = 150)
    @ToString.Include
    private String title;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(length = 100)
    private String brand;

    @Column(name = "item_condition", length = 30)
    private String condition;

    @Column(length = 255)
    private String location;

    @Column(name = "handover_method", length = 30)
    private String handoverMethod;

    @Column(name = "handover_instructions", length = 1000)
    private String handoverInstructions;

    @Column(name = "price_per_day")
    private Integer pricePerDay;

    @Column(name = "security_deposit")
    private Integer securityDeposit;

    @Column(name = "min_rental_days")
    private Integer minRentalDays;

    @Column(name = "max_rental_days")
    private Integer maxRentalDays;

    @Enumerated(EnumType.STRING)
    @Column(name = "listing_type", nullable = false, length = 20)
    @Builder.Default
    private ListingType listingType = ListingType.LEND;

    @Column(name = "desired_exchange_item", length = 255)
    private String desiredExchangeItem;

    @ManyToOne(fetch = FetchType.LAZY, optional = false)
    @JoinColumn(name = "owner_id", nullable = false)
    private User owner;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "category_id")
    private Category category;

    @Enumerated(EnumType.STRING)
    @Column(nullable = false, length = 20)
    @Builder.Default
    private ItemStatus status = ItemStatus.AVAILABLE;

    @OneToMany(mappedBy = "item", cascade = CascadeType.ALL, orphanRemoval = true)
    @OrderBy("id ASC")
    @Builder.Default
    private List<ItemImage> images = new ArrayList<>();

    public enum ItemStatus {
        AVAILABLE, LENT_OUT, UNAVAILABLE
    }

    public enum ListingType {
        LEND, EXCHANGE, BOTH
    }

    @Override
    public boolean equals(Object o) {
        if (this == o) return true;
        if (!(o instanceof Item other)) return false;
        return id != null && id.equals(other.id);
    }

    @Override
    public int hashCode() {
        return getClass().hashCode();
    }
}
