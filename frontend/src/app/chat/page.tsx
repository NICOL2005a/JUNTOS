"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Send, Vote } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import { apiRequest, ChatMessageItem, PlanItem } from "@/lib/api";

function ChatContent() {
  const searchParams = useSearchParams();
  const roomId = searchParams.get("room") || "";
  const roomName = searchParams.get("name") || "Room";

  const [messages, setMessages] = useState<ChatMessageItem[]>([]);
  const [polls, setPolls] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!roomId) {
      setLoading(false);
      return;
    }
    Promise.all([
      apiRequest<ChatMessageItem[]>(`/api/v1/rooms/${roomId}/messages`),
      apiRequest<PlanItem[]>(`/api/v1/plans?room_id=${roomId}`)
    ])
      .then(([msgs, roomPlans]) => {
        setMessages(msgs);
        setPolls(roomPlans.filter((p) => p.status === "voting" || p.status === "proposed"));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar el chat.");
      })
      .finally(() => setLoading(false));
  }, [roomId]);

  async function handleVote(planId: string) {
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/vote`, { method: "POST" });
      setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo registrar tu voto.");
    }
  }

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || !roomId) return;
    const content = text.trim();
    setText("");
    setSending(true);
    setError(null);
    try {
      const created = await apiRequest<ChatMessageItem>(`/api/v1/rooms/${roomId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, auto_extract_video: true })
      });
      setMessages((prev) => [...prev, created]);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo enviar el mensaje.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 flex flex-col gap-3">
        {polls.length > 0 && (
          <RetroWindow title="Votación activa en esta Room" pink>
            <div className="space-y-2">
              {polls.map((p) => (
                <div key={p.id} className="win9x-inset rounded-xl p-2 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{p.title}</p>
                    <p className="text-[#2D2A32]/75 truncate">{p.place_name || "Lugar por definir"}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVote(p.id)}
                    className={`win9x-btn px-2.5 py-1 rounded font-pixel text-sm flex items-center gap-1 shrink-0 ${
                      p.user_voted ? "bg-[#7EF29D]" : "bg-[#FFF394]"
                    }`}
                  >
                    <Vote className="w-3.5 h-3.5" />
                    {p.user_voted ? "Votado" : "Votar"} ({p.votes_count}/{p.target_votes})
                  </button>
                </div>
              ))}
            </div>
          </RetroWindow>
        )}

        <RetroWindow title={`Chat - ${roomName}`} showBack backHref={roomId ? `/rooms/${roomId}` : "/rooms"} className="flex-1 flex flex-col">
          {!roomId ? (
            <p className="text-xs text-[#2D2A32]/75">Selecciona una Room desde la pestaña Rooms para abrir su chat.</p>
          ) : loading ? (
            <p className="text-xs text-[#2D2A32]/75">Cargando mensajes...</p>
          ) : (
            <div className="space-y-3 max-h-[440px] overflow-y-auto pr-1">
              {messages.length === 0 ? (
                <p className="text-xs text-[#2D2A32]/70">Aún no hay mensajes. ¡Empieza la conversación o pega un link!</p>
              ) : (
                messages.map((m) => (
                  <div key={m.id} className="space-y-1.5">
                    <div className="win9x-inset rounded-xl p-2.5 text-xs">
                      <div className="flex items-center justify-between mb-1">
                        <strong className="text-[#0054E3]">{m.sender_name || "Miembro"}</strong>
                        <span className="text-[10px] text-[#2D2A32]/60">
                          {m.created_at
                            ? new Date(m.created_at).toLocaleTimeString("es-MX", {
                                hour: "2-digit",
                                minute: "2-digit"
                              })
                            : "Ahora"}
                        </span>
                      </div>
                      <p className="text-sm text-[#1F1D2B]">{m.content}</p>
                    </div>
                    {m.extraction && <VideoExtractionCard extraction={m.extraction} roomId={roomId} />}
                  </div>
                ))
              )}
            </div>
          )}

          {error && <p className="text-xs font-bold text-red-600 mt-2">{error}</p>}

          <form onSubmit={handleSend} className="flex gap-2 mt-3 pt-2 border-t border-[#2D2A32]/20">
            <input
              type="text"
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Escribe un mensaje o pega un link de video..."
              className="win9x-inset flex-1 px-3 py-2 rounded-lg text-xs"
            />
            <button
              type="submit"
              disabled={sending || !roomId}
              className="win9x-btn px-3 py-2 rounded-lg bg-[#FF66B3] text-white font-pixel text-base flex items-center gap-1"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}

export default function ChatPage() {
  return (
    <Suspense fallback={<div className="p-4 font-pixel text-xl">Cargando chat...</div>}>
      <ChatContent />
    </Suspense>
  );
}