import React, { useState, useEffect, useCallback } from 'react';
import { format, startOfMonth, endOfMonth, eachDayOfInterval, isWeekend, addMonths, subMonths } from 'date-fns';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Calendar } from '@/components/ui/calendar';
import { CalendarIcon, ChevronLeft, ChevronRight, Search, Loader2 } from 'lucide-react';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { cn, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';
import { fetchEmployees, Employee } from '@/services/api';
import { getAttendanceByDate } from '@/services/attendance';
import { generateSampleAttendanceData } from '@/utils/sampleDataGenerator';

interface SalaryData {
  id: string; 
  name: string;
  presentDays: number;
  halfDays: number;
  leaveDays: number;
  dailyRate: number;
  allocatedLeaves: number;
  effectiveWorkingDays: number;
  salary: number;          // Monthly salary
  netSalary: number;       // Calculated net salary
  status?: 'active' | 'inactive';
  workingDays: number;     // Total working days in month
}

const SalariesTab: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [currentDate, setCurrentDate] = useState<Date>(new Date());
  const [salaries, setSalaries] = useState<SalaryData[]>([]);
  const [filter, setFilter] = useState('');
  const [employees, setEmployees] = useState<any[]>([]);
  const [attendanceData, setAttendanceData] = useState<Record<string, any>>({});

  // Fetch all employees
  const fetchEmployeeData = async () => {
    try {
      const data = await fetchEmployees();
      setEmployees(data);
      return data;
    } catch (error) {
      toast.error('Failed to load employee data');
      return [];
    }
  };

  // Add sample attendance data using the generator utility
  const addSampleAttendance = async () => {
    setLoading(true);
    try {
      const success = await generateSampleAttendanceData();
      if (success) {
        // Refresh the data after generating sample data
        await fetchAttendanceForMonth(currentDate);
      }
    } catch (error) {
      console.error('Error in addSampleAttendance:', error);
      toast.error('Failed to add sample data');
    } finally {
      setLoading(false);
    }
  };

  // Fetch attendance for a specific month
  const fetchAttendanceForMonth = async (date: Date) => {
    const month = date.getMonth() + 1; // JavaScript months are 0-indexed
    const year = date.getFullYear();
    
    try {
      console.log(`Fetching attendance for ${month}/${year}`);
      
      // Get start and end of month
      const startDate = new Date(year, month - 1, 1);
      const endDate = new Date(year, month, 0);
      
      // Format dates as YYYY-MM-DD
      const formatDate = (d: Date) => d.toISOString().split('T')[0];
      const start = formatDate(startDate);
      const end = formatDate(endDate);
      
      console.log(`Date range: ${start} to ${end}`);
      
      // Get all dates in the month
      const daysInMonth = eachDayOfInterval({ start: startDate, end: endDate });
      console.log(`Checking ${daysInMonth.length} days in month`);
      
      // Fetch attendance for each day in the month
      const allAttendanceRecords = [];
      
      for (const day of daysInMonth) {
        const formattedDate = format(day, 'yyyy-MM-dd');
        console.log(`Fetching attendance for date: ${formattedDate}`);
        
        try {
          const dayRecords = await getAttendanceByDate(formattedDate);
          console.log(`Found ${dayRecords.length} records for ${formattedDate}`);
          
          if (dayRecords.length > 0) {
            console.log('Sample record:', JSON.stringify(dayRecords[0], null, 2));
            allAttendanceRecords.push(...dayRecords);
          }
        } catch (error) {
          console.error(`Error fetching attendance for ${formattedDate}:`, error);
        }
      }
      
      console.log(`Total records fetched: ${allAttendanceRecords.length}`);
      
      // Transform the data into a date-based structure with employee ID as key
      const attendanceByDate: Record<string, any[]> = {};
      
      allAttendanceRecords.forEach((record) => {
        // Use either date or attendanceDate field, whichever exists
        const recordDate = record.date || record.attendanceDate;
        if (!recordDate) {
          console.warn('Record missing date field:', record);
          return;
        }
        
        // Normalize the date format to YYYY-MM-DD
        const normalizedDate = format(new Date(recordDate), 'yyyy-MM-dd');
        
        if (!attendanceByDate[normalizedDate]) {
          attendanceByDate[normalizedDate] = [];
        }
        
        attendanceByDate[normalizedDate].push({
          ...record,
          // Handle both employee_id and employeeId fields
          employee_id: record.employee_id?.toString() || record.employeeId?.toString() || ''
        });
      });
      
      console.log(`Processed ${allAttendanceRecords.length} records into ${Object.keys(attendanceByDate).length} unique dates`);
      
      if (Object.keys(attendanceByDate).length > 0) {
        console.log('Sample attendance data by date:', Object.entries(attendanceByDate)[0]);
      } else {
        console.log('No attendance data available for the selected month');
        // Show a toast to inform the user
        toast.info('No attendance records found for the selected month');
      }
      
      setAttendanceData(attendanceByDate);
      return attendanceByDate;
    } catch (error) {
      console.error('Error fetching monthly attendance:', error);
      toast.error('Failed to load attendance data');
      return {};
    }
  };




  // Calculate working days in a month (excluding weekends)
  const getWorkingDaysInMonth = (date: Date): number => {
    const start = startOfMonth(date);
    const end = endOfMonth(date);
    const days = eachDayOfInterval({ start, end });
    return days.filter(day => !isWeekend(day)).length;
  };

  // Calculate salaries based on attendance and allocated leaves
  const calculateSalaries = (employees: Employee[], attendanceData: Record<string, any[]>): SalaryData[] => {
    const start = startOfMonth(currentDate);
    const end = endOfMonth(currentDate);
    const totalWorkingDays = getWorkingDaysInMonth(currentDate);
    
    // Flatten attendance data into a single array of records
    const allAttendance = Object.values(attendanceData).flat();
    
    return employees.map(employee => {
      let presentDays = 0;
      let halfDays = 0;
      let leaveDays = 0;
      
      // Get all attendance records for this employee
      const allEmployeeAttendance = allAttendance.filter(record => {
        const recordId = record.employee_id?.toString() || '';
        const employeeId = employee.id?.toString() || '';
        return recordId === employeeId || 
               recordId === `EMP${employeeId}` ||
               `EMP${recordId}` === employeeId;
      });
      
      // Process each attendance record for this employee
      allEmployeeAttendance.forEach(record => {
        const date = new Date(record.date);
        if (isWeekend(date)) return; // Skip weekends
        
        if (record.status === 'present') {
          presentDays++;
        } else if (record.status === 'half_day') {
          halfDays++;
        } else if (record.status === 'absent' || record.status === 'leave') {
          leaveDays++;
        }
      });
      
      // Calculate working days after deducting allocated leaves
      const allocatedLeaves = employee.totalLeaves || 0;
      const effectiveWorkingDays = Math.max(0, totalWorkingDays - allocatedLeaves);
      
      // Calculate daily rate based on effective working days
      const dailyRate = effectiveWorkingDays > 0 ? (employee.salary / effectiveWorkingDays) : 0;
      
      // Calculate net salary based on actual attendance
      const presentAmount = presentDays * dailyRate;
      const halfDayAmount = halfDays * dailyRate * 0.5;
      const netSalary = presentAmount + halfDayAmount;
      
      return {
        id: employee.id,
        name: employee.name,
        presentDays,
        halfDays,
        leaveDays,
        allocatedLeaves,
        effectiveWorkingDays,
        dailyRate: parseFloat(dailyRate.toFixed(2)),
        salary: employee.salary,
        netSalary: Math.round(netSalary * 100) / 100,
        status: employee.status,
        workingDays: totalWorkingDays
      };
    });
  };

  // Fetch all necessary data
  const fetchSalaries = useCallback(async (date: Date) => {
    const monthKey = format(date, 'yyyy-MM');
    
    try {
      setLoading(true);
      
      // Fetch employees if not already loaded
      const empData = employees.length > 0 ? employees : await fetchEmployeeData();
      
      // Only fetch active employees
      const activeEmployees = empData.filter((emp: any) => emp.status === 'active');
      
      // Fetch attendance data for the entire month
      const monthlyAttendance = await fetchAttendanceForMonth(date);
      
      // Calculate salaries with the fetched attendance data
      const calculatedSalaries = calculateSalaries(activeEmployees, monthlyAttendance);
      setSalaries(calculatedSalaries);
      
    } catch (error) {
      toast.error('Failed to load salary data');
    } finally {
      setLoading(false);
    }
  }, [employees]);

  // Refresh data when month changes
  useEffect(() => {
    const controller = new AbortController();
    
    // Only fetch if we have a valid date
    if (currentDate) {
      fetchSalaries(currentDate);
    }
    
    return () => {
      controller.abort();
    };
  }, [currentDate, fetchSalaries]);

  const handlePreviousMonth = () => {
    setCurrentDate(subMonths(currentDate, 1));
  };

  const handleNextMonth = () => {
    // Don't allow going beyond current month
    const now = new Date();
    if (startOfMonth(currentDate).getTime() >= startOfMonth(now).getTime()) {
      return;
    }
    setCurrentDate(addMonths(currentDate, 1));
  };

  const handleCurrentMonth = () => {
    setCurrentDate(new Date());
  };

  const filteredSalaries = salaries.filter(employee =>
    employee.name.toLowerCase().includes(filter.toLowerCase()) ||
    employee.id.toString().includes(filter)
  );

  const totalNetSalary = salaries.reduce((sum, emp) => sum + emp.netSalary, 0);
  return (
    <TabsContent value="salaries" className="p-4">
      <div className="mb-6">
        <div className="flex items-center justify-between mb-4">
        <h2 className="text-2xl font-bold">Employee Salaries</h2>
        <Button 
          variant="outline" 
          onClick={addSampleAttendance}
          disabled={loading}
        >
          {loading ? (
            <>
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
              Adding Data...
            </>
          ) : (
            'Add Sample Data'
          )}
        </Button>
          <div className="flex items-center space-x-2">
            <Button variant="outline" size="sm" onClick={handlePreviousMonth}>
              Previous
            </Button>
            <Button variant="outline" size="sm" onClick={handleCurrentMonth}>
              Current Month
            </Button>
            <Button 
              variant="outline" 
              size="sm" 
              onClick={handleNextMonth}
              disabled={startOfMonth(currentDate).getTime() >= startOfMonth(new Date()).getTime()}
            >
              Next
            </Button>
            <span className="text-sm font-medium">
              {format(currentDate, 'MMMM yyyy')}
            </span>
          </div>
        </div>

        <div className="flex justify-between items-center mb-4">
          <div className="w-64">
            <Input
              placeholder="Search by name or ID..."
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
          <div className="text-right">
            <span className="font-medium">Total Payout: </span>
            <span className="font-bold">₹{totalNetSalary.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
          </div>
        </div>
      </div>

      <div className="overflow-x-auto rounded-md border">
        {loading ? (
          <div className="flex justify-center items-center p-8">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-2">Loading salary data...</span>
          </div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="bg-gray-50 dark:bg-gray-800">
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Emp ID
                </th>
                <th className="px-6 py-3 text-left text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Name
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Working Days
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Allocated Leaves
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Present
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Half Days
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Leave Days
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Daily Rate
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Monthly Salary
                </th>
                <th className="px-6 py-3 text-center text-xs font-medium text-gray-500 dark:text-gray-400 uppercase tracking-wider">
                  Net Salary
                </th>
              </tr>
            </thead>
            <tbody className="bg-white dark:bg-gray-900 divide-y divide-gray-200 dark:divide-gray-700">
              {filteredSalaries.length > 0 ? (
                filteredSalaries.map((employee) => (
                  <tr key={employee.id} className="hover:bg-gray-50 dark:hover:bg-gray-800">
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-gray-900 dark:text-gray-100">
                      {employee.id}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-gray-900 dark:text-gray-100">
                      {employee.name}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      {employee.workingDays}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      {employee.allocatedLeaves}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      {employee.presentDays}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      {employee.halfDays}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      {employee.leaveDays}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      ₹{employee.dailyRate.toFixed(2)}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm text-center text-gray-500 dark:text-gray-400">
                      ₹{employee.salary.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                    <td className="px-6 py-4 whitespace-nowrap text-sm font-medium text-center text-green-600 dark:text-green-400">
                      ₹{employee.netSalary.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={8} className="px-6 py-4 text-center text-sm text-gray-500 dark:text-gray-400">
                    {salaries.length === 0 ? 'No salary data available' : 'No matching employees found'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </TabsContent>
  );
};

export default SalariesTab;
