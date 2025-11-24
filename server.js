/**
 * server.js
 * Backend handling API requests and Database interactions.
 * Uses SQLite to create/manage 'pos.db'.
 */

const express = require('express');
const sqlite3 = require('sqlite3').verbose();
const bodyParser = require('body-parser');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = 3000;

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, '.'))); 

// --- DATABASE SETUP (pos.db) ---
const db = new sqlite3.Database('./pos.db', (err) => {
    if (err) console.error('Error opening database ' + err.message);
    else console.log('Connected to the pos.db SQLite database.');
});

// Initialize Tables
db.serialize(() => {
    // Products Table
    db.run(`CREATE TABLE IF NOT EXISTS products (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        price REAL NOT NULL,
        category TEXT,
        image TEXT,
        stock INTEGER DEFAULT 50
    )`);
    
    // Sales Table
    db.run(`CREATE TABLE IF NOT EXISTS sales (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        total_amount REAL NOT NULL,
        items TEXT NOT NULL,
        payment_method TEXT DEFAULT 'Cash',
        date DATETIME DEFAULT CURRENT_TIMESTAMP
    )`);

    // Settings Table
    db.run(`CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT
    )`);

    // Users Table
    db.run(`CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        role TEXT NOT NULL,
        name TEXT
    )`);

    // Migrations
    db.run("ALTER TABLE products ADD COLUMN stock INTEGER DEFAULT 50", () => {});
    db.run("ALTER TABLE sales ADD COLUMN payment_method TEXT DEFAULT 'Cash'", () => {});

    // Seed Data
    db.get("SELECT count(*) as count FROM products", (err, row) => {
        if (row.count === 0) {
            console.log("Seeding initial products...");
            const stmt = db.prepare("INSERT INTO products (name, price, category, image, stock) VALUES (?, ?, ?, ?, ?)");
            const products = [
                ["Espresso", 250, "Coffee", "https://images.unsplash.com/photo-1510707577719-e5c170a696db?auto=format&fit=crop&w=150&q=80", 15],
                ["Cappuccino", 350, "Coffee", "https://images.unsplash.com/photo-1572442388796-11668a67e53d?auto=format&fit=crop&w=150&q=80", 40],
                ["Latte", 400, "Coffee", "https://images.unsplash.com/photo-1593456986521-f852b9b628d9?auto=format&fit=crop&w=150&q=80", 50],
                ["Croissant", 200, "Bakery", "https://images.unsplash.com/photo-1555507036-ab1f40388085?auto=format&fit=crop&w=150&q=80", 8],
                ["Blueberry Muffin", 275, "Bakery", "https://images.unsplash.com/photo-1607958996333-41aef7caefaa?auto=format&fit=crop&w=150&q=80", 25],
                ["Iced Tea", 225, "Drinks", "https://images.unsplash.com/photo-1556679343-c7306c1976bc?auto=format&fit=crop&w=150&q=80", 60]
            ];
            products.forEach(p => stmt.run(p));
            stmt.finalize();
        }
    });

    // Seed Default Settings
    const defaultSettings = [
        { key: 'store_name', value: 'DUKA POS' },
        { key: 'store_address', value: 'Nairobi, Kenya' },
        { key: 'store_phone', value: '+254 700 000000' },
        { key: 'tax_rate', value: '16' },
        { key: 'currency', value: 'Ksh' }
    ];
    const settingsStmt = db.prepare("INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)");
    defaultSettings.forEach(s => settingsStmt.run(s.key, s.value));
    settingsStmt.finalize();

    // Seed Users
    db.get("SELECT count(*) as count FROM users", (err, row) => {
        if (row.count === 0) {
            console.log("Seeding default users...");
            const stmt = db.prepare("INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)");
            stmt.run("admin", "123", "admin", "Admin User");
            stmt.run("cashier", "123", "cashier", "John Doe");
            stmt.finalize();
        }
    });
});

// --- API ROUTES ---

