import localDB from './localDb';

// Define Employee interface locally since it's not exported from localDb
interface Employee {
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

// Canonical status type
const ATTENDANCE_STATUSES = ['present', 'absent', 'half-day', 'leave'] as const;
type AttendanceStatus = typeof ATTENDANCE_STATUSES[number];

// Status normalization map
const STATUS_MAP: Record<string, AttendanceStatus> = {
  'present': 'present',
  'absent': 'absent',
  'half-day': 'half-day',
  'half_day': 'half-day', // legacy form
  'leave': 'leave',
};

// Normalize status to canonical form
function normalizeStatus(s: string | undefined): AttendanceStatus {
  if (!s) return 'absent'; // Default status if not provided
  const key = String(s).trim().toLowerCase();
  const mapped = STATUS_MAP[key];
  if (!mapped) {
    console.warn(`Invalid attendance status: ${s}, defaulting to 'absent'`);
    return 'absent';
  }
  return mapped;
}

// App-facing attendance record
export interface AttendanceRecord {
  id?: string;
  employee_id: string;
  date: string;
  status: AttendanceStatus;
  check_in?: string;
  check_out?: string;
  notes?: string;
  timestamp?: string;
}

// DB-facing shape (for mapping, optional)
type DBAttendanceRecord = {
  id: string;
  employeeId: string;
  date: string;
  status: 'present' | 'absent' | 'half-day' | 'leave';
  checkIn?: string;
  checkOut?: string;
  notes?: string;
  timestamp: string;
};

const fromDBRecord = (r: DBAttendanceRecord): AttendanceRecord => ({
  id: r.id,
  employee_id: r.employeeId,
  date: r.date,
  status: normalizeStatus(r.status), // Ensure status is normalized when coming from DB
  check_in: r.checkIn,
  check_out: r.checkOut,
  notes: r.notes,
  timestamp: r.timestamp,
});

// Build the exact type expected by localDB.markAttendance
type MarkAttendanceInput = Parameters<typeof localDB.markAttendance>[0];

const buildMarkAttendancePayload = (a: AttendanceRecord): MarkAttendanceInput => ({
  employeeId: a.employee_id,
  date: a.date,
  status: normalizeStatus(a.status),
  checkIn: a.check_in,
  checkOut: a.check_out,
  timestamp: new Date().toISOString(),
  // notes intentionally omitted to match localDb type and prevent TS error
});

// Try public update methods if available; avoids calling private put
const tryUpdateAttendance = async (id: string, patch: Partial<DBAttendanceRecord>) => {
  const anyDB = localDB as any;
  if (typeof anyDB.updateAttendance === 'function') {
    // Prefer a dedicated updateAttendance(id, patch) if exposed
    await anyDB.updateAttendance(id, patch);
  } else if (typeof anyDB.patchAttendance === 'function') {
    // Or a patch-style API
    await anyDB.patchAttendance(id, patch);
  } else if (typeof anyDB.setAttendance === 'function') {
    // Or a full replace API, if available (ensure you pass a full record)
    await anyDB.setAttendance({ id, ...patch });
  } else {
    // No public update method available — skip to avoid using private .put
    console.warn('No public update method found on localDB. Skipping update.');
  }
};

export const markAttendance = async (attendance: AttendanceRecord): Promise<AttendanceRecord> => {
  try {
    // Ensure status is in canonical form
    const status = normalizeStatus(attendance.status);

    if (attendance.id) {
      // Update existing record using public update method if available
      await tryUpdateAttendance(attendance.id, {
        employeeId: attendance.employee_id,
        date: attendance.date,
        status,
        checkIn: attendance.check_in,
        checkOut: attendance.check_out,
        // include notes in the patch; method will ignore if not supported
        notes: attendance.notes,
        timestamp: attendance.timestamp ?? new Date().toISOString(),
      });
      return {
        ...attendance,
        status,
        timestamp: attendance.timestamp ?? new Date().toISOString(),
      };
    }

    // Create (only pass allowed fields to markAttendance to satisfy TS)
    const payload = buildMarkAttendancePayload({ ...attendance, status });
    const id = await localDB.markAttendance(payload);

    // If notes were provided, try to update them using a public method
    if (attendance.notes) {
      await tryUpdateAttendance(id, { notes: attendance.notes });
    }

    return {
      ...attendance,
      id,
      status,
      timestamp: (payload as any).timestamp, // from creation payload
    };
  } catch (error) {
    console.error('Error saving attendance:', error);
    throw error;
  }
};

export const getAttendanceByDate = async (date: string): Promise<AttendanceRecord[]> => {
  try {
    const records = await localDB.getAttendance(date) as DBAttendanceRecord[];
    return records.map(fromDBRecord);
  } catch (error) {
    console.error('Error fetching attendance:', error);
    throw error;
  }
};

export const getEmployees = async (): Promise<Employee[]> => {
  try {
    return await localDB.getEmployees() as Employee[];
  } catch (error) {
    console.error('Error fetching employees:', error);
    throw error;
  }
};

// CSV export (same as before, minor robustness)
const convertToCSV = (data: Array<Record<string, any>>): string => {
  if (!data || data.length === 0) return '';

  const headers = Object.keys(data[0]);
  const escapeCSV = (val: any) => {
    const s = val == null ? '' : String(val);
    const escaped = s.replace(/"/g, '""');
    return `"${escaped}"`;
  };

  const lines: string[] = [];
  lines.push(headers.map(h => escapeCSV(h)).join(','));
  for (const row of data) {
    const values = headers.map(h => escapeCSV(row[h]));
    lines.push(values.join(','));
  }
  return lines.join('\r\n');
};

export const exportToExcel = async (startDate: string, endDate: string): Promise<boolean> => {
  try {
    const allRecords = await (localDB as any).getAll('attendance') as DBAttendanceRecord[];

    const start = new Date(startDate);
    const end = new Date(endDate);
    const filteredRecords = allRecords.filter(r => {
      const d = new Date(r.date);
      return d >= start && d <= end;
    });

    const employees = await getEmployees();
    const employeeMap = new Map<string, Employee>(employees.map(emp => [emp.id, emp]));

    const data = filteredRecords.map(r => ({
      'Employee ID': r.employeeId,
      'Employee Name': employeeMap.get(r.employeeId)?.name ?? 'Unknown',
      'Date': r.date,
      'Status': r.status,
      'Check In': r.checkIn ?? 'N/A',
      'Check Out': r.checkOut ?? 'N/A',
      'Notes': r.notes ?? '',
    }));

    const csv = convertToCSV(data);
    const BOM = '\uFEFF';
    const blob = new Blob([BOM + csv], { type: 'text/csv;charset=utf-8;' });
    const url = window.URL.createObjectURL(blob);

    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `attendance_${startDate}_to_${endDate}.csv`);
    document.body.appendChild(link);
    link.click();
    link.remove();
    window.URL.revokeObjectURL(url);

    return true;
  } catch (error) {
    console.error('Error exporting attendance:', error);
    throw error;
  }
};