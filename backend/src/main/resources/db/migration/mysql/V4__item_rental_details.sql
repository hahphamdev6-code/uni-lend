ALTER TABLE items
    ADD COLUMN brand VARCHAR(100) NULL,
    ADD COLUMN item_condition VARCHAR(30) NULL,
    ADD COLUMN location VARCHAR(255) NULL,
    ADD COLUMN handover_method VARCHAR(30) NULL,
    ADD COLUMN handover_instructions VARCHAR(1000) NULL,
    ADD COLUMN price_per_day INT NULL,
    ADD COLUMN security_deposit INT NULL,
    ADD COLUMN min_rental_days INT NULL,
    ADD COLUMN max_rental_days INT NULL;
