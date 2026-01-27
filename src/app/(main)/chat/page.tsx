'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useCollection } from '@/firebase/firestore/use-collection';
import { collection, query, orderBy, doc, addDoc, serverTimestamp, writeBatch, updateDoc, setDoc } from 'firebase/firestore';
import { useFirestore, useMemoFirebase, useUser } from '@/firebase';
import { ChatChannel, ChatMessage, User as AppUser } from '@/lib/types';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Loader2, MessageSquare, Plus, Send, Paperclip, File as FileIcon, Image as ImageIcon } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogFooter } from '@/components/ui/dialog';
import Image from 'next/image';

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
    
    const { data: allUsers } = useCollection<AppUser>(useMemoFirebase(() => firestore ? collection(firestore, 'users') : null, [firestore]));

    // Effects
    useEffect(() => {
        // Create a default "general" channel if none exist
        if (!areChannelsLoading && channels?.length === 0 && firestore && allUsers && allUsers.length > 0) {
            const generalChannelRef = doc(firestore, 'chat_channels', 'general');
            const batch = writeBatch(firestore);
            batch.set(generalChannelRef, {
                id: 'general',
                name: 'General',
                description: 'General workspace chat',
                memberIds: allUsers.map(u => u.id),
                createdAt: serverTimestamp(),
                lastMessageAt: serverTimestamp(),
                lastMessageText: 'Welcome to the chat!',
                lastMessageAuthor: 'System'
            });
            batch.commit().catch(console.error);
        }
    }, [areChannelsLoading, channels, firestore, allUsers]);

    useEffect(() => {
        // Select the first channel by default
        if (!selectedChannelId && channels && channels.length > 0) {
            setSelectedChannelId(channels[0].id);
        }
    }, [channels, selectedChannelId]);

    if (areChannelsLoading || !user) {
        return <div className="flex h-full w-full items-center justify-center p-8"><Loader2 className="h-8 w-8 animate-spin" /></div>;
    }

    return (
        <Card className="h-[calc(100vh-10rem)] w-full flex flex-col">
            <CardHeader><CardTitle className="flex items-center gap-2"><MessageSquare /> Workspace Chat</CardTitle></CardHeader>
            <CardContent className="flex-1 grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 h-full min-h-0">
                <ChannelList
                    channels={channels || []}
                    selectedChannelId={selectedChannelId}
                    onSelectChannel={setSelectedChannelId}
                    openCreateChannelDialog={() => setIsCreateChannelOpen(true)}
                />
                <div className="border rounded-lg flex flex-col h-full">
                    {selectedChannelId ? (
                        <>
                            <MessageView channelId={selectedChannelId} />
                            <MessageInput channelId={selectedChannelId} user={user} />
                        </>
                    ) : (
                        <div className="flex-1 flex items-center justify-center text-muted-foreground">Select a channel to start chatting</div>
                    )}
                </div>
            </CardContent>
            <CreateChannelDialog isOpen={isCreateChannelOpen} onOpenChange={setIsCreateChannelOpen} allUsers={allUsers || []} />
        </Card>
    );
}

// ChannelList Component
function ChannelList({ channels, selectedChannelId, onSelectChannel, openCreateChannelDialog }: { channels: ChatChannel[], selectedChannelId: string | null, onSelectChannel: (id: string) => void, openCreateChannelDialog: () => void }) {
    return (
        <div className="border rounded-lg p-2 flex flex-col">
            <div className="flex items-center justify-between p-2">
                <h3 className="font-semibold">Channels</h3>
                <Button variant="ghost" size="icon" onClick={openCreateChannelDialog}><Plus className="h-4 w-4" /></Button>
            </div>
            <ScrollArea className="flex-1">
                <div className="space-y-1">
                {channels.map(channel => (
                    <Button
                        key={channel.id}
                        variant={selectedChannelId === channel.id ? 'secondary' : 'ghost'}
                        className="w-full justify-start flex-col items-start h-auto py-2"
                        onClick={() => onSelectChannel(channel.id)}
                    >
                        <div className="font-semibold"># {channel.name}</div>
                        <div className="text-xs text-muted-foreground truncate w-full">{channel.lastMessageAuthor}: {channel.lastMessageText}</div>
                    </Button>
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
                        <AvatarFallback>{msg.authorName.charAt(0)}</AvatarFallback>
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
