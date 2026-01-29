
'use client';

import { useState, useEffect, useRef } from 'react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { MessageSquare, Send, X, User as UserIcon, Loader2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { useAuth, useFirestore } from '@/firebase';
import { signInAnonymously, onAuthStateChanged, User as FirebaseUser } from 'firebase/auth';
import { collection, doc, addDoc, setDoc, serverTimestamp, query, orderBy, onSnapshot, where, getDocs, updateDoc } from 'firebase/firestore';
import { ChatMessage, ChatChannel } from '@/lib/types';
import { formatDistanceToNow } from 'date-fns';
import { useToast } from '@/hooks/use-toast';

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
                // This case handles if the stored user is different from current auth state.
                // We trust the current auth state and might need to create a new session.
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

  const createChannelAndSendMessage = async (text: string) => {
      if (!firestore || !user || !visitorName) return;

      // 1. Create Channel
      const newChannelRef = doc(collection(firestore, 'chat_channels'));
      const newChannel: Omit<ChatChannel, 'id'> = {
          name: `Visitor: ${visitorName}`,
          isPublic: true,
          publicVisitorName: visitorName,
          memberIds: [user.uid],
          createdAt: serverTimestamp(),
          lastMessageAt: serverTimestamp(),
          lastMessageText: text,
          lastMessageAuthor: visitorName,
      };
      await setDoc(newChannelRef, newChannel);
      setChannelId(newChannelRef.id);
      sessionStorage.setItem(SESSION_STORAGE_KEY_CHANNEL_ID, newChannelRef.id);

      // 2. Send Message
      const messageData: Omit<ChatMessage, 'id'> = {
          channelId: newChannelRef.id,
          authorId: user.uid,
          authorName: visitorName,
          text: text.trim(),
          createdAt: serverTimestamp(),
      };
      await addDoc(collection(firestore, `chat_channels/${newChannelRef.id}/messages`), messageData);
  }

  const sendMessageToExistingChannel = async (text: string) => {
      if (!firestore || !user || !channelId || !visitorName) return;

      const messageData: Omit<ChatMessage, 'id'> = {
          channelId: channelId,
          authorId: user.uid,
          authorName: visitorName,
          text: text.trim(),
          createdAt: serverTimestamp(),
      };
      await addDoc(collection(firestore, `chat_channels/${channelId}/messages`), messageData);
      
      const channelRef = doc(firestore, 'chat_channels', channelId);
      await updateDoc(channelRef, {
        lastMessageText: text,
        lastMessageAt: serverTimestamp(),
        lastMessageAuthor: visitorName,
      });
  }

  const handleSendMessage = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMessage.trim() || !user || !firestore) return;
    
    setIsSending(true);
    const messageText = newMessage;
    setNewMessage('');
    
    try {
        if (channelId) {
            await sendMessageToExistingChannel(messageText);
        } else {
            await createChannelAndSendMessage(messageText);
        }
    } catch(error) {
        console.error(error);
        toast({ variant: 'destructive', title: 'Error', description: 'Could not send message.' });
        setNewMessage(messageText); // Put message back on error
    } finally {
        setIsSending(false);
    }
  };


  if (!firestore) return null;

  return (
    <div className="fixed bottom-4 right-4 z-50">
        <div className={cn("transition-all duration-300", isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none')}>
             <Card className="w-[350px] h-[500px] flex flex-col shadow-2xl">
                 <CardHeader className="flex flex-row items-center justify-between">
                     <div className="space-y-1">
                        <CardTitle>Live Chat Support</CardTitle>
                        <CardDescription>We're here to help!</CardDescription>
                     </div>
                      <Button variant="ghost" size="icon" onClick={() => setIsOpen(false)}>
                        <X className="h-4 w-4" />
                      </Button>
                 </CardHeader>

                 {step === 'collect_name' ? (
                     <CardContent className="flex-1 flex flex-col items-center justify-center">
                        <form onSubmit={handleStartChat} className="w-full space-y-4">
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
                        <ScrollArea className="flex-1 border-t border-b" viewportRef={scrollAreaRef}>
                            <div className="p-4 space-y-4">
                                {messages.map((msg, index) => (
                                    <div key={index} className={cn(
                                        "flex items-end gap-2",
                                        msg.authorId === user?.uid ? "justify-end" : "justify-start"
                                    )}>
                                        <div className={cn(
                                            "max-w-[75%] rounded-lg px-3 py-2",
                                            msg.authorId === user?.uid ? "bg-primary text-primary-foreground" : "bg-muted"
                                        )}>
                                            <p className="text-sm">{msg.text}</p>
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </ScrollArea>
                        <CardFooter className="p-2">
                             <form onSubmit={handleSendMessage} className="w-full flex items-center gap-2">
                                <Input
                                    placeholder="Type a message..."
                                    value={newMessage}
                                    onChange={(e) => setNewMessage(e.target.value)}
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
                "rounded-full h-16 w-16 shadow-lg transition-all duration-300",
                isOpen ? 'opacity-0 pointer-events-none' : 'opacity-100'
            )} 
            onClick={() => setIsOpen(true)}
        >
            <MessageSquare className="h-8 w-8" />
        </Button>
    </div>
  );
}
