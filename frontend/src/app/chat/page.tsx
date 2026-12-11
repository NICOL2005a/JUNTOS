"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Send } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import { apiRequest, ChatMessageItem } from "@/lib/api";

const DEMO_MESSAGES: ChatMessageItem[] = [
  {
    id: "m1",
    room_id: "room-cole",
    sender_id: "u2",
    sender_name: "Diego",
    content: "¿Qué hacemos este viernes? Vi este lugar en TikTok:",
    shared_url: "https://www.tiktok.com/@ejemplo/video/123",
    extraction: {
      source_url: "https://www.tiktok.com/@ejemplo/video/123",
      platform: "tiktok",
      place_name: "Ramen & Arcade Retro",
      city_or_zone: "Roma Norte, CDMX",
      location_confidence: "medium",
      price_summary: "$250 - $380 MXN p/p",
      currency: "MXN",
      category: "Comida",
      what_is_there: "Ramen artesanal, maquinitas arcade Y2K y postres.",
      recommended_for: ["amigos", "pareja"],
      suggested_title: "Ramen & Arcade Retro",
      summary: "Plan ideal para viernes por la noche.",
      is_restricted_or_ambiguous: false,
      match_percentage: 92
    },
    created_at: "2026-12-11T14:05:00"
  },
  {
    id: "m2",
    room_id: "room-cole",
    sender_id: "u1",
    sender_name: "Claudia",
    content: "¡Me encanta! Lo mando a votación en la Room.",
    created_at: "2026-12-11T14:07:00"
  }
];

function ChatContent() {
  const searchParams = useSearchParams();
  const roomId = searchParams.get("room") || "room-cole";
  const roomName = searchParams.get("name") || "Amigos del cole";

  const [messages, setMessages] = useState<ChatMessageItem[]>(DEMO_MESSAGES);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);

  useEffect(() => {
    apiRequest<ChatMessageItem[]>(`/api/v1/rooms/${roomId}/messages`)
      .then((res) => {
        if (res.length) setMessages(res);
      })
      .catch(() => {});
  }, [roomId]);

  async function handleSend(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    const content = text.trim();
    setText("");
    setSending(true);
    try {
      const created = await apiRequest<ChatMessageItem>(`/api/v1/rooms/${roomId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, auto_extract_video: true })
      });
      setMessages((prev) => [...prev, created]);
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          room_id: roomId,
          sender_id: "me",
          sender_name: "Claudia",
          content,
          created_at: new Date().toISOString()
        }
      ]);
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 flex flex-col gap-3">
        <RetroWindow title={`Chat - ${roomName}`} showBack backHref="/rooms" className="flex-1 flex flex-col">
          <div className="space-y-3 max-h-[480px] overflow-y-auto pr-1">
            {messages.map((m) => (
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
                {m.extraction && <VideoExtractionCard extraction={m.extraction} />}
              </div>
            ))}
          </div>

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
              disabled={sending}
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
