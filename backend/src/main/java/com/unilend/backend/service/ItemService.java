package com.unilend.backend.service;

import com.unilend.backend.common.exception.BusinessException;
import com.unilend.backend.common.exception.ErrorCode;
import com.unilend.backend.common.exception.ResourceNotFoundException;
import com.unilend.backend.common.response.PageResponse;
import com.unilend.backend.common.security.CurrentUserService;
import com.unilend.backend.dto.item.ItemRequest;
import com.unilend.backend.dto.item.ItemResponse;
import com.unilend.backend.entity.Category;
import com.unilend.backend.entity.Item;
import com.unilend.backend.entity.Item.ItemStatus;
import com.unilend.backend.entity.Item.ListingType;
import com.unilend.backend.entity.ItemImage;
import com.unilend.backend.entity.User;
import com.unilend.backend.repository.CategoryRepository;
import com.unilend.backend.repository.ExchangeRequestRepository;
import com.unilend.backend.repository.ItemImageRepository;
import com.unilend.backend.repository.ItemRepository;
import com.unilend.backend.repository.LoanRequestRepository;
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;
import org.springframework.web.multipart.MultipartFile;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.List;
import java.util.ArrayList;
import java.util.UUID;

@Slf4j
@Service
@RequiredArgsConstructor
public class ItemService {

    private static final int MAX_PAGE_SIZE = 50;
    private static final int MAX_IMAGES_PER_ITEM = 5;
    private final ItemRepository itemRepository;
    private final ItemImageRepository itemImageRepository;
    private final CategoryRepository categoryRepository;
    private final LoanRequestRepository loanRequestRepository;
    private final ExchangeRequestRepository exchangeRequestRepository;
    private final CurrentUserService currentUserService;
    private final ImageUploadValidator imageUploadValidator;
    @org.springframework.beans.factory.annotation.Autowired(required = false)
    private CloudStorageService cloudStorageService;

    @Value("${app.upload.dir:uploads}")
    private String uploadDir;

    @Transactional
    public ItemResponse create(ItemRequest req) {
        User owner = currentUserService.getCurrentUser();
        Item item = Item.builder()
                .title(req.title().trim())
                .description(req.description())
                .brand(trimOrNull(req.brand()))
                .condition(trimOrNull(req.condition()))
                .location(trimOrNull(req.location()))
                .handoverMethod(trimOrNull(req.handoverMethod()))
                .handoverInstructions(trimOrNull(req.handoverInstructions()))
                .pricePerDay(req.pricePerDay())
                .securityDeposit(req.securityDeposit())
                .minRentalDays(req.minRentalDays())
                .maxRentalDays(req.maxRentalDays())
                .listingType(req.listingType() != null ? req.listingType() : ListingType.LEND)
                .desiredExchangeItem(trimOrNull(req.desiredExchangeItem()))
                .owner(owner)
                .category(resolveCategory(req.categoryId()))
                .status(ItemStatus.AVAILABLE)
                .build();
        return ItemResponse.from(itemRepository.save(item));
    }

    @Transactional
    public ItemResponse update(Long id, ItemRequest req) {
        Item item = getWithDetailsOrThrow(id);
        assertOwner(item);

        item.setTitle(req.title().trim());
        item.setDescription(req.description());
        if (req.brand() != null) item.setBrand(trimOrNull(req.brand()));
        if (req.condition() != null) item.setCondition(trimOrNull(req.condition()));
        if (req.location() != null) item.setLocation(trimOrNull(req.location()));
        if (req.handoverMethod() != null) item.setHandoverMethod(trimOrNull(req.handoverMethod()));
        if (req.handoverInstructions() != null) item.setHandoverInstructions(trimOrNull(req.handoverInstructions()));
        if (req.pricePerDay() != null) item.setPricePerDay(req.pricePerDay());
        if (req.securityDeposit() != null) item.setSecurityDeposit(req.securityDeposit());
        if (req.minRentalDays() != null) item.setMinRentalDays(req.minRentalDays());
        if (req.maxRentalDays() != null) item.setMaxRentalDays(req.maxRentalDays());
        if (req.listingType() != null) item.setListingType(req.listingType());
        if (req.desiredExchangeItem() != null) item.setDesiredExchangeItem(trimOrNull(req.desiredExchangeItem()));
        item.setCategory(resolveCategory(req.categoryId()));

        if (req.status() != null && req.status() != item.getStatus()) {
            if (req.status() == ItemStatus.LENT_OUT) {
                throw new BusinessException(ErrorCode.BAD_REQUEST,
                        "Không thể tự đặt trạng thái LENT_OUT, trạng thái này do luồng mượn/trả quản lý");
            }
            if (item.getStatus() == ItemStatus.LENT_OUT) {
                throw new BusinessException(ErrorCode.BAD_REQUEST,
                        "Món đồ đang được cho mượn, không thể đổi trạng thái");
            }
            item.setStatus(req.status());
        }
        return ItemResponse.from(item);
    }

