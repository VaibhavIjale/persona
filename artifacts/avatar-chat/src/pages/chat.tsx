import { useState, useRef, useEffect, useCallback } from "react";
import { useParams, useSearch, Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { ArrowLeft, Send, Loader2 } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import {
  useGetAvatar,
  useGetOpenaiConversation,
  useCreateOpenaiConversation,
  useListOpenaiConversations,
  getGetOpenaiConversationQueryKey,
  OpenaiMessage,
} from "@workspace/api-client-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { Avatar3D } from "@/components/Avatar3D";
import { ChatMessage, StreamingMessage } from "@/components/ChatMessage";

export default function AvatarChat() {
  const { id } = useParams<{ id: string }>();
  const search = useSearch();
  const queryClient = useQueryClient();

  const avatarId = parseInt(id ?? "0", 10);
  const convIdFromUrl = new URLSearchParams(search).get("conv");

  const [activeConversationId, setActiveConversationId] = useState<number | null>(
    convIdFromUrl ? parseInt(convIdFromUrl, 10) : null
  );
  const [input, setInput] = useState("");
  const [streamingContent, setStreamingContent] = useState<string | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [localMessages, setLocalMessages] = useState<OpenaiMessage[]>([]);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const { data: avatar, isLoading: avatarLoading } = useGetAvatar(avatarId, {
    query: { enabled: !!avatarId, queryKey: ["getAvatar", avatarId] },
  });

  const { data: conversations } = useListOpenaiConversations(
    { avatarId },
    { query: { enabled: !!avatarId, queryKey: ["listConversations", avatarId] } }
  );

  const { data: conversation, isLoading: convLoading } = useGetOpenaiConversation(
    activeConversationId ?? 0,
    {
      query: {
        enabled: !!activeConversationId,
        queryKey: getGetOpenaiConversationQueryKey(activeConversationId ?? 0),
      },
    }
  );

  const createConversation = useCreateOpenaiConversation();

  useEffect(() => {
    if (conversation?.messages) {
      setLocalMessages(conversation.messages);
    }
  }, [conversation?.messages]);

  useEffect(() => {
    if (!activeConversationId && conversations && conversations.length > 0 && avatar) {
      setActiveConversationId(conversations[0].id);
    } else if (!activeConversationId && conversations && conversations.length === 0 && avatar) {
      createConversation.mutate(
        { data: { title: `Chat with ${avatar.name}`, avatarId } },
        {
          onSuccess: (conv) => setActiveConversationId(conv.id),
        }
      );
    }
  }, [conversations, avatar, activeConversationId, avatarId]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [localMessages, streamingContent]);

  const sendMessage = useCallback(async () => {
    if (!input.trim() || isSending || !activeConversationId) return;

    const content = input.trim();
    setInput("");
    setIsSending(true);

    const optimisticUserMsg: OpenaiMessage = {
      id: Date.now(),
      conversationId: activeConversationId,
      role: "user",
      content,
      createdAt: new Date().toISOString(),
    };
    setLocalMessages((prev) => [...prev, optimisticUserMsg]);
    setStreamingContent("");

    try {
      const response = await fetch(`/api/openai/conversations/${activeConversationId}/messages`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ content }),
      });

      if (!response.ok || !response.body) {
        throw new Error("Failed to send message");
      }

      const reader = response.body.getReader();
      const decoder = new TextDecoder();
      let buffer = "";
      let fullContent = "";

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const blocks = buffer.split("\n\n");
        buffer = blocks.pop() ?? "";

        for (const block of blocks) {
          if (block.startsWith("data: ")) {
            try {
              const data = JSON.parse(block.slice(6));
              if (data.content) {
                fullContent += data.content;
                setStreamingContent(fullContent);
              }
              if (data.done) {
                const assistantMsg: OpenaiMessage = {
                  id: Date.now() + 1,
                  conversationId: activeConversationId,
                  role: "assistant",
                  content: fullContent,
                  createdAt: new Date().toISOString(),
                };
                setLocalMessages((prev) => [...prev, assistantMsg]);
                setStreamingContent(null);
                await queryClient.invalidateQueries({
                  queryKey: getGetOpenaiConversationQueryKey(activeConversationId),
                });
              }
            } catch {
              // skip malformed
            }
          }
        }
      }
    } catch (err) {
      setStreamingContent(null);
    } finally {
      setIsSending(false);
    }
  }, [input, isSending, activeConversationId, queryClient]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      sendMessage();
    }
  };

  const isSpeaking = streamingContent !== null && streamingContent.length > 0;

  if (avatarLoading) {
    return (
      <div className="h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!avatar) {
    return (
      <div className="h-screen flex flex-col items-center justify-center gap-4">
        <p className="text-muted-foreground">Avatar not found</p>
        <Link href="/">
          <Button variant="outline">Back to Avatars</Button>
        </Link>
      </div>
    );
  }

  return (
    <div className="h-screen flex flex-col overflow-hidden">
      <div className="flex items-center gap-4 px-6 py-4 border-b border-white/5 flex-shrink-0">
        <Link href="/">
          <button
            className="flex items-center gap-2 text-muted-foreground hover:text-foreground transition-colors text-sm"
            data-testid="button-back"
          >
            <ArrowLeft className="w-4 h-4" />
            Avatars
          </button>
        </Link>
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-full overflow-hidden border border-primary/30 shadow-[0_0_12px_rgba(0,229,255,0.25)]">
            {avatar.imageBase64 ? (
              <img
                src={avatar.imageBase64.startsWith("data:") ? avatar.imageBase64 : `data:image/jpeg;base64,${avatar.imageBase64}`}
                alt={avatar.name}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full bg-muted flex items-center justify-center text-primary text-sm font-bold">
                {avatar.name.charAt(0).toUpperCase()}
              </div>
            )}
          </div>
          <div>
            <h2 className="text-sm font-display font-semibold text-foreground">{avatar.name}</h2>
            <div className="flex items-center gap-1.5">
              <div className={`w-1.5 h-1.5 rounded-full ${isSpeaking ? "bg-primary animate-pulse" : "bg-green-500"}`} />
              <span className="text-xs text-muted-foreground">{isSpeaking ? "Speaking..." : "Online"}</span>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        <div className="w-1/2 relative bg-gradient-to-b from-[hsl(270,70%,6%)] to-[hsl(240,60%,3%)] flex-shrink-0">
          <div className="absolute inset-0">
            <Avatar3D imageBase64={avatar.imageBase64} isSpeaking={isSpeaking} />
          </div>

          <AnimatePresence>
            {isSpeaking && (
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: 10 }}
                className="absolute bottom-6 left-1/2 -translate-x-1/2 flex items-center gap-2 px-3 py-1.5 rounded-full bg-black/60 backdrop-blur border border-primary/30"
              >
                <div className="flex gap-0.5">
                  {[0, 1, 2].map((i) => (
                    <motion.div
                      key={i}
                      className="w-0.5 h-3 bg-primary rounded-full"
                      animate={{ scaleY: [0.4, 1, 0.4] }}
                      transition={{ repeat: Infinity, duration: 0.7, delay: i * 0.15 }}
                    />
                  ))}
                </div>
                <span className="text-xs text-primary font-medium">{avatar.name} is speaking</span>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        <div className="w-1/2 flex flex-col border-l border-white/5">
          <div className="flex-1 overflow-y-auto px-5 py-5 space-y-4 scroll-smooth">
            {convLoading ? (
              <div className="space-y-4">
                <Skeleton className="h-12 w-3/4 rounded-2xl" />
                <Skeleton className="h-16 w-2/3 rounded-2xl ml-auto" />
                <Skeleton className="h-10 w-3/4 rounded-2xl" />
              </div>
            ) : localMessages.length === 0 && !streamingContent ? (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="flex flex-col items-center justify-center h-full text-center py-16"
              >
                <div className="w-14 h-14 rounded-full bg-primary/10 border border-primary/20 flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(0,229,255,0.1)]">
                  <Send className="w-5 h-5 text-primary" />
                </div>
                <p className="text-sm font-medium text-foreground mb-1">Start the conversation</p>
                <p className="text-xs text-muted-foreground max-w-48">
                  Ask {avatar.name} anything — they'll respond as themselves.
                </p>
              </motion.div>
            ) : (
              <>
                {localMessages.map((msg) => (
                  <ChatMessage
                    key={msg.id}
                    message={msg}
                    avatarName={avatar.name}
                    avatarImageBase64={avatar.imageBase64}
                  />
                ))}
                {streamingContent !== null && (
                  <StreamingMessage
                    content={streamingContent}
                    avatarName={avatar.name}
                    avatarImageBase64={avatar.imageBase64}
                  />
                )}
              </>
            )}
            <div ref={messagesEndRef} />
          </div>

          <div className="p-4 border-t border-white/5 flex gap-3 items-end">
            <Textarea
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={`Ask ${avatar.name} something...`}
              className="resize-none min-h-[48px] max-h-32 bg-muted/40 border-white/10 focus:border-primary/50 transition-colors text-sm"
              rows={1}
              disabled={isSending}
              data-testid="input-message"
            />
            <Button
              onClick={sendMessage}
              disabled={!input.trim() || isSending || !activeConversationId}
              size="icon"
              className="flex-shrink-0 shadow-[0_0_12px_rgba(0,229,255,0.15)]"
              data-testid="button-send"
            >
              {isSending ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
