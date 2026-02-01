'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, addDoc, serverTimestamp, writeBatch, updateDoc, setDoc, getDocs } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser, useDoc } from '@/firebase';
import { ChatChannel, ChatMessage, User as AppUser } from '@/lib/types';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, MessageSquare, Plus, Send, Paperclip, File as FileIcon, Image as ImageIcon, MoreHorizontal, Trash2, X, ArrowLeft, User as UserIcon } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { cn, generateColorFromString, generateLightBgColorFromString } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import Image from 'next/image';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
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
import { logActivity } from '@/lib/activity-log';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';


function EndChatButton({ channel, onChannelDeleted }: { channel: ChatChannel; onChannelDeleted: (id: string) => void }) {
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();

    const handleDeleteChannel = async () => {
        if (!firestore || !user) return;
        setIsDeleting(true);

        const messagesRef = collection(firestore, `chat_channels/${channel.id}/messages`);
        const messagesSnapshot = await getDocs(messagesRef);
        
        const batch = writeBatch(firestore);
        messagesSnapshot.forEach(doc => {
            batch.delete(doc.ref);
        });

        const channelRef = doc(firestore, 'chat_channels', channel.id);
        batch.delete(channelRef);

        batch.commit().then(() => {
            logActivity({
                firestore,
                user,
                action: 'delete',
                entityType: 'ChatChannel',
                entityId: channel.id,
                details: `Deleted channel: ${channel.name || channel.publicVisitorName}`
            });
            
            toast({ title: "Chat Ended", description: `The chat session has been ended.` });
            onChannelDeleted(channel.id);
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
        }).catch((error) => {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not end the chat session.' });
            console.error(error);
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
        });
    };

    return (
        <>
            <Button variant="destructive" size="sm" onClick={() => setIsDeleteDialogOpen(true)}>
                <Trash2 className="mr-2 h-4 w-4" />
                End Chat
            </Button>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently end this chat session and delete all of its messages. This action cannot be undone.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleDeleteChannel}
                            disabled={isDeleting}
                            className="bg-destructive hover:bg-destructive/90"
                        >
                            {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            End Session
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

// Mobile-responsive chat header
function MessagePaneHeader({ channel, isLoading, onBack, onChannelDeleted }: { channel: ChatChannel | null; isLoading: boolean; onBack: () => void; onChannelDeleted: (id: string) => void; }) {
    return (
        <div className="flex items-center justify-between p-2 border-b gap-2">
            <div className="flex items-center gap-2">
                <Button variant="ghost" size="icon" className="md:hidden" onClick={onBack}>
                    <ArrowLeft className="h-5 w-5" />
                </Button>
                <div className="flex items-center gap-3">
                    {isLoading ? <Loader2 className="h-8 w-8 animate-spin" /> : (
                        <>
                            <Avatar className="h-8 w-8 border">
                                <AvatarFallback className="bg-secondary text-secondary-foreground font-semibold">
                                    {channel?.isPublic ? <UserIcon className="h-5 w-5" /> : '#'}
                                </AvatarFallback>
                            </Avatar>
                            <div className="grid gap-0.5">
                                <h3 className="font-semibold text-base">{channel?.isPublic ? channel.publicVisitorName : channel?.name}</h3>
                                {channel?.description && <p className="text-xs text-muted-foreground truncate">{channel.description}</p>}
                            </div>
                        </>
                    )}
                </div>
            </div>
            {channel && channel.isPublic && <EndChatButton channel={channel} onChannelDeleted={onChannelDeleted} />}
        </div>
    );
}

// Main Chat Page Component
export default function ChatPage() {
    const firestore = useFirestore();
    const { user } = useUser();

    const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
    const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);
    const [activeTab, setActiveTab] = useState('channels');

    const channelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'chat_channels'), orderBy('lastMessageAt', 'desc')) : null, [firestore]);
    const { data: channels, isLoading: areChannelsLoading } = useCollection<ChatChannel>(channelsQuery);
    
    const { data: allUsers, isLoading: areUsersLoading } = useCollection<AppUser>(useMemoFirebase(() => firestore ? collection(firestore, 'users') : null, [firestore]));

    const selectedChannelRef = useMemoFirebase(() => (firestore && selectedChannelId) ? doc(firestore, 'chat_channels', selectedChannelId) : null, [firestore, selectedChannelId]);
    const { data: selectedChannel, isLoading: isSelectedChannelLoading } = useDoc<ChatChannel>(selectedChannelRef);

    const { teamChannels, liveChats } = useMemo(() => {
        const teamChannels = channels?.filter(c => !c.isPublic) || [];
        const liveChats = channels?.filter(c => c.isPublic) || [];
        return { teamChannels, liveChats };
    }, [channels]);

    useEffect(() => {
        const currentList = activeTab === 'channels' ? teamChannels : liveChats;
        if (selectedChannelId && !currentList.find(c => c.id === selectedChannelId)) {
            setSelectedChannelId(null);
        }
    }, [activeTab, teamChannels, liveChats, selectedChannelId]);

     const handleChannelDeleted = (deletedChannelId: string) => {
        if (selectedChannelId === deletedChannelId) {
            const currentList = activeTab === 'channels' ? teamChannels : liveChats;
            const nextChannel = currentList.find(c => c.id !== deletedChannelId);
            setSelectedChannelId(nextChannel ? nextChannel.id : null);
        }
    };
    
    const handleSelectChannel = async (id: string) => {
        setSelectedChannelId(id);
        if (firestore) {
            const channelRef = doc(firestore, 'chat_channels', id);
            try {
                await updateDoc(channelRef, { hasUnreadAdminMessages: false });
            } catch (e) {
                console.error("Failed to mark channel as read:", e);
            }
        }
    }

    if (areChannelsLoading || areUsersLoading || !user) {
        return <div className="flex h-[calc(100vh-8.5rem)] w-full items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    }

    return (
         <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] border rounded-lg h-[calc(100vh-8.5rem)] overflow-hidden">
            {/* Channel List */}
            <div className={cn(
                "flex-col h-full min-h-0",
                "border-r",
                selectedChannelId ? "hidden md:flex" : "flex"
            )}>
                 <Tabs defaultValue="channels" onValueChange={setActiveTab} className="flex flex-col h-full">
                    <div className="p-2 border-b">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="channels">Channels</TabsTrigger>
                            <TabsTrigger value="live-chat">Live Chat</TabsTrigger>
                        </TabsList>
                    </div>
                     <TabsContent value="channels" className="flex-1 min-h-0 mt-0">
                        <ChannelList
                            channels={teamChannels}
                            selectedChannelId={selectedChannelId}
                            onSelectChannel={handleSelectChannel}
                            openCreateChannelDialog={() => setIsCreateChannelOpen(true)}
                            isLiveChat={false}
                        />
                    </TabsContent>
                    <TabsContent value="live-chat" className="flex-1 min-h-0 mt-0">
                        <ChannelList
                            channels={liveChats}
                            selectedChannelId={selectedChannelId}
                            onSelectChannel={handleSelectChannel}
                            isLiveChat={true}
                        />
                    </TabsContent>
                </Tabs>
            </div>

            {/* Message View */}
            <div className={cn(
                "flex flex-col h-full min-h-0",
                selectedChannelId ? "flex" : "hidden md:flex"
            )}>
                {selectedChannelId ? (
                    <>
                        <MessagePaneHeader 
                            channel={selectedChannel}
                            isLoading={isSelectedChannelLoading}
                            onBack={() => setSelectedChannelId(null)}
                            onChannelDeleted={handleChannelDeleted}
                        />
                        <MessageView channel={selectedChannel} user={user} />
                        {selectedChannel?.isPublic && selectedChannel.visitorIsTyping && selectedChannel.visitorTypingPreview && (
                            <div className="text-sm text-muted-foreground italic px-4 py-2 border-t truncate">
                                {selectedChannel.visitorTypingPreview}
                            </div>
                        )}
                        <MessageInput channelId={selectedChannelId} user={user} />
                    </>
                ) : (
                    <div className="flex-1 flex flex-col gap-4 items-center justify-center text-muted-foreground p-8 text-center">
                        <MessageSquare className="h-16 w-16" />
                        <h3 className="text-lg font-semibold">Select a conversation</h3>
                        <p className="max-w-xs">Choose a conversation from the list to view messages, or create a new channel to start a conversation.</p>
                    </div>
                )}
            </div>

            <CreateChannelDialog isOpen={isCreateChannelOpen} onOpenChange={setIsCreateChannelOpen} allUsers={allUsers || []} />
        </div>
    );
}

