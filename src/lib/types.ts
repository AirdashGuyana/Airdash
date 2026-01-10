export interface User {
  id: string;
  name: string;
  email: string;
  // role: 'ADMIN' | 'EDITOR'; // This is removed as it's not the source of truth
  status: 'ACTIVE' | 'DISABLED';
  avatar?: string;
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

export interface AdminRole {
    id: string;
    // You can add properties here if the admin role document needs to store more data
}
