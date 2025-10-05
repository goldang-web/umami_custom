-- CreateTable
CREATE TABLE IF NOT EXISTS `page_access_endpoint` (
    `page_access_endpoint_id` VARCHAR(36) NOT NULL DEFAULT (UUID()),
    `slug` VARCHAR(255) NOT NULL,
    `title` VARCHAR(255) NOT NULL,
    `description` VARCHAR(1000) NULL,
    `created_by` VARCHAR(36) NULL,
    `created_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `updated_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),
    `deleted_at` TIMESTAMP(0) NULL,

    UNIQUE INDEX `page_access_endpoint_slug_key`(`slug`),
    INDEX `page_access_endpoint_created_by_idx`(`created_by`),
    CONSTRAINT `page_access_endpoint_created_by_fkey` FOREIGN KEY (`created_by`) REFERENCES `user`(`user_id`) ON DELETE SET NULL ON UPDATE CASCADE,
    PRIMARY KEY (`page_access_endpoint_id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE IF NOT EXISTS `page_access_log` (
    `page_access_log_id` VARCHAR(36) NOT NULL DEFAULT (UUID()),
    `page_access_endpoint_id` VARCHAR(36) NOT NULL,
    `ip` VARCHAR(45) NULL,
    `country` CHAR(2) NULL,
    `region` VARCHAR(20) NULL,
    `city` VARCHAR(50) NULL,
    `referer` VARCHAR(1000) NULL,
    `user_agent` VARCHAR(500) NULL,
    `created_at` TIMESTAMP(0) NULL DEFAULT CURRENT_TIMESTAMP(0),

    INDEX `page_access_log_endpoint_id_idx`(`page_access_endpoint_id`),
    INDEX `page_access_log_endpoint_id_created_at_idx`(`page_access_endpoint_id`, `created_at`),
    CONSTRAINT `page_access_log_endpoint_id_fkey` FOREIGN KEY (`page_access_endpoint_id`) REFERENCES `page_access_endpoint`(`page_access_endpoint_id`) ON DELETE CASCADE ON UPDATE CASCADE,
    PRIMARY KEY (`page_access_log_id`)
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