// ChannelList Component
function ChannelList({ channels, selectedChannelId, onSelectChannel, openCreateChannelDialog, isLiveChat }: { channels: ChatChannel[], selectedChannelId: string | null, onSelectChannel: (id: string) => void, openCreateChannelDialog?: () => void, isLiveChat: boolean }) {
    return (
        <div className="flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between p-2 border-b">
                <h3 className="font-semibold px-2">{isLiveChat ? 'Live Chats' : 'Channels'}</h3>
                {!isLiveChat && openCreateChannelDialog && (
                    <Button variant="ghost" size="icon" onClick={openCreateChannelDialog}><Plus className="h-4 w-4" /></Button>
                )}
            </div>
            <ScrollArea className="flex-1">
                <div className="space-y-1 p-2">
                {channels.map(channel => (
                    <button
                        key={channel.id}
                        className={cn(
                            "w-full text-left justify-start flex-col items-start h-auto py-2 px-3 min-w-0 rounded-md transition-colors relative",
                            selectedChannelId === channel.id
                                ? 'bg-primary/20'
                                : cn(generateLightBgColorFromString(channel.id), 'hover:bg-accent'),
                            channel.hasUnreadAdminMessages && "font-bold text-primary-foreground"
                        )}
                        onClick={() => onSelectChannel(channel.id)}
                    >
                         {channel.hasUnreadAdminMessages && (
                            <span className="absolute top-2 right-2 flex h-3 w-3">
                                <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-primary opacity-75"></span>
                                <span className="relative inline-flex rounded-full h-3 w-3 bg-primary"></span>
                            </span>
                        )}
                        <div className="font-semibold truncate flex items-center gap-2">
                            {channel.isPublic ? <UserIcon className="h-4 w-4 text-muted-foreground" /> : '#'}
                            {channel.isPublic ? channel.publicVisitorName : channel.name}
                        </div>
                        <div className="text-xs text-muted-foreground truncate">{channel.lastMessageAuthor}: {channel.lastMessageText}</div>
                    </button>
                ))}
                </div>
            </ScrollArea>
        </div>
    );
}

