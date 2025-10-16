const mysql = require('mysql2/promise');
require('dotenv').config();

const sampleUsers = [
  ['EMP001', 'Rahul Sharma', 'Housekeeping', '9876543210', 'https://example.com/rahul.jpg'],
  ['EMP002', 'Priya Patel', 'Kitchen', '8765432109', 'https://example.com/priya.jpg'],
  ['EMP003', 'Amit Singh', 'Security', '7654321098', 'https://example.com/amit.jpg'],
  ['EMP004', 'Neha Gupta', 'Housekeeping', '6543210987', 'https://example.com/neha.jpg'],
  ['EMP005', 'Vikram Mehta', 'Maintenance', '9432109876', 'https://example.com/vikram.jpg'],
  ['EMP006', 'Ananya Reddy', 'Laundry', '8321098765', 'https://example.com/ananya.jpg'],
  ['EMP007', 'Rohan Kapoor', 'Front Desk', '7210987654', 'https://example.com/rohan.jpg'],
  ['EMP008', 'Sneha Iyer', 'Kitchen', '6109876543', 'https://example.com/sneha.jpg'],
  ['EMP009', 'Arjun Malhotra', 'Security', '5098765432', 'https://example.com/arjun.jpg'],
  ['EMP010', 'Meera Joshi', 'Housekeeping', '4987654321', 'https://example.com/meera.jpg']
];
async function initializeDatabase() {
  let connection;
  try {
    // Connect to MySQL server
    connection = await mysql.createConnection({
      host: process.env.DB_HOST || 'mysql',
      user: process.env.DB_USER || 'broomin_user',
      password: process.env.DB_PASSWORD || 'broomin_password',
      port: process.env.DB_PORT || 3306,
      multipleStatements: true
    });

    console.log('✅ Connected to MySQL server');

    // Create database if not exists
    await connection.query(`CREATE DATABASE IF NOT EXISTS \`${process.env.DB_NAME || 'broomin'}\`;`);
    console.log(`✅ Database ${process.env.DB_NAME || 'broomin'} created/verified`);

    // Switch to the database
    await connection.query(`USE \`${process.env.DB_NAME || 'broomin'}\`;`);

    // Create employees table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS employees (
        id VARCHAR(20) PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        age INT,
        place VARCHAR(100),
        salary DECIMAL(10,2) DEFAULT 0,
        job_time_from TIME,
        job_time_to TIME,
        joining_date DATE,
        total_leaves INT DEFAULT 0,
        status VARCHAR(20) DEFAULT 'active',
        contact VARCHAR(20),
        image_url VARCHAR(255),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Create attendance table
    await connection.query(`
      CREATE TABLE IF NOT EXISTS attendance (
        id INT AUTO_INCREMENT PRIMARY KEY,
        employee_id VARCHAR(20) NOT NULL,
        date DATE NOT NULL,
        status ENUM('Present', 'Absent', 'FH', 'SH') NOT NULL,
        check_in TIME,
        check_out TIME,
        notes TEXT,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        FOREIGN KEY (employee_id) REFERENCES employees(id) ON DELETE CASCADE,
        UNIQUE KEY unique_attendance (employee_id, date)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
    `);

    // Insert sample employees if none exist
    const [rows] = await connection.query('SELECT COUNT(*) as count FROM employees');
    if (rows[0].count === 0) {
      // Convert sample users to employees format
      const sampleEmployees = sampleUsers.map(([id, name, area, contact, image_url]) => ([
        id,
        name,
        null, // age
        area, // using area as place
        0,    // default salary
        '09:00:00', // default job_time_from
        '18:00:00', // default job_time_to
        new Date().toISOString().split('T')[0], // today as joining date
        0,    // total_leaves
        'active',
        contact,
        image_url
      ]));

      await connection.query(
        `INSERT IGNORE INTO employees 
        (id, name, age, place, salary, job_time_from, job_time_to, joining_date, total_leaves, status, contact, image_url) 
        VALUES ?`,
        [sampleEmployees]
      );
      console.log(`✅ Inserted ${sampleEmployees.length} sample employees`);
    }

    console.log('✅ Database initialization complete');

  } catch (error) {
    console.error('❌ Error initializing database:', error);
    throw error;
  } finally {
    if (connection) await connection.end();
  }
}

// Export the function for use in server.js
module.exports = { initializeDatabase };

// Only run this script directly when invoked via command line
if (require.main === module) {
  initializeDatabase()
    .then(() => {
      console.log('✅ Database initialization completed successfully');
      process.exit(0);
    })
    .catch((error) => {
      console.error('❌ Failed to initialize database:', error);
      process.exit(1);
    });
}