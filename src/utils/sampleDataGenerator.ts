import { format, isWeekend } from 'date-fns';
import { markAttendance } from '@/services/attendance';
import { fetchEmployees } from '@/services/api';
import { toast } from 'sonner';

export const generateSampleAttendanceData = async () => {
  try {
    const employees = await fetchEmployees();
    if (employees.length === 0) {
      toast.error('No employees found. Please add employees first.');
      return false;
    }

    const today = new Date();
    const currentMonth = today.getMonth();
    const currentYear = today.getFullYear();
    
    // Generate data for the last 30 days
    for (let i = 0; i < 30; i++) {
      const date = new Date(currentYear, currentMonth, today.getDate() - i);
      const formattedDate = format(date, 'yyyy-MM-dd');
      
      for (const employee of employees) {
        // Randomly determine status (80% present, 5% half-day, 5% leave, 10% absent)
        const rand = Math.random();
        let status: 'present' | 'absent' | 'half-day' | 'leave';
        
        if (rand < 0.8) status = 'present';
        else if (rand < 0.85) status = 'half-day';
        else if (rand < 0.9) status = 'leave';
        else status = 'absent';
        
        // Skip weekends for leave/absent (to be more realistic)
        if (isWeekend(date) && (status === 'leave' || status === 'absent')) {
          status = 'present';
        }
        
        // Create attendance record
        await markAttendance({
          employee_id: employee.id,
          date: formattedDate,
          status,
          check_in: status !== 'absent' ? '09:00' : undefined,
          check_out: status === 'present' ? '18:00' : status === 'half-day' ? '13:00' : undefined
        });
        
        // Add a small delay to avoid overwhelming the database
        await new Promise(resolve => setTimeout(resolve, 10));
      }
    }
    
    toast.success('Sample attendance data added successfully!');
    return true;
  } catch (error) {
    console.error('Error generating sample data:', error);
    toast.error('Failed to generate sample data');
    return false;
  }
};

export const clearAllAttendanceData = async () => {
  // This is a placeholder - you'll need to implement this based on your database
  // For IndexedDB, you would need to use the localDB service to clear the attendance store
  console.warn('clearAllAttendanceData not implemented');
  return false;
};