// MessageView Component
function MessageView({ channel, user }: { channel: ChatChannel | null; user: AppUser }) {
    const firestore = useFirestore();
    const messagesQuery = useMemoFirebase(() => channel ? query(collection(firestore, `chat_channels/${channel.id}/messages`), orderBy('createdAt', 'asc')) : null, [firestore, channel]);
    const { data: messages, isLoading } = useCollection<ChatMessage>(messagesQuery);
    const scrollAreaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollAreaRef.current) {
            scrollAreaRef.current.scrollTo({ top: scrollAreaRef.current.scrollHeight, behavior: 'smooth' });
        }
    }, [messages, channel?.visitorIsTyping]);

    if (isLoading && !messages) {
        return <div className="flex-1 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
    }

    return (
        <ScrollArea className="flex-1 p-4" viewportRef={scrollAreaRef}>
            <div className="space-y-4">
            {messages?.map(msg => {
                const isMyMessage = msg.authorId === user.uid;
                return (
                    <div key={msg.id} className={cn("flex items-start gap-3", isMyMessage && "justify-end")}>
                        {!isMyMessage && (
                            <Avatar className="h-8 w-8 shrink-0">
                                <AvatarImage src={msg.authorAvatar} />
                                <AvatarFallback className={cn(generateColorFromString(msg.authorId), 'font-bold text-sm')}>
                                {msg.authorName.charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                        )}
                        <div className="flex-1 max-w-[75%]">
                            <div className={cn("flex items-center gap-2 mb-1", isMyMessage && "justify-end")}>
                                <span className="font-semibold text-sm">{isMyMessage ? "You" : msg.authorName}</span>
                                <span className="text-xs text-muted-foreground">
                                    {msg.createdAt ? formatDistanceToNow(msg.createdAt.toDate(), { addSuffix: true }) : ''}
                                </span>
                            </div>
                            <div className={cn(
                                "rounded-lg px-3 py-2",
                                isMyMessage ? "bg-primary text-primary-foreground" : "bg-muted"
                            )}>
                                {msg.text && <p className="whitespace-pre-wrap text-sm">{msg.text}</p>}
                                {msg.fileUrl && <MessageFile file={msg} />}
                            </div>
                        </div>
                         {isMyMessage && (
                            <Avatar className="h-8 w-8 shrink-0">
                                <AvatarImage src={user.photoURL || undefined} />
                                <AvatarFallback className={cn(generateColorFromString(user.uid), 'font-bold text-sm')}>
                                {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                                </AvatarFallback>
                            </Avatar>
                        )}
                    </div>
                );
            })}
            {messages?.length === 0 && <div className="text-center text-muted-foreground py-8">No messages yet. Say hello!</div>}
            </div>
             {channel?.isPublic && channel?.visitorIsTyping && (
                 <div className="flex items-end gap-3 pt-4">
                    <Avatar className="h-8 w-8 shrink-0">
                         <AvatarFallback className="bg-secondary text-secondary-foreground font-semibold">
                            <UserIcon className="h-5 w-5" />
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1 max-w-[75%]">
                        <div className={cn("rounded-lg px-3 py-2 bg-muted")}>
                             <div className="flex items-center gap-1.5 h-5">
                               <span className="h-2 w-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.3s]"></span>
                               <span className="h-2 w-2 bg-muted-foreground rounded-full animate-bounce [animation-delay:-0.15s]"></span>
                               <span className="h-2 w-2 bg-muted-foreground rounded-full animate-bounce"></span>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </ScrollArea>
    );
}

// MessageFile Component
function MessageFile({ file }: { file: ChatMessage }) {
    const isImage = file.fileType?.startsWith('image/');
    if (isImage) {
        return <a href={file.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-1 block max-w-xs rounded-lg overflow-hidden border"><Image src={file.fileUrl!} alt={file.fileName || 'Image'} width={300} height={200} className="object-cover" /></a>;
    }
    return (
        <a href={file.fileUrl} target="_blank" rel="noopener noreferrer" className="mt-1 flex items-center gap-2 p-2 rounded-md border bg-muted hover:bg-accent">
            {file.fileType?.startsWith('image/') ? <ImageIcon className="h-5 w-5" /> : <FileIcon className="h-5 w-5" />}
            <span className="text-sm font-medium truncate">{file.fileName}</span>
        </a>
    );
}

// MessageInput Component
function MessageInput({ channelId, user }: { channelId: string, user: AppUser }) {
    const [text, setText] = useState('');
    const [selectedFile, setSelectedFile] = useState<File | null>(null);
    const [isSending, setIsSending] = useState(false);
    const firestore = useFirestore();
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleSendMessage = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if ((!text.trim() && !selectedFile) || !firestore || !user) return;

        setIsSending(true);
        try {
            let fileData: { publicUrl: string, originalName: string, fileType: string } | null = null;
            if (selectedFile) {
                const formData = new FormData();
                formData.append('file', selectedFile);
                const response = await fetch('/api/upload-chat-file', { method: 'POST', body: formData });
                if (!response.ok) throw new Error('File upload failed.');
                fileData = await response.json();
            }

            const messageData: Partial<ChatMessage> = {
                channelId,
                authorId: user.uid,
                authorName: user.displayName || user.email || 'User',
                authorAvatar: user.photoURL,
                text: text.trim(),
                createdAt: serverTimestamp(),
                ...(fileData && { fileUrl: fileData.publicUrl, fileName: fileData.originalName, fileType: fileData.fileType }),
            };

            if (!messageData.text) {
                delete messageData.text;
            }

            await addDoc(collection(firestore, `chat_channels/${channelId}/messages`), messageData);
            await updateDoc(doc(firestore, `chat_channels/${channelId}`), {
                lastMessageText: text.trim() || fileData?.originalName || 'Sent a file',
                lastMessageAt: messageData.createdAt,
                lastMessageAuthor: messageData.authorName,
                hasUnreadAdminMessages: false,
            });

            setText('');
            setSelectedFile(null);

        } catch (err) {
            toast({ variant: 'destructive', title: 'Send failed', description: (err as Error).message });
        } finally {
            setIsSending(false);
        }
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) {
            setSelectedFile(file);
        }
        if (fileInputRef.current) {
            fileInputRef.current.value = '';
        }
    };
    
    return (
        <div className="border-t p-2">
            <form onSubmit={handleSendMessage}>
                {selectedFile && (
                    <div className="p-2 border-b flex items-center justify-between">
                        <div className="flex items-center gap-2 text-sm text-muted-foreground overflow-hidden">
                            <FileIcon className="h-4 w-4 shrink-0" />
                            <span className="truncate">{selectedFile.name}</span>
                        </div>
                        <Button variant="ghost" size="icon" className="h-6 w-6 shrink-0" onClick={() => setSelectedFile(null)} disabled={isSending}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>
                )}
                <div className="relative">
                    <Input
                        value={text}
                        onChange={e => setText(e.target.value)}
                        placeholder={selectedFile ? "Add a message..." : "Type a message..."}
                        className="pr-20"
                        onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                                handleSendMessage(e);
                            }
                        }}
                    />
                    <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                        <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                        <Button type="button" size="icon" variant="ghost" onClick={() => fileInputRef.current?.click()} disabled={isSending}>
                            <Paperclip className="h-4 w-4" />
                        </Button>
                        <Button type="submit" size="icon" variant="ghost" disabled={isSending || (!text.trim() && !selectedFile)}>
                            {isSending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                        </Button>
                    </div>
                </div>
            </form>
        </div>
    );
}

