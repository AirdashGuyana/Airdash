
'use client';

import { addDoc, collection, serverTimestamp } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { User } from 'firebase/auth';

interface LogActivityProps {
  firestore: Firestore | null;
  user: User | null;
  action: 'create' | 'update' | 'delete' | 'toggle status' | 'login';
  entityType: 'User' | 'Customer' | 'Transaction';
  entityId: string;
  details?: string;
}

/**
 * Logs a user activity to the 'activity_logs' collection in Firestore.
 * This is a non-blocking operation.
 * @param {LogActivityProps} props - The properties for the log entry.
 */
export const logActivity = ({ firestore, user, action, entityType, entityId, details }: LogActivityProps): void => {
  if (!firestore || !user) {
    console.warn('Cannot log activity: Firestore or user not available.');
    return;
  }

  const logData = {
    adminId: user.uid,
    adminName: user.displayName || 'Unknown Admin',
    action,
    entityType,
    entityId,
    details: details || '',
    timestamp: serverTimestamp(),
  };

  addDoc(collection(firestore, 'activity_logs'), logData).catch(error => {
    console.error('Failed to write activity log:', error);
    // We don't throw or show a toast here to avoid interrupting the user's main action.
  });
};
