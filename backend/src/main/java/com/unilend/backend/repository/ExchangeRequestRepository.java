package com.unilend.backend.repository;

import com.unilend.backend.entity.ExchangeRequest;
import com.unilend.backend.entity.ExchangeRequest.ExchangeStatus;
import jakarta.persistence.LockModeType;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;

public interface ExchangeRequestRepository extends JpaRepository<ExchangeRequest, Long> {

    @EntityGraph(attributePaths = {"requester", "owner", "targetItem", "targetItem.category", "offeredItem", "offeredItem.category"})
    Optional<ExchangeRequest> findWithDetailsById(Long id);

    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @EntityGraph(attributePaths = {"requester", "owner", "targetItem", "offeredItem"})
    @Query("SELECT e FROM ExchangeRequest e WHERE e.id = :id")
    Optional<ExchangeRequest> findByIdForUpdate(@Param("id") Long id);

    @EntityGraph(attributePaths = {"requester", "owner", "targetItem", "targetItem.category", "offeredItem", "offeredItem.category"})
    @Query("""
            SELECT e FROM ExchangeRequest e
            WHERE e.requester.id = :requesterId
              AND (:status IS NULL OR e.status = :status)
            ORDER BY e.requestedAt DESC, e.id DESC
            """)
    Page<ExchangeRequest> findByRequesterId(@Param("requesterId") Long requesterId,
                                            @Param("status") ExchangeStatus status,
                                            Pageable pageable);

    @EntityGraph(attributePaths = {"requester", "owner", "targetItem", "targetItem.category", "offeredItem", "offeredItem.category"})
    @Query("""
            SELECT e FROM ExchangeRequest e
            WHERE e.owner.id = :ownerId
              AND (:status IS NULL OR e.status = :status)
            ORDER BY e.requestedAt DESC, e.id DESC
            """)
    Page<ExchangeRequest> findByOwnerId(@Param("ownerId") Long ownerId,
                                        @Param("status") ExchangeStatus status,
                                        Pageable pageable);

    boolean existsByTargetItemIdAndRequesterIdAndStatus(Long targetItemId, Long requesterId, ExchangeStatus status);

    @Query("""
            SELECT COUNT(e) > 0 FROM ExchangeRequest e
            WHERE e.status = com.unilend.backend.entity.ExchangeRequest$ExchangeStatus.APPROVED
              AND (e.targetItem.id = :itemId OR e.offeredItem.id = :itemId)
            """)
    boolean existsApprovedInvolvingItem(@Param("itemId") Long itemId);

    @EntityGraph(attributePaths = {"requester", "owner", "targetItem", "offeredItem"})
    @Query("""
            SELECT e FROM ExchangeRequest e
            WHERE e.status = com.unilend.backend.entity.ExchangeRequest$ExchangeStatus.PENDING
              AND e.id <> :excludeId
              AND (e.targetItem.id = :itemId OR e.offeredItem.id = :itemId)
            """)
    List<ExchangeRequest> findOtherPendingInvolvingItem(@Param("itemId") Long itemId,
                                                        @Param("excludeId") Long excludeId);

    boolean existsByTargetItemIdOrOfferedItemId(Long targetItemId, Long offeredItemId);
}