// CreateChannelDialog Component
function CreateChannelDialog({ isOpen, onOpenChange, allUsers }: { isOpen: boolean, onOpenChange: (open: boolean) => void, allUsers: AppUser[] }) {
    const [name, setName] = useState('');
    const [description, setDescription] = useState('');
    const [isSubmitting, setIsSubmitting] = useState(false);
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();

    const handleCreateChannel = async () => {
        if (!name.trim() || !firestore || !user) return;

        setIsSubmitting(true);
        try {
            const newChannelRef = doc(collection(firestore, 'chat_channels'));
            await setDoc(newChannelRef, {
                id: newChannelRef.id,
                name: name.trim(),
                description: description.trim(),
                memberIds: allUsers.map(u => u.id), // Add all users for now
                createdAt: serverTimestamp(),
                lastMessageAt: serverTimestamp(),
                lastMessageText: `Channel created by ${user.displayName || user.email}`,
                lastMessageAuthor: 'System',
            });
            toast({ title: 'Channel Created', description: `#${name.trim()} has been created.` });
            onOpenChange(false);
            setName('');
            setDescription('');
        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not create channel.' });
        } finally {
            setIsSubmitting(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onOpenChange}>
            <DialogContent>
                <DialogHeader>
                    <DialogTitle>Create New Channel</DialogTitle>
                    <DialogDescription>Start a new conversation channel for your team.</DialogDescription>
                </DialogHeader>
                <div className="space-y-4 py-4">
                    <div className="space-y-2">
                        <label htmlFor="channel-name" className="text-sm font-medium">Channel Name</label>
                        <Input id="channel-name" value={name} onChange={e => setName(e.target.value)} placeholder="e.g. project-x" />
                    </div>
                     <div className="space-y-2">
                        <label htmlFor="channel-desc" className="text-sm font-medium">Description (Optional)</label>
                        <Input id="channel-desc" value={description} onChange={e => setDescription(e.target.value)} placeholder="What is this channel about?" />
                    </div>
                </div>
                <DialogFooter>
                    <Button variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                    <Button onClick={handleCreateChannel} disabled={isSubmitting || !name.trim()}>
                        {isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        Create Channel
                    </Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
