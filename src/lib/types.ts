export interface User {
  id: string;
  name: string;
  email: string;
  role: 'ADMIN' | 'EDITOR';
  status: 'ACTIVE' | 'DISABLED';
  avatar?: string; // made optional
  roleId?: string;
  isEnabled?: boolean;
  username?: string;
}

export interface ActivityLog {
  id: string;
  adminId: string;
  adminName:string;
  action: string;
  timestamp: string;
  details?: string;
}

export interface Customer {
  id: string;
  name: string;
  address: string;
  idType: 'ID' | 'PASSPORT' | 'DRIVERS';
  tin: string;
  sdNumber: string;
  createdAt?: {
    seconds: number;
    nanoseconds: number;
  }
}
