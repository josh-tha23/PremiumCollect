function showSection(sectionId) {
    let selectedSection = document.getElementById(sectionId);
    if (!selectedSection) {
        sectionId = "dashboard";
        selectedSection = document.getElementById("dashboard");
    }
    let sections = document.querySelectorAll(".page-section");
    sections.forEach(function(section) {
        section.style.display = "none";
    });
    selectedSection.style.display = "block";
    localStorage.setItem("currentPage", sectionId);
    let title = document.getElementById("page-title");
    if (sectionId === "policyholders") {
        title.innerText = "Policy Holders";
    }
    else {
        title.innerText =sectionId.charAt(0).toUpperCase() + sectionId.slice(1);
    }
}
async function loadAppData() {
    await loadPolicyHolders();
    await loadInstallments();
    await loadPayments();

    displayPolicyHolders();
    updateDashboard();
    displayRecentPolicyHolders();
    loadPaymentPolicyHolders();
    displayPayments();
    displayInstallments();
    updateReports();
    displayPolicyTypeReport();
}
window.addEventListener("load", async function () {
    const token = sessionStorage.getItem("authToken");
    const savedUser = sessionStorage.getItem("loggedInUser");
    if (token && savedUser) {
        try {
            const user = JSON.parse(savedUser);
            updateRoleUI();
            document.getElementById("login-container").style.display = "none";
            document.querySelector(".sidebar").style.display = "block";
            document.querySelector(".main-content").style.display = "block";
            document.getElementById("logged-in-user").textContent = user.fullName + " (" + user.role + ")";
            const savedPage = localStorage.getItem("currentPage") || "dashboard";
            showSection(savedPage);
            await loadAppData();
        }catch (error) {
            sessionStorage.removeItem("authToken");
            sessionStorage.removeItem("loggedInUser");

            document.getElementById("login-container").style.display = "flex";
            document.querySelector(".sidebar").style.display = "none";
            document.querySelector(".main-content").style.display = "none";
        }
    }
    else {
        document.getElementById("login-container").style.display = "flex";
        document.querySelector(".sidebar").style.display = "none";
        document.querySelector(".main-content").style.display = "none";
    }
});
let policyHolders = [];
const API_BASE_URL = "http://127.0.0.1:5000/api";
function updateRoleUI() {
    const user = JSON.parse(
        sessionStorage.getItem("loggedInUser")
    );
    const reportsLink = document.getElementById("reports-nav");
    if (user && user.role === "staff") {
        reportsLink.style.display = "none";
    } else {
        reportsLink.style.display = "block";
    }
}
async function apiFetch(url, options = {}) {
    let token = sessionStorage.getItem("authToken");
    // First API request
    const headers = {
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`
    };

    let response = await fetch(url, {
        ...options,
        headers: headers,
        credentials: "include"
    });
    if (response.status === 401) {
        const refreshResponse = await fetch(
            `${API_BASE_URL}/refresh`,
            {
                method: "POST",
                credentials: "include"
            }
        );
        if (!refreshResponse.ok) {
            sessionStorage.removeItem("authToken");
            sessionStorage.removeItem("loggedInUser");
            document.getElementById("login-container").style.display = "flex";
            document.querySelector(".sidebar").style.display = "none";
            document.querySelector(".main-content").style.display = "none";
            throw new Error("Session expired. Please log in again.");
        }
        const refreshResult = await refreshResponse.json();
        token = refreshResult.token;
        sessionStorage.setItem("authToken", token);
        const retryHeaders = {
            ...(options.headers || {}),
            Authorization: `Bearer ${token}`
        };
        response = await fetch(url, {
            ...options,
            headers: retryHeaders,
            credentials: "include"
        });
    }
    return response;
}
const loginForm = document.getElementById("login-form");
loginForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    const email = document.getElementById("login-email").value.trim();
    const password = document.getElementById("login-password").value;
    const message = document.getElementById("login-message");
    try {
        const response = await fetch(`${API_BASE_URL}/login`, {
            method: "POST",
            credentials: "include",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                email: email,
                password: password
            })
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.message || "Login failed.");
        }
        sessionStorage.setItem("authToken", result.token);
        sessionStorage.setItem("loggedInUser", JSON.stringify(result.user));
        updateRoleUI();
        document.getElementById("login-container").style.display = "none";
        document.querySelector(".sidebar").style.display = "block";
        document.querySelector(".main-content").style.display = "block";

        message.textContent = "";
        document.getElementById("logged-in-user").textContent = result.user.fullName + " (" + result.user.role + ")";
        const savedPage = localStorage.getItem("currentPage") || "dashboard";
        showSection(savedPage);
        await loadAppData();
    }catch (error) {
        message.textContent = error.message;
    }
});

const logoutButton = document.getElementById("logout-btn");
logoutButton.addEventListener("click", async function () {
    try {
        await fetch(`${API_BASE_URL}/logout`, {
            method: "POST",
            credentials: "include"
        });
    }catch (error) {
        console.error("Logout request failed:", error);
    }finally {
        sessionStorage.removeItem("authToken");
        sessionStorage.removeItem("loggedInUser");
        localStorage.removeItem("currentPage");
        document.getElementById("login-container").style.display = "flex";
        document.querySelector(".sidebar").style.display = "none";
        document.querySelector(".main-content").style.display = "none";
        document.getElementById("login-form").reset();
        document.getElementById("login-message").textContent = "";
        document.getElementById("logout-modal").style.display = "flex";
    }
});
document.getElementById("close-logout-modal").addEventListener("click", function () {
    document.getElementById("logout-modal").style.display = "none";
});
async function loadPolicyHolders() {
    try {
        const response = await apiFetch(`${API_BASE_URL}/policyholders`);
        if (!response.ok) {
            throw new Error("Failed to load policyholders");
        }
        policyHolders = await response.json();
        console.log("Policyholders loaded from MySQL:", policyHolders);
    }catch (error) {
        console.error("Error loading policyholders:", error);
        alert("Could not load policyholders. Please check the backend.");
    }
}

let policyForm = document.getElementById("policy-form");
policyForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    let newPolicyHolder = {
        policyNumber: document.getElementById("policyId").value.trim().toUpperCase(),
        customerName: document.getElementById("customerName").value.trim(),
        email: document.getElementById("email").value.trim(),
        phone: document.getElementById("phone").value.trim(),
        policyType: document.getElementById("policyType").value,
        premiumAmount: Number(document.getElementById("premium").value),
        totalInstallments: Number(document.getElementById("installmentCount").value),
        firstDueDate: document.getElementById("firstDueDate").value
    };
    try {
        const response = await apiFetch(`${API_BASE_URL}/policyholders`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify(newPolicyHolder)
        });
        const result = await response.json();
        if (!response.ok) {
            throw new Error(result.message || "Failed to add policyholder");
        }
        alert(result.message);
        policyForm.reset();
        await loadPolicyHolders();
        displayPolicyHolders();
        updateDashboard();
        displayRecentPolicyHolders();
        loadPaymentPolicyHolders();
    }catch (error) {
        console.error("Add Policyholder Error:", error);
        alert(error.message);
    }
});
function displayPolicyHolders(holders = policyHolders) {
    let tableBody = document.getElementById("policy-table-body");
    tableBody.innerHTML = "";
    const user = JSON.parse(sessionStorage.getItem("loggedInUser"));
    const actionHeader = document.getElementById("action-header");
    if (actionHeader) {
        actionHeader.style.display = user && user.role === "admin" ? "" : "none";
    }
    holders.forEach(function(holder) {
        let row = document.createElement("tr");
        let values = [
            holder.policyId,
            holder.name,
            holder.email,
            holder.phone,
            holder.policyType,
            "₹" + holder.premium,
            holder.installments,
            holder.firstDueDate
        ];
        values.forEach(function(value) {
            let cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });
        // Show Delete button only for Admin
        if (user && user.role === "admin") {
            let actionCell = document.createElement("td");
            let editButton = document.createElement("button");
            editButton.textContent = "Edit";
            editButton.classList.add("edit-btn");
            editButton.addEventListener("click", function(){
                editPolicyHolder(holder.id);
            });
            actionCell.appendChild(editButton);
            let deleteButton = document.createElement("button");
            deleteButton.textContent = "Delete";
            deleteButton.classList.add("delete-btn");
            deleteButton.addEventListener("click", function() {
                openDeleteModal(holder.id, holder.name);
            });
            actionCell.appendChild(deleteButton);
            row.appendChild(actionCell);
        }   
        tableBody.appendChild(row);
    });
}
function editPolicyHolder(policyId) {
    const holder = policyHolders.find( h => Number(h.id) === Number(policyId));
    if (!holder) {
        alert("Policyholder not found.");
        return;
    }
    document.getElementById("edit-customerName").value = holder.name;
    document.getElementById("edit-email").value = holder.email;
    document.getElementById("edit-phone").value = holder.phone;
    document.getElementById("edit-policyType").value = holder.policyType;
    document.getElementById("edit-policy-form").dataset.policyId = holder.id;
    document.getElementById("edit-modal").style.display = "flex";
}

let selectedPolicyIdToDelete = null;

function openDeleteModal(policyId, customerName) {
    selectedPolicyIdToDelete = policyId;
    document.getElementById("delete-customer-name").textContent =customerName;
    document.getElementById("delete-modal").style.display = "flex";
}
// Cancel deletion
document.getElementById("cancel-delete-btn").addEventListener("click", function() {
    document.getElementById("delete-modal").style.display = "none";
    selectedPolicyIdToDelete = null;
});
// Confirm deletion
document.getElementById("confirm-delete-btn").addEventListener("click", async function() {
    if (selectedPolicyIdToDelete === null) {
        return;
    }
    const policyId = selectedPolicyIdToDelete;
    document.getElementById("delete-modal").style.display = "none";
    selectedPolicyIdToDelete = null;
    await deletePolicyHolder(policyId);
});
document.getElementById("cancel-edit").addEventListener("click", function() {
    document.getElementById("edit-modal").style.display = "none";
});
document.getElementById("edit-policy-form").addEventListener("submit", async function(event) {
    event.preventDefault();
    const policyId = this.dataset.policyId;
    const updatedData = {
        customerName: document.getElementById("edit-customerName").value.trim(),
        email: document.getElementById("edit-email").value.trim(),
        phone: document.getElementById("edit-phone").value.trim(),
        policyType: document.getElementById("edit-policyType").value
    };
    try {
        const response = await apiFetch(`${API_BASE_URL}/policyholders/${policyId}`,{
                method: "PUT",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify(updatedData)
            }
        );
        const result = await response.json();
        if (!response.ok) {
            alert(result.message || "Failed to update policyholder.");
            return;
        }
        alert("Policyholder updated successfully!");
        document.getElementById("edit-modal").style.display = "none";
        await loadAppData();
    } catch (error) {
        console.error("Update Policyholder Error:", error);
        alert("Unable to update policyholder. Please try again.");
    }
});
async function deletePolicyHolder(policyId) {
    // Only Admin can delete policyholders
    const user = JSON.parse(sessionStorage.getItem("loggedInUser"));
    if (!user || user.role !== "admin") {
        alert("You do not have permission to delete policyholders.");
        return;
    }
    //const confirmDelete = confirm("Are you sure you want to delete this policyholder?");if (!confirmDelete) {return;}
    try {
        const response = await apiFetch(`${API_BASE_URL}/policyholders/${policyId}`,{
            method: "DELETE"
        });
        const result = await response.json();
        if (!response.ok) {
            alert(result.message || "Failed to delete policyholder.");
            return;
        }
        alert("Policyholder deleted successfully!");
        await loadAppData();
    } catch (error) {
        console.error("Delete Policyholder Error:", error);
        alert("Unable to delete policyholder. Please try again.");
    }
}
let searchInput = document.getElementById("searchPolicy");
searchInput.addEventListener("input", function() {
    let searchValue = searchInput.value.toLowerCase();
    let filteredHolders = policyHolders.filter(function(holder) {
        return (
            holder.policyId.toLowerCase().includes(searchValue) ||
            holder.name.toLowerCase().includes(searchValue)
        );
    });
    displayPolicyHolders(filteredHolders);
});
function displayRecentPolicyHolders() {
    let recentTable = document.getElementById("recent-policy-table");
    recentTable.innerHTML = "";
    let recentHolders = policyHolders.slice(-5).reverse();
    recentHolders.forEach(function(holder) {
        let row = document.createElement("tr");
        let values = [
            holder.policyId,
            holder.name,
            holder.policyType,
            "₹" + holder.premium,
            holder.installments,
            "Active"
        ];
        values.forEach(function(value) {
            let cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });
        recentTable.appendChild(row);
    });
}
function loadPaymentPolicyHolders() {
    let dropdown = document.getElementById("payment-policy");
    dropdown.innerHTML = '<option value="">Select Policy Holder</option>';
    policyHolders.forEach(function(holder) {
        let option = document.createElement("option");
        option.value = holder.policyId;
        option.textContent = holder.policyId + " - " + holder.name;
        dropdown.appendChild(option);
    });
}
async function loadInstallments() {
    try {
        const response = await apiFetch(`${API_BASE_URL}/installments`);
        if (!response.ok) {
            throw new Error("Failed to load installments");
        }
        const data = await response.json();
        installments = data.map(function(item) {
            return {
                installmentId: item.installmentId,
                policyId: item.policyNumber,
                customerName: item.customerName,
                installmentNumber: item.installmentNumber,
                amount: Number(item.amount),
                dueDate: String(item.dueDate).slice(0, 10),
                status: item.status.charAt(0).toUpperCase() +
                        item.status.slice(1)
            };
        });
        console.log("Installments loaded:", installments);
    }catch (error) {
        console.error("Installment loading error:", error);
    }
}

async function loadPayments() {
    try {
        const response = await apiFetch(`${API_BASE_URL}/payments`);
        if (!response.ok) {
            throw new Error("Failed to load payments");
        }
        const data = await response.json();
        payments = data.map(function(payment) {
            return {
                paymentId: payment.paymentId,
                receiptNo: payment.receiptNumber,
                policyId: payment.policyNumber,
                customerName: payment.customerName,
                amount: Number(payment.amount),
                date: String(payment.paymentDate),
                method: payment.paymentMethod
            };
        });
        console.log("Payments loaded:", payments);
    }catch (error) {
        console.error("Payment loading error:", error);
    }
}
let payments = [];
// Generate receipt numbers for older payments
let updatedPayments = false;
payments.forEach(function(payment, index) {
    if (!payment.receiptNo) {
        payment.receiptNo = "PC-OLD-" + (index + 1);
        updatedPayments = true;
    }
});
if (updatedPayments) {
    localStorage.setItem("payments", JSON.stringify(payments));
}
let paymentForm = document.getElementById("payment-form");
paymentForm.addEventListener("submit", async function(event) {
    event.preventDefault();
    let selectedPolicyId = document.getElementById("payment-policy").value;
    let amount =  Number(document.getElementById("payment-amount").value);
    let paymentDate = document.getElementById("payment-date").value;
    let paymentMethod = document.getElementById("payment-method").value;
    try {
        const response = await fetch(`${API_BASE_URL}/payments`, {
            method: "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({
                policyNumber: selectedPolicyId,
                amount: amount,
                paymentDate: paymentDate,
                paymentMethod: paymentMethod
            })
        });
        const result = await response.json();
        if (!response.ok) {
            alert(result.message || "Payment failed.");
            return;
        }
        await loadPayments();
        await loadInstallments();

        displayPayments();
        displayInstallments();
        updateDashboard();
        updateReports();
        displayPolicyTypeReport();
        paymentForm.reset();
        alert("Payment recorded successfully!\nReceipt Number: " + result.receiptNumber );
    }
    catch (error) {
        console.error("Payment Error:", error);
        alert("Unable to connect to the backend. Please try again.");
    }
});
function displayPayments() {
    let tableBody = document.getElementById("payment-table-body");
    tableBody.innerHTML = "";
    payments.forEach(function(payment) {
        let row = document.createElement("tr");
        let values = [
            payment.receiptNo || "N/A", 
            payment.policyId,
            payment.customerName,
            "₹" + payment.amount,
            payment.date,
            payment.method
        ];
        values.forEach(function(value) {
            let cell = document.createElement("td");
            cell.textContent = value;
            row.appendChild(cell);
        });
        // Create View Receipt button
        let actionCell = document.createElement("td");
        let receiptButton = document.createElement("button");
        receiptButton.textContent = "View Receipt";
        receiptButton.addEventListener("click", function() {
            showReceipt(payment);
        });
        actionCell.appendChild(receiptButton);
        row.appendChild(actionCell);
        tableBody.appendChild(row);
    });
}
function showReceipt(payment) {
    document.getElementById("receipt-number").textContent = payment.receiptNo;
    document.getElementById("receipt-policy-id").textContent = payment.policyId;
    document.getElementById("receipt-customer").textContent = payment.customerName;
    document.getElementById("receipt-amount").textContent = payment.amount;
    document.getElementById("receipt-date").textContent = payment.date;
    document.getElementById("receipt-method").textContent = payment.method;
    document.getElementById("receipt-panel").style.display = "block";
}
function printReceipt(){
    window.print();
}
function closeReceipt() {
    document.getElementById("receipt-panel").style.display = "none";
}
function updateDashboard() {
    let totalHolders = policyHolders.length;
    let totalDue = policyHolders.reduce(function(total, holder) {
        return total + Number(holder.premium);
    }, 0);
    let totalCollected = payments.reduce(function(total, payment) {
        return total + Number(payment.amount);
    }, 0);
    let pendingAmount = totalDue - totalCollected;
    document.getElementById("total-policyholders").innerText = totalHolders;
    document.getElementById("total-premium").innerText = "₹" + totalCollected;
    document.getElementById("pending-payments").innerText = "₹" + pendingAmount;
}
function updateReports() {
    let totalPremium = policyHolders.reduce(function(total, holder) {
        return total + Number(holder.premium);
    }, 0);
    let totalCollected = payments.reduce(function(total, payment) {
        return total + Number(payment.amount);
    }, 0);
    let outstanding = totalPremium - totalCollected;
    document.getElementById("report-total-premium").textContent = "₹" + totalPremium.toFixed(2);
    document.getElementById("report-total-collected").textContent = "₹" + totalCollected.toFixed(2);
    document.getElementById("report-outstanding").textContent = "₹" + outstanding.toFixed(2);
    // Count installment statuses
    let paidCount = installments.filter(function(item) {
        return item.status === "Paid";
    }).length;
    let pendingCount = installments.filter(function(item) {
        return item.status === "Pending";
    }).length;
    let overdueCount = installments.filter(function(item) {
        return item.status === "Overdue";
    }).length;
    // Display installment counts
    document.getElementById("report-paid-count").textContent = paidCount;
    document.getElementById("report-pending-count").textContent = pendingCount;
    document.getElementById("report-overdue-count").textContent = overdueCount;
}

let installments =[];
function generateInstallments(holder) {
    let installmentAmount = Math.floor((holder.premium / holder.installments) * 100) / 100;
    let totalGenerated = 0;
    let firstDate = new Date(holder.firstDueDate + "T00:00:00");
    for (let i = 0; i < holder.installments; i++) {
        let amount;
        if (i === holder.installments - 1) {
            amount = Math.round(
                (holder.premium - totalGenerated) * 100
            ) / 100;
        } else {
            amount = installmentAmount;
        }
        let dueDate = new Date(firstDate);
        dueDate.setDate(1);
        dueDate.setMonth(firstDate.getMonth() + i);
        let originalDay = firstDate.getDate();
        let lastDay = new Date(dueDate.getFullYear(),dueDate.getMonth() + 1,0).getDate();
        dueDate.setDate(Math.min(originalDay, lastDay));
        let formattedDate =
            dueDate.getFullYear() + "-" +
            String(dueDate.getMonth() + 1).padStart(2, "0") + "-" +
            String(dueDate.getDate()).padStart(2, "0");
        let newInstallment = {
            policyId: holder.policyId,
            customerName: holder.name,
            installmentNumber: i + 1,
            amount: amount,
            dueDate: formattedDate,
            status: "Pending"
        };
        installments.push(newInstallment);
        totalGenerated += amount;
    }
    localStorage.setItem("installments", JSON.stringify(installments));
}
function generateMissingInstallments() {
    policyHolders.forEach(function(holder) {
        let alreadyExists = installments.some(function(item) {
            return item.policyId === holder.policyId;
        });
        if (!alreadyExists) {
            generateInstallments(holder);
        }
    });
}
function displayInstallments() {
    let tableBody = document.getElementById("installment-table-body");
    tableBody.innerHTML = "";
    installments.forEach(function(item) {
        // Check whether the installment is overdue
        if (item.status === "Pending") {
            let today = new Date();
            today.setHours(0, 0, 0, 0);
            let dueDate = new Date(item.dueDate + "T00:00:00");
            if (item.status !== "Paid") {
                if (dueDate < today) {
                    item.status = "Overdue";
                }
                else {
                    item.status = "Pending";
                }
            }
        }
        let row = document.createElement("tr");
        let values = [
            item.policyId,
            item.customerName,
            item.installmentNumber,
            "₹" + item.amount,
            item.dueDate,
            item.status
        ];
        values.forEach(function(value, index) {
            let cell = document.createElement("td");
            if (index === 5) {
                let badge = document.createElement("span");
                badge.textContent = value;
                badge.classList.add("status-badge");
                if (value === "Paid") {
                    badge.classList.add("status-paid");
                }
                else if (value === "Pending") {
                    badge.classList.add("status-pending");
                }
                else if (value === "Overdue") {
                    badge.classList.add("status-overdue");
                }
                cell.appendChild(badge);
            }
            else {
                cell.textContent = value;
            }
            row.appendChild(cell);
        });
        tableBody.appendChild(row);
    });
    localStorage.setItem("installments", JSON.stringify(installments));
}

function displayPolicyTypeReport() {
    let reportBody = document.getElementById("policy-type-report-body");
    reportBody.innerHTML = "";
    let policyTypes = {};
    policyHolders.forEach(function(holder) {
        let type = holder.policyType;
        if (!policyTypes[type]) {
            policyTypes[type] = {
                count: 0,
                collected: 0
            };
        }
        policyTypes[type].count++;
    });
    payments.forEach(function(payment) {
        let holder = policyHolders.find(function(item) {
            return item.policyId === payment.policyId;
        });
        if (holder) {
            policyTypes[holder.policyType].collected += Number(payment.amount);
        }
    });
    for (let type in policyTypes) {
        let row = document.createElement("tr");
        row.innerHTML = `
            <td>${type}</td>
            <td>${policyTypes[type].count}</td>
            <td>₹${policyTypes[type].collected.toFixed(2)}</td> `;
        reportBody.appendChild(row);
    }
}