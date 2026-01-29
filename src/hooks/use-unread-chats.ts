
'use client';

import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, where } from 'firebase/firestore';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { ChatChannel } from '@/lib/types';
import { useMemo } from 'react';

export function useUnreadChats() {
    const firestore = useFirestore();

    const unreadChatsQuery = useMemoFirebase(() => {
        if (!firestore) return null;
        return query(
            collection(firestore, 'chat_channels'),
            where('isPublic', '==', true),
            where('hasUnreadAdminMessages', '==', true)
        );
    }, [firestore]);

    const { data: unreadChats, isLoading } = useCollection<ChatChannel>(unreadChatsQuery);

    const unreadCount = useMemo(() => unreadChats?.length ?? 0, [unreadChats]);

    return { unreadCount, isLoading };
}
