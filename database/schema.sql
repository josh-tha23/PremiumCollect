CREATE DATABASE IF NOT EXISTS premiumcollect_db;

USE premiumcollect_db;


-- 1. Users table
CREATE TABLE users (
    user_id INT AUTO_INCREMENT PRIMARY KEY,
    full_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL UNIQUE,
    password VARCHAR(255) NOT NULL,
    role ENUM('admin', 'staff') DEFAULT 'staff',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);
-- 2. Policyholders table
CREATE TABLE policyholders (
    policy_id INT AUTO_INCREMENT PRIMARY KEY,
    policy_number VARCHAR(30) NOT NULL UNIQUE,
    customer_name VARCHAR(100) NOT NULL,
    email VARCHAR(100) NOT NULL,
    phone VARCHAR(20) NOT NULL,
    policy_type VARCHAR(50) NOT NULL,
    premium_amount DECIMAL(10,2) NOT NULL,
    total_installments INT NOT NULL,
    first_due_date DATE NOT NULL,
    created_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_policyholder_user
    FOREIGN KEY (created_by)
    REFERENCES users(user_id)
    ON DELETE SET NULL
);
-- 3. Installments table
CREATE TABLE installments (
    installment_id INT AUTO_INCREMENT PRIMARY KEY,
    policy_id INT NOT NULL,
    installment_number INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    due_date DATE NOT NULL,
    status ENUM('pending', 'paid', 'overdue') DEFAULT 'pending',
    paid_at DATETIME NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_installment_policy
    FOREIGN KEY (policy_id)
    REFERENCES policyholders(policy_id)
    ON DELETE RESTRICT,

    CONSTRAINT unique_policy_installment
    UNIQUE (policy_id, installment_number),

    CONSTRAINT chk_installment_amount
    CHECK (amount > 0)
);
-- 4. Payments table
CREATE TABLE payments (
    payment_id INT AUTO_INCREMENT PRIMARY KEY,
    policy_id INT NOT NULL,
    installment_id INT NOT NULL,
    amount DECIMAL(10,2) NOT NULL,
    payment_date DATETIME DEFAULT CURRENT_TIMESTAMP,
    payment_method ENUM('cash', 'card', 'upi', 'bank_transfer') NOT NULL,
    receipt_number VARCHAR(50) NOT NULL UNIQUE,
    received_by INT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_payment_policy
    FOREIGN KEY (policy_id)
    REFERENCES policyholders(policy_id)
    ON DELETE RESTRICT,
    CONSTRAINT fk_payment_installment
    FOREIGN KEY (installment_id)
    REFERENCES installments(installment_id)
    ON DELETE RESTRICT,
    CONSTRAINT fk_payment_user
    FOREIGN KEY (received_by)
    REFERENCES users(user_id)
    ON DELETE SET NULL,
    CONSTRAINT chk_payment_amount
    CHECK (amount > 0),
    CONSTRAINT unique_installment_payment
    UNIQUE (installment_id)
);
-- 5. Refresh sessions table
CREATE TABLE refresh_sessions (
    session_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL,
    token_hash VARCHAR(255) NOT NULL,
    expires_at DATETIME NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT fk_refresh_user
    FOREIGN KEY (user_id)
    REFERENCES users(user_id)
    ON DELETE CASCADE
);