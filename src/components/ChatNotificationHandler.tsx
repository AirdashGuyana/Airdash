
'use client';

import { useUnreadChats } from '@/hooks/use-unread-chats';
import { useFirestore, useMemoFirebase } from '@/firebase';
import { useDoc } from '@/firebase/firestore/use-doc';
import { doc } from 'firebase/firestore';
import { CompanyProfile } from '@/lib/types';
import { useEffect, useRef } from 'react';

export function ChatNotificationHandler() {
    const firestore = useFirestore();
    const { unreadCount } = useUnreadChats();
    
    const companyProfileRef = useMemoFirebase(() => firestore ? doc(firestore, 'company_profile', 'main') : null, [firestore]);
    const { data: companyProfile } = useDoc<CompanyProfile>(companyProfileRef);

    const previousCount = useRef(unreadCount);
    const audioRef = useRef<HTMLAudioElement | null>(null);

    useEffect(() => {
        if (companyProfile?.notificationSoundUrl) {
            if (!audioRef.current) {
                audioRef.current = new Audio(companyProfile.notificationSoundUrl);
                audioRef.current.volume = 0.5;
            } else {
                if (audioRef.current.src !== companyProfile.notificationSoundUrl) {
                    audioRef.current.src = companyProfile.notificationSoundUrl;
                }
            }
        }
    }, [companyProfile?.notificationSoundUrl]);

    useEffect(() => {
        // Only play sound if the count increases
        if (unreadCount > previousCount.current) {
            audioRef.current?.play().catch(e => console.error("Error playing notification sound:", e));
        }
        // Update previous count regardless
        previousCount.current = unreadCount;
    }, [unreadCount]);

    return null; // This component doesn't render anything
}
