ALTER TABLE items
    ADD COLUMN listing_type VARCHAR(20) NOT NULL DEFAULT 'LEND',
    ADD COLUMN desired_exchange_item VARCHAR(255) NULL;

CREATE INDEX idx_items_listing_type ON items (listing_type);

CREATE TABLE exchange_requests (
    id BIGINT AUTO_INCREMENT PRIMARY KEY,
    created_at DATETIME(6) NOT NULL,
    requester_id BIGINT NOT NULL,
    owner_id BIGINT NOT NULL,
    target_item_id BIGINT NOT NULL,
    offered_item_id BIGINT NULL,
    offered_item_title VARCHAR(150) NULL,
    offered_item_description VARCHAR(1000) NULL,
    note VARCHAR(500) NULL,
    status VARCHAR(20) NOT NULL,
    requested_at DATETIME(6) NOT NULL,
    responded_at DATETIME(6) NULL,
    completed_at DATETIME(6) NULL,
    CONSTRAINT fk_exchange_requester FOREIGN KEY (requester_id) REFERENCES users(id),
    CONSTRAINT fk_exchange_owner FOREIGN KEY (owner_id) REFERENCES users(id),
    CONSTRAINT fk_exchange_target_item FOREIGN KEY (target_item_id) REFERENCES items(id),
    CONSTRAINT fk_exchange_offered_item FOREIGN KEY (offered_item_id) REFERENCES items(id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE INDEX idx_exchange_requester ON exchange_requests (requester_id);
CREATE INDEX idx_exchange_owner ON exchange_requests (owner_id);
CREATE INDEX idx_exchange_target_item ON exchange_requests (target_item_id);
CREATE INDEX idx_exchange_offered_item ON exchange_requests (offered_item_id);
CREATE INDEX idx_exchange_status ON exchange_requests (status);
