# PremiumCollect – Premium Collection Management System

PremiumCollect is a full-stack web application designed to manage insurance policyholders, track premium installments, record payments, and monitor collection activities through an organized dashboard.

The system provides role-based access for administrators and staff, helping manage premium collection operations efficiently and securely.

## Key Features

- **User Authentication:** Secure login and registration with password hashing.
- **Role-Based Access Control:** Separate permissions for Admin and Staff users.
- **Dashboard:** Overview of policyholders, premium collections, and pending amounts.
- **Policyholder Management:** Add, view, update, and manage policyholder records.
- **Installment Management:** Automatically generate monthly premium installments and track their payment status.
- **Payment Management:** Record payments, validate installment amounts, and generate unique receipt numbers.
- **Reports:** View collection statistics and policy-type summaries.
- **Data Persistence:** Store application data in a MySQL database.
- **Secure API Access:** Protect application routes using JWT authentication.

## Technologies Used

### Frontend
- HTML5
- CSS3
- JavaScript
- Fetch API

### Backend
- Node.js
- Express.js
- REST API

### Database
- MySQL

### Authentication & Security
- JSON Web Tokens (JWT)
- bcrypt password hashing
- HTTP-only refresh-token cookies

### Development Tools
- Visual Studio Code
- Postman
- Git and GitHub

## Project Structure

```text
PremiumCollect/
│
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── script.js
│
├── backend/
│   ├── config/
│   │   └── db.js
│   ├── middleware/
│   │   └── auth.js
│   ├── createAdmin.js
│   ├── server.js
│   ├── package.json
│   └── package-lock.json
│
├── database/
│   └── schema.sql
│
├── .gitignore
└── README.md
```

## Installation and Setup

Follow these steps to run PremiumCollect locally.

### 1. Clone the Repository

```bash
git clone https://github.com/josh-tha23/PremiumCollect.git
```

### 2. Navigate to the Project Folder

```bash
cd PremiumCollect
```

### 3. Install Backend Dependencies

```bash
cd backend
npm install
```

### 4. Configure Environment Variables

Create a `.env` file inside the `backend/` directory and configure the following variables:

```env
DB_HOST=localhost
DB_USER=your_mysql_username
DB_PASSWORD=your_mysql_password
DB_NAME=premiumcollect_db
DB_PORT=3306

JWT_SECRET=your_private_jwt_secret

ADMIN_NAME=System Admin
ADMIN_EMAIL=admin@premiumcollect.com
ADMIN_PASSWORD=your_admin_password
```

### 5. Set Up the Database
Open and execute database/schema.sql in MySQL Workbench on a fresh database.

### 6. Create the Admin Account

After setting up the database and configuring the environment variables, run the following command from the `backend/` directory:

```bash
node createAdmin.js
```

This script checks whether the configured Admin email already exists. If not, it creates an Admin account with a securely hashed password.

The Admin can then log in using the email and password configured in the `.env` file.

### 7. Start the Backend Server
```bash
node server.js
```

The backend will run at:
`http://localhost:5000`

### 8. Open the Frontend

Open `frontend/index.html` using the VS Code Live Server extension.

The frontend will be available at:
`http://127.0.0.1:5500/frontend/index.html`

## Database Overview

PremiumCollect uses MySQL to store and manage application data.

The application uses a database named `premiumcollect_db`, which contains the following tables:

### 1. Users
- Stores Admin and Staff account details.
- Maintains user roles and authentication information.

### 2. Policyholders
- Stores customer information and insurance policy details.
- Records premium amounts and installment schedules.
- Tracks which user created each policyholder record.

### 3. Installments
- Stores individual premium installment details.
- Maintains installment numbers, amounts and due dates.
- Tracks payment status (Pending, Paid or Overdue).

### 4. Payments
- Stores payment transaction details.
- Maintains payment dates, methods and unique receipt numbers.
- Links payments to their corresponding policyholders and installments.

### 5. Refresh Sessions
- Stores hashed refresh-token information.
- Maintains session expiry details for authentication management.

### Database Relationships

- One policyholder can have multiple installments.
- Each installment can have one associated payment.
- Users can be associated with the policyholders they create.
- Payments can be associated with the staff or admin who records them.

## Security and Access Control

PremiumCollect implements several security measures to protect application data and user accounts.
- Passwords are securely hashed using bcrypt.
- JWT authentication is used to protect API endpoints.
- Refresh tokens are stored as hashes in the database and managed through HTTP-only cookies.
- Role-based access control restricts certain operations to Admin users.
- SQL queries use parameterized statements to help prevent SQL injection.
- Environment variables are used to keep sensitive configuration details private.

## Usage

1. Start the backend server.
2. Open the frontend using VS Code Live Server.
3. Log in using the Admin account created during setup.
4. Use the dashboard to monitor policyholders, collections, and pending amounts.

### Admin
- Manage policyholder records.
- View payment and collection reports.
- Access administrative operations.

### Staff
- Register and view policyholders.
- Generate and manage installments.
- Record premium payments and generate receipts.

### Payment Management
- Select a policyholder.
- Choose the pending installment.
- Record the payment using an available payment method.
- View the generated receipt number and payment details.

## Project Status
PremiumCollect is a full-stack web development project with its core features implemented.

### Completed
- User authentication and role-based access control.
- Policyholder management.
- Automatic installment generation.
- Payment recording and receipt number generation.
- Dashboard and collection reports.
- MySQL database integration.
- JWT authentication and refresh-token management.
- Database schema documentation.

### Remaining Improvements
- Complete final testing and validation.
- Deploy the frontend and backend.
- Configure a production database.
- Containerize the application using Docker.
- Record the project demonstration and prepare submission documentation.