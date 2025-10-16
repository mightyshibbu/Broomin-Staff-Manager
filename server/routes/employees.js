const express = require('express');
const router = express.Router();
const db = require('../config/db');

// ✅ Get all employees
router.get('/', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM employees ORDER BY name');
    res.json(rows);
  } catch (error) {
    console.error('Error fetching employees:', error);
    res.status(500).json({ error: 'Failed to fetch employees', details: error.message });
  }
});

// ✅ Get employee by ID
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    if (rows.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    res.json(rows[0]);
  } catch (error) {
    console.error('Error fetching employee:', error);
    res.status(500).json({ error: 'Error fetching employee', details: error.message });
  }
});

// ✅ Create new employee
router.post('/', async (req, res) => {
  const { 
    id,
    name, 
    age, 
    place, 
    salary = 0,
    job_time_from = '09:00:00',
    job_time_to = '18:00:00',
    joining_date,
    total_leaves = 0,
    status = 'active',
    contact,
    image_url
  } = req.body;

  // Generate a new ID if not provided
  const employeeId = id || `EMP${Math.floor(1000 + Math.random() * 9000)}`;
  
  if (!name || !place || !joining_date) {
    return res.status(400).json({ 
      error: 'Name, place, and joining date are required' 
    });
  }

  try {
    await db.query(
      `INSERT INTO employees (
        id, name, age, place, salary, job_time_from, job_time_to, 
        joining_date, total_leaves, status, contact, image_url
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        employeeId,
        name,
        age || null,
        place,
        salary,
        job_time_from,
        job_time_to,
        joining_date,
        total_leaves,
        status,
        contact || null,
        image_url || null
      ]
    );
    
    const [employee] = await db.query('SELECT * FROM employees WHERE id = ?', [employeeId]);
    res.status(201).json(employee[0]);
  } catch (error) {
    console.error('Error creating employee:', error);
    res.status(500).json({ 
      error: 'Error creating employee', 
      details: error.message,
      code: error.code
    });
  }
});

// ✅ Update employee
router.put('/:id', async (req, res) => {
  const { 
    name, 
    age, 
    place, 
    salary, 
    job_time_from, 
    jobTimeFrom,
    job_time_to,
    jobTimeTo,
    joining_date,
    joiningDate,
    total_leaves,
    totalLeaves,
    status
  } = req.body;
  
  const jobTimeFromFinal = jobTimeFrom || job_time_from;
  const jobTimeToFinal = jobTimeTo || job_time_to;
  const joiningDateFinal = joiningDate || joining_date;
  const totalLeavesFinal = totalLeaves || total_leaves;
  
  try {
    const [existing] = await db.query('SELECT id FROM employees WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }
    
    const formattedJoiningDate = joiningDateFinal 
      ? new Date(joiningDateFinal).toISOString().split('T')[0]
      : null;
    
    await db.query(
      `UPDATE employees SET 
        name = COALESCE(?, name),
        age = COALESCE(?, age),
        place = COALESCE(?, place),
        salary = COALESCE(?, salary),
        job_time_from = COALESCE(?, job_time_from),
        job_time_to = COALESCE(?, job_time_to),
        joining_date = COALESCE(?, joining_date),
        total_leaves = COALESCE(?, total_leaves),
        status = COALESCE(?, status),
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ?`,
      [
        name, 
        age, 
        place, 
        salary, 
        jobTimeFromFinal, 
        jobTimeToFinal, 
        formattedJoiningDate, 
        totalLeavesFinal, 
        status, 
        req.params.id
      ]
    );
    
    const [employee] = await db.query('SELECT * FROM employees WHERE id = ?', [req.params.id]);
    res.json(employee[0]);
  } catch (error) {
    console.error('Error updating employee:', error);
    res.status(500).json({ error: 'Error updating employee', details: error.message });
  }
});

// ✅ Delete employee
router.delete('/:id', async (req, res) => {
  try {
    const [existing] = await db.query('SELECT id FROM employees WHERE id = ?', [req.params.id]);
    if (existing.length === 0) {
      return res.status(404).json({ error: 'Employee not found' });
    }

    // Hard delete attendance and employee record
    await db.query('DELETE FROM attendance WHERE employee_id = ?', [req.params.id]);
    await db.query('DELETE FROM employees WHERE id = ?', [req.params.id]);
    
    res.status(204).send();
  } catch (error) {
    console.error('Error deleting employee:', error);
    res.status(500).json({ error: 'Error deleting employee', details: error.message });
  }
});

// ✅ Get employee salaries for a given month
router.get('/salaries/monthly', async (req, res) => {
  const { year, month } = req.query;
  
  if (!year || !month) {
    return res.status(400).json({ error: 'Year and month are required' });
  }

  try {
    const startDate = `${year}-${month.padStart(2, '0')}-01`;
    const lastDay = new Date(parseInt(year), parseInt(month), 0).getDate();
    const endDate = `${year}-${month.padStart(2, '0')}-${lastDay}`;

    const [employees] = await db.query(
      `SELECT 
        e.id,
        e.name,
        e.salary,
        COUNT(CASE WHEN a.status = 'Present' THEN 1 END) as present_days,
        COUNT(CASE WHEN a.status IN ('FH','SH') THEN 1 END) as half_days,
        COUNT(a.status) as total_working_days
      FROM employees e
      LEFT JOIN attendance a ON e.id = a.employee_id 
        AND a.date BETWEEN ? AND ?
      WHERE e.status = 'active'
      GROUP BY e.id, e.name, e.salary
      ORDER BY e.name`,
      [startDate, endDate]
    );

    const salaries = employees.map(employee => {
      const workingDays = new Date(parseInt(year), parseInt(month), 0).getDate();
      const dailyRate = employee.salary / workingDays;
      const presentAmount = employee.present_days * dailyRate;
      const halfDayAmount = employee.half_days * dailyRate * 0.5;
      const netSalary = presentAmount + halfDayAmount;

      return {
        id: employee.id,
        name: employee.name,
        workingDays,
        presentDays: employee.present_days,
        halfDays: employee.half_days,
        dailyRate: parseFloat(dailyRate.toFixed(2)),
        salary: employee.salary,
        netSalary: Math.round(netSalary * 100) / 100
      };
    });

    res.json(salaries);
  } catch (error) {
    console.error('Error calculating salaries:', error);
    res.status(500).json({ error: 'Error calculating salaries', details: error.message });
  }
});

module.exports = router;
