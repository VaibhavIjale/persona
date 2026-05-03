import { motion } from "framer-motion";
import { OpenaiMessage } from "@workspace/api-client-react";

interface ChatMessageProps {
  message: OpenaiMessage;
  avatarName: string;
  avatarImageBase64?: string | null;
}

export function ChatMessage({ message, avatarName, avatarImageBase64 }: ChatMessageProps) {
  const isUser = message.role === "user";

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, ease: "easeOut" }}
      className={`flex items-end gap-3 ${isUser ? "flex-row-reverse" : "flex-row"}`}
    >
      {!isUser && (
        <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border border-primary/30 bg-muted shadow-[0_0_12px_rgba(0,229,255,0.2)]">
          {avatarImageBase64 ? (
            <img
              src={avatarImageBase64.startsWith("data:") ? avatarImageBase64 : `data:image/jpeg;base64,${avatarImageBase64}`}
              alt={avatarName}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-primary">
              {avatarName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      )}

      <div className={`flex flex-col gap-1 max-w-[75%] ${isUser ? "items-end" : "items-start"}`}>
        <span className="text-xs text-muted-foreground px-1">
          {isUser ? "You" : avatarName}
        </span>
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-md ${
            isUser
              ? "bg-primary text-primary-foreground rounded-br-sm"
              : "bg-card border border-white/5 text-foreground rounded-bl-sm shadow-[0_0_16px_rgba(0,229,255,0.05)]"
          }`}
        >
          {message.content}
        </div>
      </div>
    </motion.div>
  );
}

interface StreamingMessageProps {
  content: string;
  avatarName: string;
  avatarImageBase64?: string | null;
}

export function StreamingMessage({ content, avatarName, avatarImageBase64 }: StreamingMessageProps) {
  return (
    <div className="flex items-end gap-3 flex-row">
      <div className="w-8 h-8 rounded-full overflow-hidden flex-shrink-0 border border-primary/30 bg-muted shadow-[0_0_12px_rgba(0,229,255,0.2)]">
        {avatarImageBase64 ? (
          <img
            src={avatarImageBase64.startsWith("data:") ? avatarImageBase64 : `data:image/jpeg;base64,${avatarImageBase64}`}
            alt={avatarName}
            className="w-full h-full object-cover"
          />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-xs font-semibold text-primary">
            {avatarName.charAt(0).toUpperCase()}
          </div>
        )}
      </div>
      <div className="flex flex-col gap-1 max-w-[75%] items-start">
        <span className="text-xs text-muted-foreground px-1">{avatarName}</span>
        <div className="rounded-2xl rounded-bl-sm px-4 py-3 text-sm leading-relaxed bg-card border border-primary/20 text-foreground shadow-[0_0_16px_rgba(0,229,255,0.1)]">
          {content}
          <span className="inline-block w-0.5 h-3.5 bg-primary ml-1 animate-pulse align-middle" />
        </div>
      </div>
    </div>
  );
}
