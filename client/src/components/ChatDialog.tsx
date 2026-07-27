import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { useLanguage } from "@/contexts/LanguageContext";
import { CheckCheck, Check, Loader2, MessageSquare, Send } from "lucide-react";
import { useEffect, useRef } from "react";

export type ChatMessage = {
  id: number;
  senderType: "admin" | "supervisor" | "driver";
  senderName: string | null;
  body: string;
  isRead: boolean;
  readAt: Date | string | null;
  createdAt: Date | string;
};

/**
 * نافذة محادثة مستمرة قابلة لإعادة الاستخدام.
 * viewer = "staff" (إدارة/مشرف): رسائله تظهر يميناً، ورسائل المندوب يساراً.
 * viewer = "driver": رسائله تظهر يميناً، ورسائل الإدارة/المشرف يساراً.
 */
export default function ChatDialog(props: {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  title: string;
  subtitle?: string;
  viewer: "staff" | "driver";
  messages: ChatMessage[];
  isLoading?: boolean;
  inputValue: string;
  onInputChange: (v: string) => void;
  onSend: () => void;
  sending?: boolean;
}) {
  const { t, dir, language } = useLanguage();
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const lastCountRef = useRef(0);

  // تمرير تلقائي لأسفل عند وصول رسائل جديدة أو فتح النافذة
  useEffect(() => {
    if (!props.open) return;
    if (props.messages.length !== lastCountRef.current) {
      lastCountRef.current = props.messages.length;
      requestAnimationFrame(() => {
        scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
      });
    }
  }, [props.open, props.messages.length]);

  const isMine = (m: ChatMessage) =>
    props.viewer === "driver" ? m.senderType === "driver" : m.senderType !== "driver";

  const senderLabel = (m: ChatMessage) => {
    if (m.senderType === "admin") return m.senderName || t("chatSenderAdmin");
    if (m.senderType === "supervisor")
      return `${t("chatSenderSupervisor")} ${m.senderName ?? ""}`.trim();
    return m.senderName || t("chatSenderDriver");
  };

  const fmt = (d: Date | string) =>
    new Date(d).toLocaleString(language === "ar" ? "ar" : "en", {
      dateStyle: "short",
      timeStyle: "short",
    });

  const canSend = props.inputValue.trim().length > 0 && !props.sending;

  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent dir={dir} className="max-w-md p-0 gap-0 overflow-hidden">
        <DialogHeader
          className={`px-4 py-3 border-b bg-muted/40 ${dir === "rtl" ? "text-right sm:text-right" : "text-left sm:text-left"}`}
        >
          <DialogTitle className="flex items-center gap-2 text-base">
            <MessageSquare className="h-4 w-4 text-primary" />
            {props.title}
          </DialogTitle>
          {props.subtitle ? (
            <DialogDescription className="text-xs">{props.subtitle}</DialogDescription>
          ) : null}
        </DialogHeader>

        {/* الرسائل */}
        <div ref={scrollRef} className="h-80 overflow-y-auto px-3 py-3 space-y-2 bg-background">
          {props.isLoading ? (
            <div className="flex items-center justify-center h-full">
              <Loader2 className="h-5 w-5 animate-spin text-muted-foreground" />
            </div>
          ) : props.messages.length === 0 ? (
            <p className="text-sm text-muted-foreground text-center pt-24">{t("chatEmpty")}</p>
          ) : (
            props.messages.map((m) => {
              const mine = isMine(m);
              return (
                <div key={m.id} className={`flex ${mine ? "justify-end" : "justify-start"}`}>
                  <div
                    className={`max-w-[80%] rounded-2xl px-3 py-2 text-sm shadow-sm ${
                      mine
                        ? "bg-primary text-primary-foreground rounded-br-sm"
                        : "bg-muted text-foreground rounded-bl-sm"
                    }`}
                  >
                    <p
                      className={`text-[10px] font-medium mb-0.5 ${
                        mine ? "text-primary-foreground/80" : "text-muted-foreground"
                      }`}
                    >
                      {senderLabel(m)}
                    </p>
                    <p className="whitespace-pre-wrap break-words leading-snug">{m.body}</p>
                    <div
                      className={`flex items-center gap-1 mt-1 text-[10px] ${
                        mine ? "text-primary-foreground/70 justify-end" : "text-muted-foreground"
                      }`}
                    >
                      <span>{fmt(m.createdAt)}</span>
                      {mine &&
                        (m.isRead ? (
                          <CheckCheck className="h-3.5 w-3.5 text-sky-300" />
                        ) : (
                          <Check className="h-3.5 w-3.5" />
                        ))}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* الإدخال */}
        <div className="border-t p-3 flex items-end gap-2 bg-muted/30">
          <Textarea
            rows={1}
            className="min-h-10 max-h-28 resize-none flex-1"
            placeholder={t("chatInputPlaceholder")}
            value={props.inputValue}
            onChange={(e) => props.onInputChange(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                e.preventDefault();
                if (canSend) props.onSend();
              }
            }}
          />
          <Button size="icon" className="h-10 w-10 shrink-0" disabled={!canSend} onClick={props.onSend}>
            {props.sending ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <Send className={`h-4 w-4 ${dir === "rtl" ? "-scale-x-100" : ""}`} />
            )}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
