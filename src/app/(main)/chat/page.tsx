
'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, addDoc, serverTimestamp, writeBatch, updateDoc, setDoc, getDocs } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { ChatChannel, ChatMessage, User as AppUser } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, MessageSquare, Plus, Send, Paperclip, File as FileIcon, Image as ImageIcon, MoreHorizontal, Trash2 } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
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

const generateColorFromString = (str: string) => {
    if (!str) return 'bg-gray-200 text-gray-800';
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
        hash = str.charCodeAt(i) + ((hash << 5) - hash);
    }
    const colors = [
        'bg-red-200 text-red-800 dark:bg-red-800 dark:text-red-200', 
        'bg-green-200 text-green-800 dark:bg-green-800 dark:text-green-200', 
        'bg-blue-200 text-blue-800 dark:bg-blue-800 dark:text-blue-200', 
        'bg-yellow-200 text-yellow-800 dark:bg-yellow-800 dark:text-yellow-200', 
        'bg-purple-200 text-purple-800 dark:bg-purple-800 dark:text-purple-200',
        'bg-pink-200 text-pink-800 dark:bg-pink-800 dark:text-pink-200',
        'bg-indigo-200 text-indigo-800 dark:bg-indigo-800 dark:text-indigo-200',
        'bg-teal-200 text-teal-800 dark:bg-teal-800 dark:text-teal-200',
    ];
    return colors[Math.abs(hash) % colors.length];
};

