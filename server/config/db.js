const Database = require('better-sqlite3');
const path = require('path');
require('dotenv').config();

// Use in-memory database for development, file-based for production
const dbPath = process.env.NODE_ENV === 'production' 
  ? path.join(process.cwd(), 'broomin.db') 
  : ':memory:';

// Initialize SQLite database
const db = new Database(dbPath);

// Enable foreign key constraints
db.pragma('foreign_keys = ON');

// Create a simple query function to maintain compatibility with existing code
const query = (sql, params = []) => {
  try {
    if (sql.trim().toLowerCase().startsWith('select')) {
      return db.prepare(sql).all(params);
    } else {
      const result = db.prepare(sql).run(params);
      return { insertId: result.lastInsertRowid, affectedRows: result.changes };
    }
  } catch (error) {
    console.error('Database error:', error);
    throw error;
  }
};

// For transactions
const transaction = (queries) => {
  try {
    db.exec('BEGIN');
    const results = queries.map(({ sql, params = [] }) => {
      const stmt = db.prepare(sql);
      if (sql.trim().toLowerCase().startsWith('select')) {
        return stmt.all(params);
      } else {
        return stmt.run(params);
      }
    });
    db.exec('COMMIT');
    return results;
  } catch (error) {
    db.exec('ROLLBACK');
    throw error;
  }
};

// Test the database connection
async function testConnection() {
  try {
    // Simple query to test the connection
    db.prepare('SELECT 1 as test').get();
    console.log('Successfully connected to the SQLite database');
  } catch (error) {
    console.error('Error connecting to the database:', error);
    throw error;
  }
}

// Initialize the database schema
function initializeDatabase() {
  // Create tables if they don't exist
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      area TEXT,
      contact TEXT,
      image_url TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS attendance (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      employee_id TEXT NOT NULL,
      date DATE NOT NULL,
      status TEXT CHECK(status IN ('present', 'absent', 'half_day', 'leave')) NOT NULL,
      check_in TIME,
      check_out TIME,
      notes TEXT,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
      FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
      UNIQUE (employee_id, date)
    );

    CREATE INDEX IF NOT EXISTS idx_attendance_employee_date ON attendance (employee_id, date);
    CREATE INDEX IF NOT EXISTS idx_attendance_date ON attendance (date);
  `);
  
  console.log('Database schema initialized');
}

// Test the connection and initialize database when this module is loaded
if (process.env.NODE_ENV !== 'test') {
  testConnection();
  initializeDatabase();
}

// Export the database connection and query function
module.exports = {
  db,
  query,
  testConnection,
  initializeDatabase
};
