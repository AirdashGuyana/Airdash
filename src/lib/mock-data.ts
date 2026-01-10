import type { User, ActivityLog } from './types';

export const mockUsers: User[] = [
  { id: '1', name: 'Admin User', email: 'admin@adroit.com', role: 'ADMIN', status: 'ACTIVE', avatar: 'https://picsum.photos/seed/1/40/40' },
  { id: '2', name: 'Editor User', email: 'editor@adroit.com', role: 'EDITOR', status: 'ACTIVE', avatar: 'https://picsum.photos/seed/2/40/40' },
  { id: '3', name: 'Charlie Brown', email: 'charlie.brown@example.com', role: 'EDITOR', status: 'ACTIVE', avatar: 'https://picsum.photos/seed/3/40/40' },
  { id: '4', name: 'Diana Prince', email: 'diana.prince@example.com', role: 'EDITOR', status: 'DISABLED', avatar: 'https://picsum.photos/seed/4/40/40' },
  { id: '5', name: 'Ethan Hunt', email: 'ethan.hunt@example.com', role: 'EDITOR', status: 'ACTIVE', avatar: 'https://picsum.photos/seed/5/40/40' },
];

export const mockActivityLogs: ActivityLog[] = [
  { id: 'log1', adminId: '1', adminName: 'Admin User', action: 'Created user', details: 'charlie.brown@example.com', timestamp: new Date(Date.now() - 1000 * 60 * 5).toISOString() },
  { id: 'log2', adminId: '2', adminName: 'Editor User', action: 'Updated article', details: 'ID: #12345', timestamp: new Date(Date.now() - 1000 * 60 * 25).toISOString() },
  { id: 'log3', adminId: '1', adminName: 'Admin User', action: 'Disabled user', details: 'diana.prince@example.com', timestamp: new Date(Date.now() - 1000 * 60 * 60 * 2).toISOString() },
  { id: 'log4', adminId: '1', adminName: 'Admin User', action: 'Logged in', timestamp: new Date(Date.now() - 1000 * 60 * 60 * 3).toISOString() },
  { id: 'log5', adminId: '2', adminName: 'Editor User', action: 'Logged out', timestamp: new Date(Date.now() - 1000 * 60 * 60 * 5).toISOString() },
];
