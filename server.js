// shop-manager-backend/server.js
const express = require("express");
const cors = require("cors");
const sqlite3 = require("sqlite3").verbose();

const app = express();
const PORT = 3000;

app.use(cors());
app.use(express.json());

// --- Database Setup ---
// Creates/opens the database file
const db = new sqlite3.Database("./shop_management.db", (err) => {
  if (err) {
    console.error("Database connection error:", err.message);
  } else {
    console.log("Connected to the shop_management database.");
    initializeDatabaseTables();
  }
});

function initializeDatabaseTables() {
  db.serialize(() => {
    // Inventory Table
    db.run(`
            CREATE TABLE IF NOT EXISTS inventory (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                name TEXT NOT NULL,
                price REAL NOT NULL,
                quantity INTEGER NOT NULL
            )
        `);
    // Sales Table
    db.run(`
            CREATE TABLE IF NOT EXISTS sales (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                item_id INTEGER,
                quantity_sold INTEGER NOT NULL,
                sale_date TEXT NOT NULL,
                FOREIGN KEY(item_id) REFERENCES inventory(id)
            )
        `);
    console.log("Database tables initialized.");
  });
}

// --- API Endpoints ---

// 1. ADD NEW INVENTORY ITEM
app.post("/inventory", (req, res) => {
  const { name, price, quantity } = req.body;
  const sql = "INSERT INTO inventory (name, price, quantity) VALUES (?, ?, ?)";
  db.run(sql, [name, price, quantity], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    res.status(201).json({ id: this.lastID, name, price, quantity });
  });
});

// 2. GET ALL INVENTORY
app.get("/inventory", (req, res) => {
  db.all("SELECT * FROM inventory", [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});

// 3. RECORD A SALE (AND UPDATE INVENTORY)
app.post("/sale", (req, res) => {
  const { itemId, quantitySold } = req.body;
  const saleDate = new Date().toISOString();

  // Begin Transaction
  db.run("BEGIN TRANSACTION");

  // a) Insert into Sales
  db.run(
    "INSERT INTO sales (item_id, quantity_sold, sale_date) VALUES (?, ?, ?)",
    [itemId, quantitySold, saleDate],
    function (err) {
      if (err) {
        db.run("ROLLBACK");
        return res
          .status(500)
          .json({ error: "Failed to record sale: " + err.message });
      }

      // b) Update Inventory (decrement stock)
      db.run(
        "UPDATE inventory SET quantity = quantity - ? WHERE id = ?",
        [quantitySold, itemId],
        function (err) {
          if (err) {
            db.run("ROLLBACK");
            return res
              .status(500)
              .json({ error: "Failed to update inventory: " + err.message });
          }
          db.run("COMMIT");
          res.status(201).json({
            message: "Sale recorded and inventory updated.",
            saleId: this.lastID,
          });
        }
      );
    }
  );
});

// 4. ANALYSIS: MOST SOLD ITEM
app.get("/analysis/most-sold", (req, res) => {
  // SQL to aggregate total quantity sold per item and order them
  const sql = `
        SELECT 
            i.name, 
            SUM(s.quantity_sold) AS total_sold 
        FROM sales s
        JOIN inventory i ON s.item_id = i.id
        GROUP BY i.name
        ORDER BY total_sold DESC
        LIMIT 5; -- Show top 5
    `;

  db.all(sql, [], (err, rows) => {
    if (err) return res.status(500).json({ error: err.message });
    res.json(rows);
  });
});
// --- In shop-manager-backend/server.js ---

// 6. DEDUCT INVENTORY (For corrections)
app.post("/inventory/deduct", (req, res) => {
  const { itemId, quantityDeducted } = req.body;
  const sql = "UPDATE inventory SET quantity = quantity - ? WHERE id = ?";

  db.run(sql, [quantityDeducted, itemId], function (err) {
    if (err) return res.status(500).json({ error: err.message });
    if (this.changes === 0) {
      return res.status(404).json({ error: "Item not found." });
    }
    res.json({ message: "Stock successfully deducted." });
  });
});
// 5. SIMPLE LOGIN (DUMMY AUTH)
app.post("/login", (req, res) => {
  const { username, password } = req.body;
  // In a real app, you would check a user table and hash the password.
  if (username === "admin" && password === "password") {
    // Return a simple token or success status
    return res.json({
      success: true,
      token: "fake-jwt-token",
      username: "admin",
    });
  }
  res.status(401).json({ success: false, message: "Invalid credentials" });
});

// Start Server
app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  // You MUST use your local IP address in the React Native app, e.g., http://192.168.1.5:3000
});