// Login Endpoint
app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    db.get("SELECT id, username, role, name FROM users WHERE username = ? AND password = ?", [username, password], (err, row) => {
        if (err) return res.status(500).json({ error: err.message });
        if (row) {
            res.json({ message: "success", user: row });
        } else {
            res.status(401).json({ message: "Invalid credentials" });
        }
    });
});

// Users Management (NEW)
app.get('/api/users', (req, res) => {
    db.all("SELECT id, username, role, name FROM users", [], (err, rows) => {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success", "data": rows });
    });
});

app.post('/api/users', (req, res) => {
    const { username, password, role, name } = req.body;
    db.run("INSERT INTO users (username, password, role, name) VALUES (?, ?, ?, ?)", 
        [username, password, role, name], function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success", "id": this.lastID });
    });
});

app.delete('/api/users/:id', (req, res) => {
    db.run("DELETE FROM users WHERE id=?", req.params.id, function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success" });
    });
});

// Products
app.get('/api/products', (req, res) => {
    db.all("SELECT * FROM products", [], (err, rows) => {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success", "data": rows });
    });
});

app.post('/api/products', (req, res) => {
    const { name, price, category, image, stock } = req.body;
    db.run("INSERT INTO products (name, price, category, image, stock) VALUES (?, ?, ?, ?, ?)", 
        [name, price, category, image, stock || 0], function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success", "id": this.lastID });
    });
});

app.put('/api/products/:id', (req, res) => {
    const { name, price, category, image, stock } = req.body;
    db.run("UPDATE products SET name=?, price=?, category=?, image=?, stock=? WHERE id=?", 
        [name, price, category, image, stock, req.params.id], function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success" });
    });
});

app.delete('/api/products/:id', (req, res) => {
    db.run("DELETE FROM products WHERE id=?", req.params.id, function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success" });
    });
});

app.patch('/api/products/:id/stock', (req, res) => {
    const { stock } = req.body;
    db.run("UPDATE products SET stock=? WHERE id=?", [stock, req.params.id], function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success" });
    });
});

// Sales
app.get('/api/sales', (req, res) => {
    db.all("SELECT * FROM sales ORDER BY date DESC", [], (err, rows) => {
        if (err) return res.status(400).json({ "error": err.message });
        res.json({ "message": "success", "data": rows });
    });
});

app.post('/api/checkout', (req, res) => {
    const { cart, total, paymentMethod } = req.body;
    const itemsJson = JSON.stringify(cart);
    db.run("INSERT INTO sales (total_amount, items, payment_method) VALUES (?, ?, ?)", 
        [total, itemsJson, paymentMethod || 'Cash'], function (err) {
        if (err) return res.status(400).json({ "error": err.message });
        const saleId = this.lastID;
        const stmt = db.prepare("UPDATE products SET stock = stock - ? WHERE id = ?");
        cart.forEach(item => stmt.run(item.qty, item.id));
        stmt.finalize();
        res.json({ "message": "success", "data": itemsJson, "id": saleId });
    });
});

// Settings
app.get('/api/settings', (req, res) => {
    db.all("SELECT * FROM settings", [], (err, rows) => {
        if (err) return res.status(400).json({ "error": err.message });
        const settingsObj = rows.reduce((acc, curr) => ({...acc, [curr.key]: curr.value}), {});
        res.json({ "message": "success", "data": settingsObj });
    });
});

app.post('/api/settings', (req, res) => {
    const settings = req.body;
    db.serialize(() => {
        db.run("BEGIN TRANSACTION");
        const stmt = db.prepare("INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)");
        Object.keys(settings).forEach(key => stmt.run(key, String(settings[key])));
        stmt.finalize();
        db.run("COMMIT", (err) => {
            if (err) return res.status(400).json({ "error": err.message });
            res.json({ "message": "success" });
        });
    });
});

app.listen(PORT, () => {
    console.log(`Server running on http://localhost:${PORT}`);
});