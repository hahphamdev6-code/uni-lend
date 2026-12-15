package com.unilend.backend.service;

import com.unilend.backend.common.exception.BusinessException;
import com.unilend.backend.common.exception.ErrorCode;
import com.unilend.backend.common.exception.ResourceNotFoundException;
import com.unilend.backend.common.response.PageResponse;
import com.unilend.backend.dto.exchange.ExchangeRequestCreateRequest;
import com.unilend.backend.dto.exchange.ExchangeRequestResponse;
import com.unilend.backend.entity.ExchangeRequest;
import com.unilend.backend.entity.ExchangeRequest.ExchangeStatus;
import com.unilend.backend.entity.Item;
import com.unilend.backend.entity.Item.ItemStatus;
import com.unilend.backend.entity.Item.ListingType;
import com.unilend.backend.entity.Notification.NotificationType;
import com.unilend.backend.entity.User;
import com.unilend.backend.repository.ExchangeRequestRepository;
import com.unilend.backend.repository.ItemRepository;
import jakarta.persistence.EntityManager;
import jakarta.persistence.LockModeType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Instant;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class ExchangeRequestService {

    private static final int MAX_PAGE_SIZE = 50;

    private final ExchangeRequestRepository exchangeRequestRepository;
    private final ItemRepository itemRepository;
    private final EntityManager entityManager;
    private final NotificationService notificationService;

    @Transactional
    public ExchangeRequestResponse create(User requester, ExchangeRequestCreateRequest req) {
        Item lockedTarget = entityManager.find(Item.class, req.targetItemId(), LockModeType.PESSIMISTIC_WRITE);
        if (lockedTarget == null) {
            throw new ResourceNotFoundException("Item", req.targetItemId());
        }

        Item targetItem = itemRepository.findWithDetailsById(req.targetItemId())
                .orElseThrow(() -> new ResourceNotFoundException("Item", req.targetItemId()));

        if (targetItem.getOwner().getId().equals(requester.getId())) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "Bạn không thể trao đổi với món đồ của chính mình");
        }
        if (targetItem.getListingType() == ListingType.LEND) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "Món đồ này hiện chỉ hỗ trợ cho mượn, chưa bật trao đổi");
        }
        if (targetItem.getStatus() != ItemStatus.AVAILABLE) {
            throw new BusinessException(ErrorCode.CONFLICT, "Món đồ mục tiêu hiện không sẵn sàng để trao đổi");
        }
        if (exchangeRequestRepository.existsApprovedInvolvingItem(targetItem.getId())) {
            throw new BusinessException(ErrorCode.CONFLICT, "Món đồ mục tiêu đang trong một giao dịch trao đổi đã duyệt");
        }
        if (exchangeRequestRepository.existsByTargetItemIdAndRequesterIdAndStatus(
                targetItem.getId(), requester.getId(), ExchangeStatus.PENDING)) {
            throw new BusinessException(ErrorCode.CONFLICT, "Bạn đã gửi đề nghị trao đổi đang chờ duyệt cho món đồ này");
        }

        Item offeredItem = null;
        String offeredTitle = trimOrNull(req.offeredItemTitle());
        String offeredDesc = trimOrNull(req.offeredItemDescription());

        if (req.offeredItemId() != null) {
            if (req.offeredItemId().equals(req.targetItemId())) {
                throw new BusinessException(ErrorCode.BAD_REQUEST, "Không thể dùng chính món đồ mục tiêu để trao đổi");
            }
            offeredItem = itemRepository.findWithDetailsById(req.offeredItemId())
                    .orElseThrow(() -> new ResourceNotFoundException("Item", req.offeredItemId()));
            if (!offeredItem.getOwner().getId().equals(requester.getId())) {
                throw new BusinessException(ErrorCode.FORBIDDEN, "Món đồ đề nghị trao đổi phải thuộc quyền sở hữu của bạn");
            }
            if (offeredItem.getStatus() != ItemStatus.AVAILABLE) {
                throw new BusinessException(ErrorCode.CONFLICT, "Món đồ bạn chọn để trao đổi hiện không khả dụng");
            }
            if (exchangeRequestRepository.existsApprovedInvolvingItem(offeredItem.getId())) {
                throw new BusinessException(ErrorCode.CONFLICT, "Món đồ bạn chọn đang nằm trong một giao dịch trao đổi đã duyệt");
            }
            if (offeredTitle == null) {
                offeredTitle = offeredItem.getTitle();
            }
        } else if (offeredTitle == null) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "Vui lòng chọn một món đồ của bạn hoặc nhập tên món đồ muốn đề nghị trao đổi");
        }

        ExchangeRequest exchange = ExchangeRequest.builder()
                .requester(requester)
                .owner(targetItem.getOwner())
                .targetItem(targetItem)
                .offeredItem(offeredItem)
                .offeredItemTitle(offeredTitle)
                .offeredItemDescription(offeredDesc)
                .note(trimOrNull(req.note()))
                .status(ExchangeStatus.PENDING)
                .build();

        ExchangeRequest saved = exchangeRequestRepository.save(exchange);
        notificationService.notify(
                targetItem.getOwner().getId(),
                NotificationType.EXCHANGE_CREATED,
                "%s đã gửi đề nghị trao đổi \"%s\" lấy món đồ \"%s\""
                        .formatted(requester.getFullName(), offeredTitle, targetItem.getTitle()),
                "/exchanges"
        );
        return ExchangeRequestResponse.from(saved);
    }

    @Transactional(readOnly = true)
    public PageResponse<ExchangeRequestResponse> getMyRequests(User requester, ExchangeStatus status, Pageable pageable) {
        Page<ExchangeRequest> page = exchangeRequestRepository.findByRequesterId(
                requester.getId(), status, boundedPageable(pageable));
        return PageResponse.from(page, ExchangeRequestResponse::from);
    }

    @Transactional(readOnly = true)
    public PageResponse<ExchangeRequestResponse> getIncomingRequests(User owner, ExchangeStatus status, Pageable pageable) {
        Page<ExchangeRequest> page = exchangeRequestRepository.findByOwnerId(
                owner.getId(), status, boundedPageable(pageable));
        return PageResponse.from(page, ExchangeRequestResponse::from);
    }

    @Transactional(readOnly = true)
    public ExchangeRequestResponse getById(Long exchangeId, User actor) {
        ExchangeRequest exchange = findWithDetails(exchangeId);
        boolean isParticipant = exchange.getRequester().getId().equals(actor.getId())
                || exchange.getOwner().getId().equals(actor.getId());
        boolean isAdmin = actor.getRoles() != null && actor.getRoles().contains("ADMIN");
        if (!isParticipant && !isAdmin) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Bạn không có quyền xem đề nghị trao đổi này");
        }
        return ExchangeRequestResponse.from(exchange);
    }

    @Transactional
    public ExchangeRequestResponse approve(Long exchangeId, User actor) {
        ExchangeRequest peek = findWithDetails(exchangeId);
        requireOwner(peek, actor);

        lockItemsInOrder(peek.getTargetItem(), peek.getOfferedItem());

        ExchangeRequest exchange = findForUpdate(exchangeId);
        requireOwner(exchange, actor);
        requirePending(exchange);

        Item targetItem = exchange.getTargetItem();
        Item offeredItem = exchange.getOfferedItem();

        if (targetItem.getStatus() != ItemStatus.AVAILABLE) {
            throw new BusinessException(ErrorCode.CONFLICT, "Món đồ mục tiêu hiện không còn sẵn sàng để trao đổi");
        }
        if (exchangeRequestRepository.existsApprovedInvolvingItem(targetItem.getId())) {
            throw new BusinessException(ErrorCode.CONFLICT, "Món đồ mục tiêu đã có đề nghị trao đổi được duyệt");
        }
        if (offeredItem != null) {
            if (offeredItem.getStatus() != ItemStatus.AVAILABLE) {
                throw new BusinessException(ErrorCode.CONFLICT, "Món đồ đối phương đề nghị không còn sẵn sàng");
            }
            if (exchangeRequestRepository.existsApprovedInvolvingItem(offeredItem.getId())) {
                throw new BusinessException(ErrorCode.CONFLICT, "Món đồ đối phương đề nghị đang trong giao dịch trao đổi khác");
            }
        }

        Instant now = Instant.now();
        exchange.setStatus(ExchangeStatus.APPROVED);
        exchange.setRespondedAt(now);
        ExchangeRequest saved = exchangeRequestRepository.save(exchange);

        // Tự động từ chối các đề nghị PENDING khác liên quan đến cùng món đồ
        Set<ExchangeRequest> conflicting = new LinkedHashSet<>(
                exchangeRequestRepository.findOtherPendingInvolvingItem(targetItem.getId(), saved.getId()));
        if (offeredItem != null) {
            conflicting.addAll(exchangeRequestRepository.findOtherPendingInvolvingItem(offeredItem.getId(), saved.getId()));
        }
        for (ExchangeRequest other : conflicting) {
            other.setStatus(ExchangeStatus.REJECTED);
            other.setRespondedAt(now);
            exchangeRequestRepository.save(other);
            notificationService.notify(
                    other.getRequester().getId(),
                    NotificationType.EXCHANGE_REJECTED,
                    "Đề nghị trao đổi cho món đồ \"%s\" đã tự động bị từ chối vì món đồ đã được chấp nhận trao đổi với người khác"
                            .formatted(other.getTargetItem().getTitle()),
                    "/exchanges"
            );
        }

        notificationService.notify(
                saved.getRequester().getId(),
                NotificationType.EXCHANGE_APPROVED,
                "%s đã chấp nhận đề nghị trao đổi cho món đồ \"%s\". Hãy hẹn gặp để bàn giao!"
                        .formatted(actor.getFullName(), targetItem.getTitle()),
                "/exchanges"
        );
        return ExchangeRequestResponse.from(findWithDetails(saved.getId()));
    }

    @Transactional
    public ExchangeRequestResponse reject(Long exchangeId, User actor) {
        ExchangeRequest exchange = findForUpdate(exchangeId);
        requireOwner(exchange, actor);
        requirePending(exchange);

        exchange.setStatus(ExchangeStatus.REJECTED);
        exchange.setRespondedAt(Instant.now());
        ExchangeRequest saved = exchangeRequestRepository.save(exchange);

        notificationService.notify(
                saved.getRequester().getId(),
                NotificationType.EXCHANGE_REJECTED,
                "%s đã từ chối đề nghị trao đổi cho món đồ \"%s\""
                        .formatted(actor.getFullName(), saved.getTargetItem().getTitle()),
                "/exchanges"
        );
        return ExchangeRequestResponse.from(findWithDetails(saved.getId()));
    }

    @Transactional
    public ExchangeRequestResponse cancel(Long exchangeId, User actor) {
        ExchangeRequest exchange = findForUpdate(exchangeId);
        if (!exchange.getRequester().getId().equals(actor.getId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ người gửi đề nghị mới được hủy");
        }
        requirePending(exchange);

        exchange.setStatus(ExchangeStatus.CANCELLED);
        ExchangeRequest saved = exchangeRequestRepository.save(exchange);

        notificationService.notify(
                saved.getOwner().getId(),
                NotificationType.EXCHANGE_CANCELLED,
                "%s đã hủy đề nghị trao đổi cho món đồ \"%s\""
                        .formatted(actor.getFullName(), saved.getTargetItem().getTitle()),
                "/exchanges"
        );
        return ExchangeRequestResponse.from(findWithDetails(saved.getId()));
    }

    @Transactional
    public ExchangeRequestResponse complete(Long exchangeId, User actor) {
        ExchangeRequest peek = findWithDetails(exchangeId);
        requireParticipant(peek, actor);

        lockItemsInOrder(peek.getTargetItem(), peek.getOfferedItem());

        ExchangeRequest exchange = findForUpdate(exchangeId);
        requireParticipant(exchange, actor);

        if (exchange.getStatus() != ExchangeStatus.APPROVED) {
            throw new BusinessException(ErrorCode.CONFLICT,
                    "Chỉ có thể xác nhận hoàn tất trao đổi đối với đề nghị đã được chấp nhận (APPROVED)");
        }

        Instant now = Instant.now();
        exchange.setStatus(ExchangeStatus.COMPLETED);
        exchange.setCompletedAt(now);

        Item targetItem = exchange.getTargetItem();
        targetItem.setStatus(ItemStatus.UNAVAILABLE);
        itemRepository.save(targetItem);

        Item offeredItem = exchange.getOfferedItem();
        if (offeredItem != null) {
            offeredItem.setStatus(ItemStatus.UNAVAILABLE);
            itemRepository.save(offeredItem);
        }

        ExchangeRequest saved = exchangeRequestRepository.save(exchange);

        Long recipientId = actor.getId().equals(saved.getOwner().getId())
                ? saved.getRequester().getId()
                : saved.getOwner().getId();
        notificationService.notify(
                recipientId,
                NotificationType.EXCHANGE_COMPLETED,
                "%s đã xác nhận hoàn tất trao đổi cho món đồ \"%s\""
                        .formatted(actor.getFullName(), targetItem.getTitle()),
                "/exchanges"
        );
        return ExchangeRequestResponse.from(findWithDetails(saved.getId()));
    }

    // ---- helpers ----

    private ExchangeRequest findWithDetails(Long id) {
        return exchangeRequestRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("ExchangeRequest", id));
    }

    private ExchangeRequest findForUpdate(Long id) {
        return exchangeRequestRepository.findByIdForUpdate(id)
                .orElseThrow(() -> new ResourceNotFoundException("ExchangeRequest", id));
    }

    private void requireOwner(ExchangeRequest exchange, User actor) {
        if (!exchange.getOwner().getId().equals(actor.getId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ chủ sở hữu món đồ mục tiêu mới có quyền thực hiện thao tác này");
        }
    }

    private void requireParticipant(ExchangeRequest exchange, User actor) {
        boolean isParticipant = exchange.getOwner().getId().equals(actor.getId())
                || exchange.getRequester().getId().equals(actor.getId());
        if (!isParticipant) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ hai bên tham gia trao đổi mới có quyền xác nhận hoàn tất");
        }
    }

    private void requirePending(ExchangeRequest exchange) {
        if (exchange.getStatus() != ExchangeStatus.PENDING) {
            throw new BusinessException(ErrorCode.CONFLICT,
                    "Đề nghị trao đổi không ở trạng thái PENDING (hiện tại: %s)".formatted(exchange.getStatus()));
        }
    }

    private void lockItemsInOrder(Item first, Item second) {
        List<Item> toLock;
        if (first == null && second == null) {
            return;
        } else if (second == null || first.getId().equals(second.getId())) {
            toLock = List.of(first);
        } else if (first == null) {
            toLock = List.of(second);
        } else if (first.getId() < second.getId()) {
            toLock = List.of(first, second);
        } else {
            toLock = List.of(second, first);
        }
        for (Item item : toLock) {
            entityManager.lock(item, LockModeType.PESSIMISTIC_WRITE);
            entityManager.refresh(item);
        }
    }

    private Pageable boundedPageable(Pageable pageable) {
        if (pageable == null || !pageable.isPaged()) {
            return PageRequest.of(0, 10);
        }
        int page = Math.max(pageable.getPageNumber(), 0);
        int size = Math.min(Math.max(pageable.getPageSize(), 1), MAX_PAGE_SIZE);
        return PageRequest.of(page, size);
    }

    private String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
