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

interface AttendanceRecord {
  id: string;
  employeeId: string;
  date: string;
  status: 'present' | 'absent' | 'half-day' | 'leave';
  timestamp: string;
  checkIn?: string;
  checkOut?: string;
}

class LocalDB {
  private dbName = 'BroominDB';
  private dbVersion = 1;
  private db: IDBDatabase | null = null;

  async init() {
    return new Promise<IDBDatabase>((resolve, reject) => {
      const request = indexedDB.open(this.dbName, this.dbVersion);

      request.onerror = () => {
        console.error('Error opening database');
        reject('Error opening database');
      };

      request.onsuccess = (event) => {
        this.db = (event.target as IDBOpenDBRequest).result;
        resolve(this.db);
      };

      request.onupgradeneeded = (event) => {
        const db = (event.target as IDBOpenDBRequest).result;
        
        // Create employees store
        if (!db.objectStoreNames.contains('employees')) {
          const store = db.createObjectStore('employees', { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
        }

        // Create attendance store
        if (!db.objectStoreNames.contains('attendance')) {
          const store = db.createObjectStore('attendance', { keyPath: 'id' });
          store.createIndex('employeeId', 'employeeId', { unique: false });
          store.createIndex('date', 'date', { unique: false });
        }
      };
    });
  }

  // Employee CRUD operations
  async getEmployees(): Promise<Employee[]> {
    return this.getAll('employees');
  }

  async getEmployee(id: string): Promise<Employee | undefined> {
    return this.get('employees', id);
  }

  async addEmployee(employee: Omit<Employee, 'id'>): Promise<string> {
    const id = crypto.randomUUID();
    await this.add('employees', { ...employee, id });
    return id;
  }

  async updateEmployee(id: string, updates: Partial<Employee>): Promise<void> {
    const employee = await this.getEmployee(id);
    if (employee) {
      await this.put('employees', { ...employee, ...updates });
    }
  }

  async deleteEmployee(id: string): Promise<void> {
    await this.delete('employees', id);
  }

  // Attendance operations
  async getAttendance(date: string): Promise<AttendanceRecord[]> {
    const tx = (this.db as IDBDatabase).transaction(['attendance'], 'readonly');
    const store = tx.objectStore('attendance');
    const index = store.index('date');
    return new Promise((resolve) => {
      const request = index.getAll(date);
      request.onsuccess = () => resolve(request.result || []);
    });
  }

  async markAttendance(record: Omit<AttendanceRecord, 'id'>): Promise<string> {
    const id = crypto.randomUUID();
    await this.add('attendance', { ...record, id });
    return id;
  }

  // Generic DB operations
  private async getAll(storeName: string): Promise<any[]> {
    return new Promise((resolve) => {
      const tx = (this.db as IDBDatabase).transaction([storeName], 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.getAll();
      request.onsuccess = () => resolve(request.result || []);
    });
  }

  private async get(storeName: string, id: string): Promise<any> {
    return new Promise((resolve) => {
      const tx = (this.db as IDBDatabase).transaction([storeName], 'readonly');
      const store = tx.objectStore(storeName);
      const request = store.get(id);
      request.onsuccess = () => resolve(request.result);
    });
  }

  private async add(storeName: string, item: any): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = (this.db as IDBDatabase).transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.add(item);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private async put(storeName: string, item: any): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = (this.db as IDBDatabase).transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.put(item);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }

  private async delete(storeName: string, id: string): Promise<void> {
    return new Promise((resolve, reject) => {
      const tx = (this.db as IDBDatabase).transaction([storeName], 'readwrite');
      const store = tx.objectStore(storeName);
      const request = store.delete(id);
      request.onsuccess = () => resolve();
      request.onerror = () => reject(request.error);
    });
  }
}

// Create and initialize a singleton instance
const localDB = new LocalDB();
localDB.init().catch(console.error);

export default localDB;
