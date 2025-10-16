import localDB from './localDb';

export interface Employee {
  id: string;
  name: string;
  joiningDate: string;
  age: number;
  area: string;
  salary: number;
  jobTimeFrom: string;
  jobTimeTo: string;
  status: 'active' | 'inactive';
  totalLeaves: number;
}

// Fetch all employees
export const fetchEmployees = async (): Promise<Employee[]> => {
  try {
    return await localDB.getEmployees();
  } catch (error) {
    console.error('Error fetching employees:', error);
    throw error;
  }
};

// Create a new employee
export const createEmployee = async (employeeData: Omit<Employee, 'id' | 'status'>): Promise<string> => {
  try {
    const id = await localDB.addEmployee({
      ...employeeData,
      status: 'active', // Default status for new employees
      totalLeaves: employeeData.totalLeaves || 0
    });
    return id;
  } catch (error) {
    console.error('Error creating employee:', error);
    throw error;
  }
};

// Update an employee
export const updateEmployee = async (id: string, employeeData: Partial<Employee>): Promise<void> => {
  try {
    await localDB.updateEmployee(id, employeeData);
  } catch (error) {
    console.error('Error updating employee:', error);
    throw error;
  }
};

// Delete an employee
export const deleteEmployee = async (id: string): Promise<void> => {
  try {
    await localDB.deleteEmployee(id);
  } catch (error) {
    console.error('Error deleting employee:', error);
    throw error;
  }
};

// Toggle employee status (active/inactive)
export const toggleEmployeeStatus = async (id: string, currentStatus: string): Promise<void> => {
  try {
    await localDB.updateEmployee(id, {
      status: currentStatus === 'active' ? 'inactive' : 'active' as const
    });
  } catch (error) {
    console.error('Error toggling employee status:', error);
    throw error;
  }
};

// Fetch attendance for a specific date
export const fetchAttendance = async (date: string) => {
  try {
    return await localDB.getAttendance(date);
  } catch (error) {
    console.error('Error fetching attendance:', error);
    throw error;
  }
};

// Mark attendance
export const markAttendance = async (employeeId: string, status: string, date: string) => {
  try {
    return await localDB.markAttendance({
      employeeId,
      status: status as 'present' | 'absent' | 'half-day' | 'leave',
      date,
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Error marking attendance:', error);
    throw error;
  }
};
