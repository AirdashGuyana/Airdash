
'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageSquare, Send, X, User as UserIcon, Loader2, Trash2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth, useFirestore } from '@/firebase';
import { signInAnonymously, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, addDoc, setDoc, serverTimestamp, query, orderBy, onSnapshot, where, getDocs, updateDoc, writeBatch } from 'firebase/firestore';
import { ChatMessage, ChatChannel } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { useDebouncedCallback } from 'use-debounce';


const SESSION_STORAGE_KEY_USER_ID = 'public-chat-user-id';
const SESSION_STORAGE_KEY_CHANNEL_ID = 'public-chat-channel-id';
const SESSION_STORAGE_KEY_VISITOR_NAME = 'public-chat-visitor-name';

export function PublicChat() {
  const [isOpen, setIsOpen] = useState(false);
  const [step, setStep] = useState<'collect_name' | 'chat'>('collect_name');
  const [visitorName, setVisitorName] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [newMessage, setNewMessage] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [isConfirmCloseOpen, setIsConfirmCloseOpen] = useState(false);

  const [user, setUser] = useState<FirebaseUser | null>(null);
  const [channelId, setChannelId] = useState<string | null>(null);

  const auth = useAuth();
  const firestore = useFirestore();
  const { toast } = useToast();
  const scrollAreaRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!auth) return;
    
    const storedUserId = sessionStorage.getItem(SESSION_STORAGE_KEY_USER_ID);
    const storedChannelId = sessionStorage.getItem(SESSION_STORAGE_KEY_CHANNEL_ID);
    const storedVisitorName = sessionStorage.getItem(SESSION_STORAGE_KEY_VISITOR_NAME);
    
    if (storedChannelId && storedVisitorName) {
        setChannelId(storedChannelId);
        setVisitorName(storedVisitorName);
        setStep('chat');
    }

    const unsubscribe = onAuthStateChanged(auth, (authUser) => {
        if (authUser && authUser.isAnonymous) {
            if (storedUserId === authUser.uid) {
                setUser(authUser);
            } else {
                sessionStorage.removeItem(SESSION_STORAGE_KEY_CHANNEL_ID);
                sessionStorage.removeItem(SESSION_STORAGE_KEY_VISITOR_NAME);
                setUser(authUser);
            }
        } else {
            setUser(null);
        }
    });

    return () => unsubscribe();
  }, [auth]);

  useEffect(() => {
    if (scrollAreaRef.current) {
      scrollAreaRef.current.scrollTo({ top: scrollAreaRef.current.scrollHeight, behavior: 'smooth' });
    }
  }, [messages]);

  useEffect(() => {
    if (!channelId || !firestore) return;

    const messagesQuery = query(collection(firestore, `chat_channels/${channelId}/messages`), orderBy('createdAt', 'asc'));
    
    const unsubscribe = onSnapshot(messagesQuery, (snapshot) => {
      const msgs = snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() } as ChatMessage));
      setMessages(msgs);
    }, (error) => {
        console.error("Error fetching messages:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not load messages.'});
    });

    return () => unsubscribe();
  }, [channelId, firestore, toast]);


  const handleStartChat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!visitorName.trim() || !auth) return;

    setIsLoading(true);
    try {
        let authUser = user;
        if (!authUser) {
            const userCredential = await signInAnonymously(auth);
            authUser = userCredential.user;
            setUser(authUser);
            sessionStorage.setItem(SESSION_STORAGE_KEY_USER_ID, authUser.uid);
        }
        
        sessionStorage.setItem(SESSION_STORAGE_KEY_VISITOR_NAME, visitorName);
        setStep('chat');
    } catch (error) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not start chat session.' });
    } finally {
        setIsLoading(false);
    }
  };

  const debouncedStopTyping = useDebouncedCallback(() => {
    if (!firestore || !channelId) return;
    const channelRef = doc(firestore, 'chat_channels', channelId);
    updateDoc(channelRef, {
        visitorIsTyping: false,
    });
  }, 2000);

  const handleNewMessageChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const text = e.target.value;
    setNewMessage(text);
    
    if (!firestore || !channelId) return;

    updateDoc(doc(firestore, 'chat_channels', channelId), {
        visitorIsTyping: true,
        visitorTypingPreview: text
    });

    debouncedStopTyping();
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !firestore) return;

    setIsSending(true);
    const messageText = newMessage;
    setNewMessage('');
    debouncedStopTyping.cancel();

    try {
        let currentChannelId = channelId;
        if (!currentChannelId) {
            const newChannelRef = doc(collection(firestore, 'chat_channels'));
            const newChannel: Omit<ChatChannel, 'id'> = {
                name: `Visitor: ${visitorName}`,
                isPublic: true,
                publicVisitorName: visitorName,
                memberIds: [user.uid],
                createdAt: serverTimestamp(),
                lastMessageAt: serverTimestamp(),
                lastMessageText: messageText,
                lastMessageAuthor: visitorName,
                hasUnreadAdminMessages: true,
            };
            await setDoc(newChannelRef, newChannel);
            currentChannelId = newChannelRef.id;
            setChannelId(currentChannelId);
            sessionStorage.setItem(SESSION_STORAGE_KEY_CHANNEL_ID, currentChannelId);
        }

        const messageData: Omit<ChatMessage, 'id'> = {
            channelId: currentChannelId,
            authorId: user.uid,
            authorName: visitorName,
            text: messageText.trim(),
            createdAt: serverTimestamp(),
        };
        await addDoc(collection(firestore, `chat_channels/${currentChannelId}/messages`), messageData);

        const channelRef = doc(firestore, 'chat_channels', currentChannelId);
        await updateDoc(channelRef, {
            lastMessageText: messageText,
            lastMessageAt: serverTimestamp(),
            lastMessageAuthor: visitorName,
            hasUnreadAdminMessages: true,
            visitorIsTyping: false,
            visitorTypingPreview: ''
        });

    } catch(error) {
        console.error(error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not send message.' });
        setNewMessage(messageText);
    } finally {
        setIsSending(false);
    }
  };

  const handleCloseChat = () => {
    setIsConfirmCloseOpen(true);
  };

  const handleEndChatSession = async () => {
    if (!firestore || !channelId) {
        toast({ variant: 'destructive', title: 'Error', description: 'Could not end chat session.' });
        return;
    }
    
    setIsSending(true);
    try {
        const batch = writeBatch(firestore);

        const messagesRef = collection(firestore, `chat_channels/${channelId}/messages`);
        const messagesSnapshot = await getDocs(messagesRef);
        messagesSnapshot.forEach(doc => {
            batch.delete(doc.ref);
        });

        const channelRef = doc(firestore, 'chat_channels', channelId);
        batch.delete(channelRef);

        await batch.commit();

        sessionStorage.removeItem(SESSION_STORAGE_KEY_CHANNEL_ID);
        sessionStorage.removeItem(SESSION_STORAGE_KEY_VISITOR_NAME);
        
        setChannelId(null);
        setMessages([]);
        setStep('collect_name');
        setIsOpen(false);
        toast({ title: 'Chat Ended', description: 'Your chat session has been closed.' });
    } catch (error) {
        console.error("Error ending chat:", error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not end the chat session.' });
    } finally {
        setIsSending(false);
        setIsConfirmCloseOpen(false);
    }
  };


  if (!firestore) return null;

  return (
    <>
        <div className={cn(
            "fixed bottom-0 right-0 sm:bottom-4 sm:right-4 z-50 transition-all duration-300",
            isOpen 
                ? "opacity-100 translate-y-0" 
                : "opacity-0 translate-y-10 pointer-events-none"
        )}>
             <Card className="w-screen h-[75vh] rounded-b-none sm:rounded-lg sm:w-[380px] sm:h-[600px] flex flex-col shadow-2xl border-t sm:border">
                 <CardHeader className="flex flex-row items-center justify-between bg-primary text-primary-foreground p-4">
                     <div className="space-y-0.5">
                        <CardTitle className="text-lg">Live Chat Support</CardTitle>
                        <CardDescription className="text-primary-foreground/80 text-sm">We're here to help!</CardDescription>
                     </div>
                     <div className="flex items-center">
                        <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-destructive/80 hover:text-destructive-foreground" onClick={handleCloseChat} title="End Chat Session">
                            <Trash2 className="h-5 w-5" />
                        </Button>
                        <Button variant="ghost" size="icon" className="text-primary-foreground hover:bg-primary/80 hover:text-primary-foreground" onClick={() => setIsOpen(false)} title="Close Chat">
                            <X className="h-5 w-5" />
                        </Button>
                     </div>
                 </CardHeader>

                 {step === 'collect_name' ? (
                     <CardContent className="flex-1 flex flex-col items-center justify-center bg-background">
                        <form onSubmit={handleStartChat} className="w-full space-y-4 p-4">
                            <p className="text-sm text-muted-foreground text-center">Please enter your name to start chatting.</p>
                            <div className="relative">
                                <UserIcon className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                                <Input
                                    placeholder="Your Name"
                                    className="pl-8"
                                    value={visitorName}
                                    onChange={e => setVisitorName(e.target.value)}
                                    required
                                />
                            </div>
                            <Button type="submit" className="w-full" disabled={isLoading}>
                                {isLoading ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                                Start Chat
                            </Button>
                        </form>
                     </CardContent>
                 ) : (
                     <>
                        <ScrollArea className="flex-1 bg-background" viewportRef={scrollAreaRef}>
                            <div className="p-4 space-y-4">
                                {messages.map((msg) => (
                                    <div key={msg.id} className={cn(
                                        "flex w-full max-w-xs items-end gap-2",
                                        msg.authorId === user?.uid && "ml-auto flex-row-reverse"
                                    )}>
                                        <div className={cn(
                                            "rounded-lg px-3 py-2",
                                            msg.authorId === user?.uid 
                                                ? "bg-primary text-primary-foreground rounded-br-none" 
                                                : "bg-muted rounded-bl-none"
                                        )}>
                                            {msg.text && <p className="text-sm">{msg.text}</p>}
                                             <p className={cn(
                                                "text-xs mt-1",
                                                msg.authorId === user?.uid ? "text-primary-foreground/70" : "text-muted-foreground",
                                                "text-right"
                                            )}>
                                                {msg.createdAt ? formatDistanceToNow(msg.createdAt.toDate(), { addSuffix: true }) : ''}
                                            </p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                        <CardFooter className="p-2 border-t bg-background">
                             <form onSubmit={handleSendMessage} className="w-full flex items-center gap-2">
                                <Input
                                    placeholder="Type a message..."
                                    value={newMessage}
                                    onChange={handleNewMessageChange}
                                    autoComplete="off"
                                />
                                <Button type="submit" size="icon" disabled={isSending}>
                                    <Send className="h-4 w-4" />
                                </Button>
                            </form>
                        </CardFooter>
                     </>
                 )}
             </Card>
        </div>
      
        <Button 
            className={cn(
                "fixed bottom-4 right-4 z-40 rounded-full h-16 w-16 shadow-lg transition-all duration-300",
                isOpen ? 'opacity-0 scale-75' : 'opacity-100 scale-100'
            )} 
            onClick={() => setIsOpen(true)}
        >
            <MessageSquare className="h-8 w-8" />
        </Button>

        <AlertDialog open={isConfirmCloseOpen} onOpenChange={setIsConfirmCloseOpen}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>End Chat Session?</AlertDialogTitle>
                    <AlertDialogDescription>
                        This will permanently delete your conversation history. Are you sure you want to end this chat?
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Cancel</AlertDialogCancel>
                    <AlertDialogAction
                        onClick={handleEndChatSession}
                        disabled={isSending}
                        className="bg-destructive hover:bg-destructive/90"
                    >
                        {isSending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                        End Chat
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    </>
  );
}