    @Transactional
    public void delete(Long id) {
        Item item = getWithDetailsOrThrow(id);
        assertOwner(item);
        if (loanRequestRepository.findByItemId(id, PageRequest.of(0, 1)).hasContent()) {
            throw new BusinessException(ErrorCode.CONFLICT,
                    "Món đồ đã có yêu cầu mượn, không thể xoá. Hãy chuyển sang UNAVAILABLE");
        }
        if (exchangeRequestRepository.existsByTargetItemIdOrOfferedItemId(id, id)) {
            throw new BusinessException(ErrorCode.CONFLICT,
                    "Món đồ đã có đề nghị trao đổi, không thể xoá. Hãy chuyển sang UNAVAILABLE");
        }
        List<String> imageUrls = item.getImages().stream().map(ItemImage::getImageUrl).toList();
        itemRepository.delete(item);
        imageUrls.forEach(this::deletePhysicalFileQuietly);
    }

    @Transactional
    public ItemResponse uploadImages(Long itemId, List<MultipartFile> files) {
        // Serialize uploads of the same item before counting its existing images.
        Item item = itemRepository.findByIdForImageUpload(itemId)
                .orElseThrow(() -> new ResourceNotFoundException("món đồ", itemId));
        assertOwner(item);

        if (files == null || files.isEmpty()) {
            throw new BusinessException(ErrorCode.BAD_REQUEST, "Vui lòng chọn ít nhất 1 file ảnh");
        }
        long currentCount = itemImageRepository.countByItemId(itemId);
        if (files.size() > MAX_IMAGES_PER_ITEM || currentCount + files.size() > MAX_IMAGES_PER_ITEM) {
            throw new BusinessException(ErrorCode.BAD_REQUEST,
                    "Mỗi món đồ chỉ được tối đa %d ảnh (hiện có %d ảnh)".formatted(MAX_IMAGES_PER_ITEM, currentCount));
        }

        // Validate the whole batch before writing any file; never trust client MIME or suffix.
        List<ImageUploadValidator.ValidatedImage> validated = files.stream()
                .map(imageUploadValidator::validate).toList();
        List<String> createdUrls = new ArrayList<>();
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            throw new IllegalStateException("Upload ảnh phải chạy trong giao dịch");
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCompletion(int status) {
                if (status != STATUS_COMMITTED) {
                    createdUrls.forEach(ItemService.this::deletePhysicalFileQuietly);
                }
            }
        });
        try {
            for (ImageUploadValidator.ValidatedImage image : validated) {
                String imageUrl = storeFile(itemId, image);
                createdUrls.add(imageUrl);
                ItemImage itemImage = ItemImage.builder().item(item).imageUrl(imageUrl).build();
                item.getImages().add(itemImageRepository.save(itemImage));
            }
            // Surface constraint failures now; afterCompletion also covers failures at commit.
            itemImageRepository.flush();
            return ItemResponse.from(item);
        } catch (RuntimeException ex) {
            createdUrls.forEach(this::deletePhysicalFileQuietly);
            throw ex;
        }
    }

    @Transactional
    public ItemResponse deleteImage(Long itemId, Long imageId) {
        Item item = getWithDetailsOrThrow(itemId);
        assertOwner(item);

        ItemImage image = itemImageRepository.findByIdAndItemId(imageId, itemId)
                .orElseThrow(() -> new ResourceNotFoundException("ảnh món đồ", imageId));

        String url = image.getImageUrl();
        item.getImages().remove(image);
        itemImageRepository.delete(image);
        deletePhysicalFileQuietly(url);

        return ItemResponse.from(item);
    }

    @Transactional(readOnly = true)
    public ItemResponse findById(Long id) {
        return ItemResponse.from(getWithDetailsOrThrow(id));
    }

    @Transactional(readOnly = true)
    public PageResponse<ItemResponse> search(String keyword, Long categoryId, ItemStatus status,
                                             int page, int size) {
        return search(keyword, categoryId, status, null, page, size);
    }

    @Transactional(readOnly = true)
    public PageResponse<ItemResponse> search(String keyword, Long categoryId, ItemStatus status,
                                             ListingType listingType, int page, int size) {
        String kw = (keyword == null || keyword.isBlank()) ? null : keyword.trim();
        return PageResponse.from(
                itemRepository.search(kw, categoryId, status, listingType, pageable(page, size)),
                ItemResponse::from);
    }

    @Transactional(readOnly = true)
    public PageResponse<ItemResponse> findMine(int page, int size) {
        User me = currentUserService.getCurrentUser();
        return PageResponse.from(
                itemRepository.findByOwnerId(me.getId(), pageable(page, size)),
                ItemResponse::from);
    }

    // ---- helpers ----

    private String storeFile(Long itemId, ImageUploadValidator.ValidatedImage image) {
        if (cloudStorageService != null) {
            String cloudUrl = cloudStorageService.uploadImageIfConfigured(image, "unilend/items");
            if (cloudUrl != null && !cloudUrl.isBlank()) {
                return cloudUrl;
            }
        }
        String filename = UUID.randomUUID() + image.extension();
        Path itemDir = Paths.get(uploadDir, "items", String.valueOf(itemId)).toAbsolutePath().normalize();
        Path target = itemDir.resolve(filename);
        try {
            Files.createDirectories(itemDir);
            Files.write(target, image.bytes(), java.nio.file.StandardOpenOption.CREATE_NEW);
            return "/uploads/items/" + itemId + "/" + filename;
        } catch (IOException e) {
            try {
                Files.deleteIfExists(target);
            } catch (IOException cleanupFailure) {
                e.addSuppressed(cleanupFailure);
            }
            log.error("Không thể lưu file ảnh cho item {}", itemId, e);
            throw new BusinessException(ErrorCode.INTERNAL_ERROR, "Không thể lưu file ảnh");
        }
    }

    private void deletePhysicalFileQuietly(String imageUrl) {
        if (imageUrl == null || !imageUrl.startsWith("/uploads/")) {
            return;
        }
        String relativePath = imageUrl.substring("/uploads/".length());
        Path root = Paths.get(uploadDir).toAbsolutePath().normalize();
        Path filePath = root.resolve(relativePath).normalize();
        if (!filePath.startsWith(root)) {
            log.warn("Từ chối xoá file ngoài thư mục upload");
            return;
        }
        try {
            Files.deleteIfExists(filePath);
        } catch (IOException e) {
            log.warn("Không thể xoá file vật lý {}: {}", filePath, e.getMessage());
        }
    }

    private Pageable pageable(int page, int size) {
        int safePage = Math.max(page, 0);
        int safeSize = Math.min(Math.max(size, 1), MAX_PAGE_SIZE);
        return PageRequest.of(safePage, safeSize, Sort.by(Sort.Direction.DESC, "createdAt", "id"));
    }

    private Item getWithDetailsOrThrow(Long id) {
        return itemRepository.findWithDetailsById(id)
                .orElseThrow(() -> new ResourceNotFoundException("món đồ", id));
    }

    private Category resolveCategory(Long categoryId) {
        if (categoryId == null) {
            return null;
        }
        return categoryRepository.findById(categoryId)
                .orElseThrow(() -> new ResourceNotFoundException("danh mục", categoryId));
    }

    private void assertOwner(Item item) {
        User me = currentUserService.getCurrentUser();
        if (!item.getOwner().getId().equals(me.getId())) {
            throw new BusinessException(ErrorCode.FORBIDDEN, "Chỉ chủ đồ mới được thực hiện thao tác này");
        }
    }

    private String trimOrNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
