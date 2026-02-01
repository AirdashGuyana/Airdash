
'use client';

import { addDoc, collection, serverTimestamp, doc, setDoc } from 'firebase/firestore';
import { Firestore } from 'firebase/firestore';
import { User } from 'firebase/auth';
import { v4 as uuidv4 } from 'uuid';

interface LogActivityProps {
  firestore: Firestore | null;
  user: User | null;
  action: 'create' | 'update' | 'delete' | 'toggle status' | 'login';
  entityType: 'User' | 'Customer' | 'Transaction' | 'Billing';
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
  
  const logId = uuidv4();

  const logData = {
    id: logId,
    adminId: user.uid,
    adminName: user.displayName || user.email || 'Unknown Admin',
    action,
    entityType,
    entityId,
    details: details || '',
    timestamp: serverTimestamp(),
  };

  const logRef = doc(firestore, 'activity_logs', logId);

  setDoc(logRef, logData).catch(error => {
    console.error('Failed to write activity log:', error);
    // We don't throw or show a toast here to avoid interrupting the user's main action.
  });
};