// Main Chat Page Component
export default function ChatPage() {
    const firestore = useFirestore();
    const { user } = useUser();

    // State
    const [selectedChannelId, setSelectedChannelId] = useState<string | null>(null);
    const [isCreateChannelOpen, setIsCreateChannelOpen] = useState(false);

    // Data Fetching
    const channelsQuery = useMemoFirebase(() => firestore ? query(collection(firestore, 'chat_channels'), orderBy('lastMessageAt', 'desc')) : null, [firestore]);
    const { data: channels, isLoading: areChannelsLoading } = useCollection<ChatChannel>(channelsQuery);
    
    const { data: allUsers, isLoading: areUsersLoading } = useCollection<AppUser>(useMemoFirebase(() => firestore ? collection(firestore, 'users') : null, [firestore]));

    // Effects
    useEffect(() => {
        // Select the first channel by default once channels are loaded, if no channel is selected.
        if (!selectedChannelId && channels && channels.length > 0) {
            setSelectedChannelId(channels[0].id);
        } else if (channels && channels.length === 0) {
            // If there are no channels, ensure nothing is selected
            setSelectedChannelId(null);
        }
    }, [channels, selectedChannelId]);

     const handleChannelDeleted = (deletedChannelId: string) => {
        if (selectedChannelId === deletedChannelId) {
            // Select a different channel.
            const nextChannel = channels?.find(c => c.id !== deletedChannelId);
            setSelectedChannelId(nextChannel ? nextChannel.id : null);
        }
    };

    if (areChannelsLoading || areUsersLoading || !user) {
        return <div className="flex h-full w-full items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    }

    return (
        <Card className="h-[calc(100vh-10rem)] w-full flex flex-col">
            <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare /> Workspace Chat</CardTitle></CardHeader>
            <CardContent className="flex-1 grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 min-h-0">
                <ChannelList
                    channels={channels || []}
                    selectedChannelId={selectedChannelId}
                    onSelectChannel={setSelectedChannelId}
                    openCreateChannelDialog={() => setIsCreateChannelOpen(true)}
                    onChannelDeleted={handleChannelDeleted}
                />
                <div className="border rounded-lg flex flex-col h-full min-h-0">
                    {selectedChannelId ? (
                        <>
                            <MessageView channelId={selectedChannelId} />
                            <MessageInput channelId={selectedChannelId} user={user} />
                        </>
                    ) : (
                        <div className="flex-1 flex flex-col gap-4 items-center justify-center text-muted-foreground">
                            <MessageSquare className="h-16 w-16" />
                            <div className="text-center">
                                <h3 className="text-lg font-semibold">No channels available</h3>
                                <p>Create a channel to start chatting.</p>
                            </div>
                        </div>
                    )}
                </div>
            </CardContent>
            <CreateChannelDialog isOpen={isCreateChannelOpen} onOpenChange={setIsCreateChannelOpen} allUsers={allUsers || []} />
        </Card>
    );
}

function ChannelActions({ channel, onChannelDeleted }: { channel: ChatChannel, onChannelDeleted: (id: string) => void }) {
    const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
    const [isDeleting, setIsDeleting] = useState(false);
    const firestore = useFirestore();
    const { toast } = useToast();
    const { user } = useUser();

    const handleDeleteChannel = async () => {
        if (!firestore || !user) return;
        setIsDeleting(true);

        try {
            const batch = writeBatch(firestore);
            
            // Delete all messages in the subcollection
            const messagesRef = collection(firestore, `chat_channels/${channel.id}/messages`);
            const messagesSnapshot = await getDocs(messagesRef);
            messagesSnapshot.forEach(doc => {
                batch.delete(doc.ref);
            });

            // Delete the channel itself
            const channelRef = doc(firestore, 'chat_channels', channel.id);
            batch.delete(channelRef);

            await batch.commit();

            logActivity({
                firestore,
                user,
                action: 'delete',
                entityType: 'ChatChannel',
                entityId: channel.id,
                details: `Deleted channel: #${channel.name}`
            });
            
            toast({ title: "Channel Deleted", description: `Channel #${channel.name} has been deleted.` });
            onChannelDeleted(channel.id);

        } catch (error) {
            toast({ variant: 'destructive', title: 'Error', description: 'Could not delete channel.' });
            console.error(error);
        } finally {
            setIsDeleting(false);
            setIsDeleteDialogOpen(false);
        }
    };

    return (
        <>
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" className="h-6 w-6">
                        <MoreHorizontal className="h-4 w-4" />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent>
                    <DropdownMenuItem
                        className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                        onSelect={(e) => { e.preventDefault(); setIsDeleteDialogOpen(true); }}
                    >
                        <Trash2 className="mr-2 h-4 w-4" />
                        Delete Channel
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>

            <AlertDialog open={isDeleteDialogOpen} onOpenChange={setIsDeleteDialogOpen}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the <strong>#{channel.name}</strong> channel and all of its messages. This action cannot be undone.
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
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

// ChannelList Component
function ChannelList({ channels, selectedChannelId, onSelectChannel, openCreateChannelDialog, onChannelDeleted }: { channels: ChatChannel[], selectedChannelId: string | null, onSelectChannel: (id: string) => void, openCreateChannelDialog: () => void, onChannelDeleted: (id: string) => void }) {
    return (
        <div className="border rounded-lg p-2 flex flex-col h-full min-h-0">
            <div className="flex items-center justify-between p-2">
                <h3 className="font-semibold">Channels</h3>
                <Button variant="ghost" size="icon" onClick={openCreateChannelDialog}><Plus className="h-4 w-4" /></Button>
            </div>
            <ScrollArea className="flex-1">
                <div className="space-y-1">
                {channels.map(channel => (
                    <div
                        key={channel.id}
                        className={cn(
                            "w-full flex items-center justify-between rounded-md group",
                            selectedChannelId === channel.id ? 'bg-secondary' : 'hover:bg-muted/50'
                        )}
                    >
                        <button
                            className="flex-1 text-left justify-start flex-col items-start h-auto py-2 px-3 min-w-0"
                            onClick={() => onSelectChannel(channel.id)}
                        >
                            <div className="font-semibold truncate"># {channel.name}</div>
                            <div className="text-xs text-muted-foreground truncate">{channel.lastMessageAuthor}: {channel.lastMessageText}</div>
                        </button>
                        <div className="pr-2 opacity-0 group-hover:opacity-100 transition-opacity">
                            <ChannelActions channel={channel} onChannelDeleted={onChannelDeleted} />
                        </div>
                    </div>
                ))}
                </div>
            </ScrollArea>
        </div>
    );
}

// MessageView Component
function MessageView({ channelId }: { channelId: string }) {
    const firestore = useFirestore();
    const messagesQuery = useMemoFirebase(() => firestore ? query(collection(firestore, `chat_channels/${channelId}/messages`), orderBy('createdAt', 'asc')) : null, [firestore, channelId]);
    const { data: messages, isLoading } = useCollection<ChatMessage>(messagesQuery);
    const scrollAreaRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (scrollAreaRef.current) {
            scrollAreaRef.current.scrollTo({ top: scrollAreaRef.current.scrollHeight });
        }
    }, [messages]);

    if (isLoading) {
        return <div className="flex-1 flex items-center justify-center"><Loader2 className="h-6 w-6 animate-spin" /></div>;
    }

    return (
        <ScrollArea className="flex-1 p-4" viewportRef={scrollAreaRef}>
            <div className="space-y-4">
            {messages?.map(msg => (
                <div key={msg.id} className="flex items-start gap-3">
                    <Avatar>
                        <AvatarImage src={msg.authorAvatar} />
                        <AvatarFallback className={cn(generateColorFromString(msg.authorId), 'font-bold')}>
                           {msg.authorName.charAt(0).toUpperCase()}
                        </AvatarFallback>
                    </Avatar>
                    <div className="flex-1">
                        <div className="flex items-baseline gap-2">
                            <span className="font-semibold">{msg.authorName}</span>
                            <span className="text-xs text-muted-foreground">
                                {msg.createdAt ? formatDistanceToNow(msg.createdAt.toDate(), { addSuffix: true }) : ''}
                            </span>
                        </div>
                        {msg.text && <p className="whitespace-pre-wrap">{msg.text}</p>}
                        {msg.fileUrl && <MessageFile file={msg} />}
                    </div>
                </div>
            ))}
            {messages?.length === 0 && <div className="text-center text-muted-foreground py-8">No messages yet. Say hello!</div>}
            </div>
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
    const firestore = useFirestore();
    const { toast } = useToast();
    const fileInputRef = useRef<HTMLInputElement>(null);
    const [isUploading, setIsUploading] = useState(false);

    const handleSendMessage = async (e?: React.FormEvent) => {
        e?.preventDefault();
        if (!text.trim() || !firestore) return;

        const messageData = {
            channelId,
            authorId: user.uid,
            authorName: user.displayName || user.email,
            authorAvatar: user.photoURL,
            text: text.trim(),
            createdAt: serverTimestamp()
        };
        
        setText('');
        await addDoc(collection(firestore, `chat_channels/${channelId}/messages`), messageData);
        await updateDoc(doc(firestore, `chat_channels/${channelId}`), {
            lastMessageText: messageData.text,
            lastMessageAt: messageData.createdAt,
            lastMessageAuthor: messageData.authorName,
        });
    };

    const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (!file || !firestore) return;

        setIsUploading(true);
        try {
            const formData = new FormData();
            formData.append('file', file);
            const response = await fetch('/api/upload-chat-file', { method: 'POST', body: formData });
            if (!response.ok) throw new Error('File upload failed.');
            const { publicUrl, originalName, fileType } = await response.json();

            const messageData = {
                channelId,
                authorId: user.uid,
                authorName: user.displayName || user.email,
                authorAvatar: user.photoURL,
                fileUrl: publicUrl,
                fileName: originalName,
                fileType: fileType,
                createdAt: serverTimestamp()
            };
            await addDoc(collection(firestore, `chat_channels/${channelId}/messages`), messageData);
            await updateDoc(doc(firestore, `chat_channels/${channelId}`), {
                lastMessageText: originalName,
                lastMessageAt: messageData.createdAt,
                lastMessageAuthor: messageData.authorName,
            });

        } catch (err) {
            toast({ variant: 'destructive', title: 'Upload failed', description: (err as Error).message });
        } finally {
            setIsUploading(false);
            if(fileInputRef.current) fileInputRef.current.value = '';
        }
    };
    
    return (
        <div className="border-t p-2">
            <form onSubmit={handleSendMessage} className="relative">
                <Input
                    value={text}
                    onChange={e => setText(e.target.value)}
                    placeholder="Type a message..."
                    className="pr-20"
                    onKeyDown={(e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            handleSendMessage(e);
                        }
                    }}
                />
                <div className="absolute right-1 top-1/2 -translate-y-1/2 flex items-center">
                    <input type="file" ref={fileInputRef} onChange={handleFileChange} className="hidden" />
                    <Button type="button" size="icon" variant="ghost" onClick={() => fileInputRef.current?.click()} disabled={isUploading}>
                        {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Paperclip className="h-4 w-4" />}
                    </Button>
                    <Button type="submit" size="icon" variant="ghost" disabled={!text.trim()}><Send className="h-4 w-4" /></Button>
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
