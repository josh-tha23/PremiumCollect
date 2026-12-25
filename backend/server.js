require("dotenv").config();

const express = require("express");
const db = require("./config/db");
const cors = require("cors");

const bcrypt = require("bcrypt");
const jwt = require("jsonwebtoken");
const cookieParser = require("cookie-parser");
const crypto = require("crypto");

const { verifyToken, authorizeRoles } = require("./middleware/auth");

const app = express();
function generateRefreshToken() {
    return crypto.randomBytes(64).toString("hex");
}
function hashRefreshToken(token) {
    return crypto.createHash("sha256").update(token).digest("hex");
}
const allowedOrigins = [
    "http://127.0.0.1:5500",
    "http://localhost:5500",
    process.env.FRONTEND_URL
].filter(Boolean);

app.use(cors({
    origin: allowedOrigins,
    credentials: true
}));
app.use(express.json());
app.use(cookieParser());
const PORT = process.env.PORT || 5000;
app.get("/", (req, res) => {
    res.send("PremiumCollect Backend is Running!");
});
app.get("/api/policyholders", verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                policy_id AS id,
                policy_number AS policyId,
                customer_name AS name,
                email,
                phone,
                policy_type AS policyType,
                premium_amount AS premium,
                total_installments AS installments,
                first_due_date AS firstDueDate
                FROM policyholders
                ORDER BY created_at DESC `);
        res.json(rows);
    }
    catch (error) {
        console.error("Policyholder Error:", error.message);
        res.status(500).json({
            message: "Failed to fetch policyholders"
        });
    }
});
app.post("/api/policyholders", verifyToken, async (req, res) => {
    const {policyNumber,customerName, email, phone,policyType,premiumAmount,totalInstallments,firstDueDate} = req.body;
    // Strong backend validation
    const validPolicyTypes = ["Life Insurance","Health Insurance","Vehicle Insurance"];
    const validInstallments = [1, 2, 4, 6, 12];
    const cleanPolicyNumber =typeof policyNumber === "string" ? policyNumber.trim() : "";
    const cleanName =typeof customerName === "string" ? customerName.trim() : "";
    const cleanEmail =typeof email === "string" ? email.trim() : "";
    const cleanPhone =typeof phone === "string" ? phone.trim() : "";
    const validDate =typeof firstDueDate === "string" &&
                    /^\d{4}-\d{2}-\d{2}$/.test(firstDueDate) &&
                    !isNaN(Date.parse(firstDueDate)) &&
                    new Date(`${firstDueDate}T00:00:00Z`).toISOString().slice(0, 10) === firstDueDate;
    if (
        !cleanPolicyNumber ||
        !cleanName ||
        !/^[a-zA-Z\s.'-]{2,100}$/.test(cleanName) ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail) ||
        !/^[0-9]{10}$/.test(cleanPhone) ||
        !validPolicyTypes.includes(policyType) ||
        !validDate ||
        !Number.isFinite(Number(premiumAmount)) ||
        Number(premiumAmount) <= 0 ||
        Number(premiumAmount) > 99999999.99 ||
        !/^\d+(\.\d{1,2})?$/.test(String(premiumAmount)) ||
        !validInstallments.includes(Number(totalInstallments))
    ){
        return res.status(400).json({
            message: "Please provide valid policyholder details."
        });
    }
    const connection = await db.getConnection();
    try {
        await connection.beginTransaction();
        // Insert the policyholder
        const [result] = await connection.execute(
            `INSERT INTO policyholders
            (policy_number, customer_name, email, phone,
             policy_type, premium_amount, total_installments,
             first_due_date)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [policyNumber.trim().toUpperCase(),customerName.trim(),email.trim(),phone.trim(),policyType,
                Number(premiumAmount),Number(totalInstallments),firstDueDate
            ]
        );
        const policyId = result.insertId;
        // Calculate installment amounts in cents
        const totalCents = Math.round(Number(premiumAmount) * 100);
        const count = Number(totalInstallments);
        const regularAmount = Math.floor(totalCents / count);
        // Create monthly installments
        const originalDate = new Date(`${firstDueDate}T00:00:00Z`);
        for (let i = 0; i < count; i++) {
            const year = originalDate.getUTCFullYear();
            const month = originalDate.getUTCMonth() + i;
            const originalDay = originalDate.getUTCDate();
            const targetMonth = new Date(Date.UTC(year, month, 1));
            const lastDay = new Date(Date.UTC(targetMonth.getUTCFullYear(),targetMonth.getUTCMonth() + 1,0)).getUTCDate();
            const dueDate = new Date(Date.UTC(targetMonth.getUTCFullYear(),targetMonth.getUTCMonth(),
                Math.min(originalDay, lastDay)));
            const formattedDate = dueDate.toISOString().slice(0, 10);
            const amountCents = i === count - 1? totalCents - regularAmount * (count - 1): regularAmount;
            await connection.execute(
                `INSERT INTO installments
                (policy_id, installment_number, amount, due_date)
                VALUES (?, ?, ?, ?)`,
                [policyId,i + 1,amountCents / 100,formattedDate]
            );
        }
        await connection.commit();
        res.status(201).json({
            message: "Policyholder added successfully!",
            policyId: policyId,
            policyNumber: policyNumber.trim().toUpperCase()
        });
    }
    catch (error) {
        await connection.rollback();
        console.error("Add Policyholder Error:", error.message);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "This policy number already exists."
            });
        }
        res.status(500).json({
            message: "Failed to add policyholder."
        });
    } finally {
        connection.release();
    }
});
app.post("/api/payments", verifyToken, async (req, res) => {
    const {policyNumber,amount,paymentDate,paymentMethod} = req.body;
    //Validate the received data
    const allowedMethods = ["cash", "card", "upi", "bank_transfer"];
    if (
        !policyNumber ||
        !Number.isFinite(Number(amount)) ||
        Number(amount) <= 0 ||
        !paymentDate ||
        !allowedMethods.includes(paymentMethod)
    ){
        return res.status(400).json({
            message: "Please provide valid payment details."
        });
    }
    const parsedPaymentDate = typeof paymentDate === "string" &&
        /^\d{4}-\d{2}-\d{2}$/.test(paymentDate)? new Date(`${paymentDate}T00:00:00Z`): null;
    const validPaymentDate = parsedPaymentDate !== null && !Number.isNaN(parsedPaymentDate.getTime()) &&
            parsedPaymentDate.toISOString().slice(0, 10) === paymentDate;
    if (!validPaymentDate) {
        return res.status(400).json({
            message: "Please provide a valid payment date."
        });
    }
    let connection;
    try {
        connection = await db.getConnection();
        await connection.beginTransaction();
        const [policyRows] = await connection.execute(
            `SELECT policy_id, policy_number
             FROM policyholders
             WHERE policy_number = ?`,[policyNumber.trim().toUpperCase()]
        );
        if (policyRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "Policyholder not found."
            });
        }
        const policyId = policyRows[0].policy_id;
        const [installmentRows] = await connection.execute(
            `SELECT installment_id, amount
             FROM installments
             WHERE policy_id = ? AND status = 'pending'
             ORDER BY installment_number ASC
             LIMIT 1
             FOR UPDATE`,
            [policyId]
        );
        if (installmentRows.length === 0) {
            await connection.rollback();
            return res.status(404).json({
                message: "No pending installments found."
            });
        }
        const installment = installmentRows[0];
        if (Math.round(Number(amount) * 100) !== Math.round(Number(installment.amount) * 100)){
            await connection.rollback();
            return res.status(400).json({
                message: "Payment amount must match the next installment amount."
            });
        }
        //Generate a receipt number
        const crypto = require("crypto");
        const receiptNumber =
            "PC-" + Date.now() + "-" +
            crypto.randomBytes(3).toString("hex").toUpperCase();
        await connection.execute(
            `INSERT INTO payments
             (policy_id, installment_id, amount,
              payment_date, payment_method, receipt_number)
             VALUES (?, ?, ?, ?, ?, ?)`,
            [
                policyId,
                installment.installment_id,
                Number(amount),
                paymentDate + " 00:00:00",
                paymentMethod,
                receiptNumber
            ]
        );
        await connection.execute(
            `UPDATE installments
             SET status = 'paid', paid_at = CURRENT_TIMESTAMP
             WHERE installment_id = ?`,
            [installment.installment_id]
        );
        await connection.commit();
        res.status(201).json({
            message: "Payment recorded successfully!",
            receiptNumber: receiptNumber
        });
    }catch (error) {
        if (connection) {
            await connection.rollback();
        }
        console.error("Payment Error:", error.message);
        if (error.code === "ER_DUP_ENTRY") {
            return res.status(409).json({
                message: "This installment already has a payment."
            });
        }
        res.status(500).json({
            message: "Failed to record payment."
        });
    }finally {
        if (connection) {
            connection.release();
        }
    }
});
app.post("/api/register", async (req, res) => {
    try {
        const { fullName, email, password } = req.body;
        if (!fullName || !email || !password) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }
        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }
        const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
        if (!emailPattern.test(email)) {
            return res.status(400).json({
                message: "Enter a valid email address."
            });
        }
        const [existingUsers] = await db.query(
            "SELECT user_id FROM users WHERE email = ?",
            [email.trim().toLowerCase()]
        );
        if (existingUsers.length > 0) {
            return res.status(409).json({
                message: "Email is already registered."
            });
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.query(
            `INSERT INTO users (full_name, email, password, role)
             VALUES (?, ?, ?, 'staff')`,
            [
                fullName.trim(),
                email.trim().toLowerCase(),
                hashedPassword
            ]
        );
        res.status(201).json({
            message: "Staff account created successfully."
        });
    }
    catch (error) {
        console.error("Registration Error:", error.message);
        res.status(500).json({
            message: "Registration failed."
        });
    }
});
app.post("/api/login", async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) {
            return res.status(400).json({
                message: "Email and password are required."
            });
        }
        const [users] = await db.query(
            `SELECT user_id, full_name, email, password, role
             FROM users
             WHERE email = ?`,
            [email.trim().toLowerCase()]
        );
        if (users.length === 0) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }
        const user = users[0];
        const passwordMatch = await bcrypt.compare(
            password,
            user.password
        );
        if (!passwordMatch) {
            return res.status(401).json({
                message: "Invalid email or password."
            });
        }
        // Generate short-lived access token
        const accessToken = jwt.sign(
            {
                userId: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "15m"
            }
        );
        // Generate refresh token
        const refreshToken = generateRefreshToken();
        // Hash refresh token before storing it
        const refreshTokenHash = hashRefreshToken(refreshToken);
        // Set refresh session expiry to 7 days
        const expiresAt = new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
        );
        await db.query(
            `INSERT INTO refresh_sessions
             (user_id, token_hash, expires_at)
             VALUES (?, ?, ?)`,
            [
                user.user_id,
                refreshTokenHash,
                expiresAt
            ]
        );
        res.cookie("refreshToken", refreshToken, {
            httpOnly: true,
            secure: false,
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: "/"
        });
        res.json({
            message: "Login successful!",
            token: accessToken,
            user: {
                userId: user.user_id,
                fullName: user.full_name,
                email: user.email,
                role: user.role
            }
        });
    }catch (error) {
        console.error("Login Error:", error.message);
        res.status(500).json({
            message: "Login failed."
        });
    }
});
app.post("/api/refresh", async (req, res) => {
    try {
        // 1. Read refresh token from browser cookie
        const refreshToken = req.cookies.refreshToken;
        if (!refreshToken) {
            return res.status(401).json({
                message: "Refresh token missing. Please log in again."
            });
        }
        const oldTokenHash = hashRefreshToken(refreshToken);
        // 3. Find a valid, unexpired session
        const [sessions] = await db.query(
            `SELECT session_id, user_id
             FROM refresh_sessions
             WHERE token_hash = ?
             AND expires_at > NOW()`,
            [oldTokenHash]
        );
        if (sessions.length === 0) {
            res.clearCookie("refreshToken", {
                httpOnly: true,
                secure: false,
                sameSite: "lax",
                path: "/"
            });
            return res.status(401).json({
                message: "Session expired. Please log in again."
            });
        }
        const session = sessions[0];
        const [users] = await db.query(
            `SELECT user_id, role
             FROM users
             WHERE user_id = ?`,
            [session.user_id]
        );
        if (users.length === 0) {
            return res.status(401).json({
                message: "User account not found."
            });
        }
        const user = users[0];
        const newRefreshToken = generateRefreshToken();
        const newTokenHash = hashRefreshToken(newRefreshToken);
        const newExpiry = new Date(
            Date.now() + 7 * 24 * 60 * 60 * 1000
        );
        const [updateResult] = await db.query(
            `UPDATE refresh_sessions
             SET token_hash = ?, expires_at = ?
             WHERE session_id = ?
             AND token_hash = ?
             AND expires_at > NOW()`,
            [
                newTokenHash,
                newExpiry,
                session.session_id,
                oldTokenHash
            ]
        );
        if (updateResult.affectedRows !== 1) {
            return res.status(401).json({
                message: "Session is no longer valid. Please log in again."
            });
        }
        // 7. Generate a new access token
        const accessToken = jwt.sign(
            {
                userId: user.user_id,
                role: user.role
            },
            process.env.JWT_SECRET,
            {
                expiresIn: "15m"
            }
        );
        // 8. Send the new refresh token as an HttpOnly cookie
        res.cookie("refreshToken", newRefreshToken, {
            httpOnly: true,
            secure: false,
            sameSite: "lax",
            maxAge: 7 * 24 * 60 * 60 * 1000,
            path: "/"
        });
        res.json({
            message: "Token refreshed successfully.",
            token: accessToken
        });
    }catch (error) {
        console.error("Refresh Error:", error.message);
        res.status(500).json({
            message: "Could not refresh session."
        });
    }
});
app.post("/api/logout", async (req, res) => {
    try {
        const refreshToken = req.cookies.refreshToken;
        if (refreshToken) {
            const tokenHash = hashRefreshToken(refreshToken);
            // Delete this user's refresh session
            await db.query(
                `DELETE FROM refresh_sessions
                 WHERE token_hash = ?`,
                [tokenHash]
            );
        }
        res.clearCookie("refreshToken", {
            httpOnly: true,
            secure: false,
            sameSite: "lax",
            path: "/"
        });
        res.json({
            message: "Logged out successfully."
        });
    }catch (error) {
        console.error("Logout Error:", error.message);
        res.status(500).json({
            message: "Logout failed."
        });
    }
});
app.get("/api/admin-test", verifyToken,authorizeRoles("admin"),(req, res) => {
        res.json({
            message: "Welcome Admin! Access granted."
        });
    }
);
app.get("/api/installments", verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                i.installment_id AS installmentId,
                i.policy_id AS policyId,
                p.policy_number AS policyNumber,
                p.customer_name AS customerName,
                i.installment_number AS installmentNumber,
                i.amount,
                i.due_date AS dueDate,
                i.status,
                i.paid_at AS paidAt
                FROM installments i
                JOIN policyholders p ON i.policy_id = p.policy_id
                ORDER BY i.due_date ASC`);
        res.json(rows);
    }catch (error) {
        console.error("Fetch Installments Error:", error.message);
        res.status(500).json({
            message: "Failed to fetch installments"
        });
    }
});
app.get("/api/payments", verifyToken, async (req, res) => {
    try {
        const [rows] = await db.query(`
            SELECT
                py.payment_id AS paymentId,
                py.receipt_number AS receiptNumber,
                p.policy_number AS policyNumber,
                p.customer_name AS customerName,
                py.amount,
                py.payment_date AS paymentDate,
                py.payment_method AS paymentMethod,
                i.installment_number AS installmentNumber
                FROM payments py
                JOIN policyholders p ON py.policy_id = p.policy_id
                JOIN installments i ON py.installment_id = i.installment_id
                ORDER BY py.payment_date DESC`);
        res.json(rows);
    }catch (error) {
        console.error("Fetch Payments Error:", error.message);
        res.status(500).json({
            message: "Failed to fetch payments"
        });
    }
});
// ADMIN-ONLY REPORTS API
app.get("/api/reports", verifyToken,authorizeRoles("admin"),async (req, res) => {
        try {
            // Overall policy statistics
            const [policyStats] = await db.query(`
                SELECT
                    COUNT(*) AS totalPolicies,
                    COALESCE(SUM(premium_amount), 0) AS totalPremium
                FROM policyholders`);
            // Total payments collected
            const [paymentStats] = await db.query(`
                SELECT
                    COUNT(*) AS totalPayments,
                    COALESCE(SUM(amount), 0) AS totalCollected
                FROM payments
            `);
            // Installment status summary
            const [installmentStats] = await db.query(`
                SELECT
                    COUNT(*) AS totalInstallments,
                    SUM(status = 'paid') AS paidInstallments,
                    SUM(status = 'pending') AS pendingInstallments,
                    SUM(status = 'overdue') AS overdueInstallments
                FROM installments
            `);
            // Policy type breakdown
            const [policyTypeStats] = await db.query(`
                SELECT
                    policy_type AS policyType,
                    COUNT(*) AS totalPolicies,
                    SUM(premium_amount) AS totalPremium
                FROM policyholders
                GROUP BY policy_type
            `);
            res.json({
                policies: policyStats[0],
                payments: paymentStats[0],
                installments: installmentStats[0],
                policyTypes: policyTypeStats
            });
        } catch (error) {
            console.error("Reports Error:", error.message);

            res.status(500).json({
                message: "Failed to generate reports."
            });
        }
    }
);

app.delete("/api/policyholders/:id",verifyToken,authorizeRoles("admin"),async (req, res) => {
        const policyId = Number(req.params.id);
        if (!Number.isInteger(policyId) || policyId <= 0) {
            return res.status(400).json({
                message: "Invalid policyholder ID."
            });
        }
        let connection;
        try {
            connection = await db.getConnection();
            await connection.beginTransaction();
            // Check whether policyholder exists
            const [policies] = await connection.execute(
                `SELECT policy_id
                 FROM policyholders
                 WHERE policy_id = ?
                 FOR UPDATE`,
                [policyId]
            );
            if (policies.length === 0) {
                await connection.rollback();
                return res.status(404).json({
                    message: "Policyholder not found."
                });
            }
            // Check whether payments exist
            const [payments] = await connection.execute(
                `SELECT COUNT(*) AS total
                 FROM payments
                 WHERE policy_id = ?`,
                [policyId]
            );
            if (Number(payments[0].total) > 0) {
                await connection.rollback();
                return res.status(409).json({
                    message: "Cannot delete a policyholder with existing payment records."
                });
            }
            // Delete installments first
            await connection.execute(
                `DELETE FROM installments
                 WHERE policy_id = ?`,
                [policyId]
            );
            // Delete policyholder
            await connection.execute(
                `DELETE FROM policyholders
                 WHERE policy_id = ?`,
                [policyId]
            );
            await connection.commit();
            res.json({
                message: "Policyholder deleted successfully."
            });
        } catch (error) {
            if (connection) {
                await connection.rollback();
            }
            console.error("Delete Policyholder Error:", error.message);
            res.status(500).json({
                message: "Failed to delete policyholder."
            });
        } finally {
            if (connection) {
                connection.release();
            }
        }
    }
);
// Update Policyholder - Admin Only
app.put( "/api/policyholders/:id",verifyToken,authorizeRoles("admin"),async (req, res) => {
        const policyId = Number(req.params.id);
        const {customerName,email, phone,policyType} = req.body;
        // Validate ID
        if (!Number.isInteger(policyId) || policyId <= 0) {
            return res.status(400).json({
                message: "Invalid policyholder ID."
            });
        }
        if (!customerName?.trim() ||!email?.trim() || !phone?.trim() ||
        !["Life Insurance", "Health Insurance", "Vehicle Insurance"].includes(policyType)){
            return res.status(400).json({
                message: "Please provide valid policyholder details."
            });
        }
        try {
            const [result] = await db.execute(
                `UPDATE policyholders
                 SET customer_name = ?,email = ?,phone = ?,policy_type = ?
                 WHERE policy_id = ?`,
                [
                    customerName.trim(),
                    email.trim(),
                    phone.trim(),
                    policyType,
                    policyId
                ]
            );
            if (result.affectedRows === 0) {
                return res.status(404).json({
                    message: "Policyholder not found."
                });
            }
            res.json({
                message: "Policyholder updated successfully."
            });
        }catch (error) {
            console.error("Update Policyholder Error:", error.message);
            res.status(500).json({
                message: "Failed to update policyholder."
            });
        }
    }
);
app.listen(PORT, () => {
    console.log(`PremiumCollect server running on port ${PORT}`);
});