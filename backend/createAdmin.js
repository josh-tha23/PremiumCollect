
require("dotenv").config();

const bcrypt = require("bcrypt");
const db = require("./config/db");

async function createAdmin() {
    try {
        const name = process.env.ADMIN_NAME;
        const email = process.env.ADMIN_EMAIL;
        const password = process.env.ADMIN_PASSWORD;

        if (!name || !email || !password) {
            throw new Error("Admin details are missing from .env");
        }
        const [existingAdmin] = await db.query(
            "SELECT user_id FROM users WHERE email = ?",
            [email.trim().toLowerCase()]
        );
        if (existingAdmin.length > 0) {
            console.log("An account with this email already exists.");
            return;
        }
        const hashedPassword = await bcrypt.hash(password, 10);
        await db.query(
            `INSERT INTO users (full_name, email, password, role)
             VALUES (?, ?, ?, 'admin')`,
            [
                name.trim(),
                email.trim().toLowerCase(),
                hashedPassword
            ]
        );
        console.log("Admin account created successfully!");
    } catch (error) {
        console.error("Admin Setup Error:", error.message);

    }finally {
        await db.end();
    }
}
createAdmin();