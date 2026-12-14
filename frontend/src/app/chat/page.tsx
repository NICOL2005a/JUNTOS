"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Check, CheckCircle2, Send, X } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import { apiRequest, ChatMessageItem, PlanItem } from "@/lib/api";

function defaultDateTimeLocal() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
}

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
  const [calMsg, setCalMsg] = useState<string | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleAt, setScheduleAt] = useState(defaultDateTimeLocal());
  const [savingCal, setSavingCal] = useState(false);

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
        setPolls(roomPlans.filter((p) => ["voting", "proposed", "scheduled"].includes(p.status)));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar el chat.");
      })
      .finally(() => setLoading(false));
  }, [roomId]);

  async function handleVote(planId: string, vote: "yes" | "no") {
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/vote`, {
        method: "POST",
        body: JSON.stringify({ vote })
      });
      setPolls((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo registrar tu voto.");
    }
  }

  async function handleMarkVisited(planId: string) {
    try {
      await apiRequest<PlanItem>(`/api/v1/plans/${planId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" })
      });
      setPolls((prev) => prev.filter((p) => p.id !== planId));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo marcar como visitado.");
    }
  }

  async function handleAddToCalendar(plan: PlanItem) {
    if (!scheduleAt) return;
    setSavingCal(true);
    setError(null);
    setCalMsg(null);
    try {
      await apiRequest("/api/v1/calendar", {
        method: "POST",
        body: JSON.stringify({
          room_id: roomId || plan.room_id || undefined,
          plan_id: plan.id,
          title: plan.title,
          location_name: plan.place_name || plan.address || undefined,
          latitude: plan.latitude ?? undefined,
          longitude: plan.longitude ?? undefined,
          start_at: new Date(scheduleAt).toISOString()
        })
      });
      setSchedulingId(null);
      setCalMsg(`"${plan.title}" agregado al calendario.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo agregar al calendario.");
    } finally {
      setSavingCal(false);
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
              {polls.map((p) => {
                const yesCount = p.yes_votes ?? p.votes_count ?? 0;
                const noCount = p.no_votes ?? 0;
                const accepted = Boolean(p.is_accepted || p.status === "scheduled");
                return (
                  <div key={p.id} className="win9x-inset rounded-xl p-2.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{p.title}</p>
                        <p className="text-[#2D2A32]/75 truncate">{p.place_name || "Lugar por definir"}</p>
                      </div>
                      {accepted && (
                        <span className="px-2 py-0.5 rounded bg-[#7EF29D] border border-[#2D2A32] font-pixel text-xs flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3 h-3 text-[#0A6E31]" /> Aceptado
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleVote(p.id, "yes")}
                        className={`win9x-btn flex-1 py-1 rounded font-pixel text-sm flex items-center justify-center gap-1 ${
                          p.user_vote === "yes" ? "bg-[#7EF29D]" : "bg-white"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5 text-[#0A6E31]" /> Sí ({yesCount})
                      </button>
                      <button
                        type="button"
                        onClick={() => handleVote(p.id, "no")}
                        className={`win9x-btn flex-1 py-1 rounded font-pixel text-sm flex items-center justify-center gap-1 ${
                          p.user_vote === "no" ? "bg-[#FF9EC7]" : "bg-white"
                        }`}
                      >
                        <X className="w-3.5 h-3.5 text-red-700" /> No ({noCount})
                      </button>
                    </div>
                    {accepted && (
                      <div className="space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <button
                            type="button"
                            onClick={() => setSchedulingId(schedulingId === p.id ? null : p.id)}
                            className="win9x-btn py-1 rounded bg-[#FFF394] font-pixel text-sm flex items-center justify-center gap-1"
                          >
                            <CalendarDays className="w-3.5 h-3.5" /> Agregar a calendario
                          </button>
                          <button
                            type="button"
                            onClick={() => handleMarkVisited(p.id)}
                            className="win9x-btn py-1 rounded bg-[#8BD3FF] font-pixel text-sm"
                          >
                            Ya visitado
                          </button>
                        </div>
                        {schedulingId === p.id && (
                          <div className="flex gap-2 items-center">
                            <input
                              type="datetime-local"
                              value={scheduleAt}
                              onChange={(e) => setScheduleAt(e.target.value)}
                              className="win9x-inset flex-1 px-2 py-1 rounded text-xs"
                            />
                            <button
                              type="button"
                              disabled={savingCal}
                              onClick={() => handleAddToCalendar(p)}
                              className="win9x-btn px-3 py-1 rounded bg-[#7EF29D] font-pixel text-sm"
                            >
                              {savingCal ? "..." : "Guardar"}
                            </button>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {calMsg && (
                <div className="flex items-center justify-between text-xs font-bold text-[#0A6E31]">
                  <span>{calMsg}</span>
                  <Link href="/calendar" className="underline text-[#0054E3]">
                    Ver calendario
                  </Link>
                </div>
              )}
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