"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { Image as ImageIcon, MessageCircle, Plus, Settings, Trash2, Users, Vote } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, RoomItem } from "@/lib/api";

export default function RoomsPage() {
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [inviteCode, setInviteCode] = useState("");
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<RoomItem[]>("/api/v1/rooms")
      .then((res) => setRooms(res))
      .catch((err: unknown) => {
        setMsg(err instanceof Error ? err.message : "No se pudieron cargar tus Rooms.");
      })
      .finally(() => setLoading(false));
  }, []);

  async function handleJoin(e: React.FormEvent) {
    e.preventDefault();
    if (!inviteCode.trim()) return;
    try {
      const joined = await apiRequest<RoomItem>("/api/v1/rooms/join", {
        method: "POST",
        body: JSON.stringify({ invite_code: inviteCode.trim() })
      });
      setRooms((prev) => [joined, ...prev.filter((r) => r.id !== joined.id)]);
      setInviteCode("");
      setMsg(`¡Te uniste a ${joined.name}!`);
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "No se encontró ese código.");
    }
  }

  async function handleDeleteRoom(roomId: string, roomName: string) {
    if (!window.confirm(`¿Eliminar o salir de "${roomName}"?`)) return;
    try {
      await apiRequest(`/api/v1/rooms/${roomId}`, { method: "DELETE" });
      setRooms((prev) => prev.filter((r) => r.id !== roomId));
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "No se pudo eliminar la Room.");
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <div className="flex items-center justify-between pt-1">
          <h1 className="font-pixel text-4xl text-[#0054E3]">Mis Rooms</h1>
          <Link
            href="/rooms/create"
            className="win9x-btn px-3 py-1.5 rounded-xl bg-[#FF66B3] text-white font-pixel text-xl flex items-center gap-1"
          >
            <Plus className="w-4 h-4" /> Crear Room
          </Link>
        </div>

        <RetroWindow title="Unirse por código">
          <form onSubmit={handleJoin} className="flex gap-2">
            <input
              type="text"
              value={inviteCode}
              onChange={(e) => setInviteCode(e.target.value)}
              placeholder="Ingresa código de invitación"
              className="win9x-inset flex-1 px-3 py-1.5 rounded-lg text-xs"
            />
            <button
              type="submit"
              className="win9x-btn px-3 py-1.5 rounded-lg bg-[#7EF29D] font-pixel text-base"
            >
              Unirse
            </button>
          </form>
          {msg && <p className="text-xs text-[#0054E3] mt-1.5 font-semibold">{msg}</p>}
        </RetroWindow>

        <div className="space-y-3">
          {loading ? (
            <RetroWindow title="Cargando...">
              <p className="text-xs text-[#2D2A32]/75">Cargando tus Rooms...</p>
            </RetroWindow>
          ) : rooms.length === 0 ? (
            <RetroWindow title="Sin Rooms todavía" pink>
              <div className="space-y-2.5 text-xs">
                <p className="text-[#2D2A32]/85">
                  Aún no perteneces a ninguna Room. Crea una nueva o únete con un código arriba.
                </p>
                <Link
                  href="/rooms/create"
                  className="win9x-btn inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#FF66B3] text-white font-pixel text-base"
                >
                  <Plus className="w-3.5 h-3.5" /> Crear mi primera Room
                </Link>
              </div>
            </RetroWindow>
          ) : (
            rooms.map((room) => (
              <RetroWindow key={room.id} title={room.name} pink={room.icon_key === "heart"}>
                <div className="space-y-2.5">
                  <Link href={`/rooms/${room.id}`} className="block space-y-1.5 hover:opacity-90">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#2D2A32]/85 font-semibold underline decoration-dotted">
                        {room.description || "Sin descripción (toca para abrir Room)"}
                      </span>
                      <span className="px-2 py-0.5 rounded-full bg-[#FFF394] border border-[#2D2A32] font-pixel text-sm flex items-center gap-1 shrink-0">
                        <Users className="w-3 h-3" /> {room.member_count} / {room.max_members}
                      </span>
                    </div>
                  </Link>

                  <div className="flex items-center justify-between text-[11px] text-[#2D2A32]/70">
                    <span>
                      Código: <code className="bg-white px-1.5 py-0.5 rounded border">{room.invite_code}</code>
                    </span>
                    <Link
                      href={`/rooms/${room.id}`}
                      className="win9x-btn px-2 py-0.5 rounded bg-[#ECE9D8] font-pixel text-sm flex items-center gap-1 text-[#0054E3]"
                    >
                      <Settings className="w-3 h-3" /> Abrir / Editar
                    </Link>
                  </div>

                  <div className="grid grid-cols-4 gap-1.5">
                    <Link
                      href={`/chat?room=${room.id}&name=${encodeURIComponent(room.name)}`}
                      className="win9x-btn py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base flex items-center justify-center gap-1"
                    >
                      <MessageCircle className="w-3.5 h-3.5" /> Chat
                    </Link>
                    <Link
                      href={`/vote?room=${room.id}`}
                      className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-base flex items-center justify-center gap-1"
                    >
                      <Vote className="w-3.5 h-3.5" /> Votar
                    </Link>
                    <Link
                      href={`/gallery?room=${room.id}`}
                      className="win9x-btn py-1.5 rounded-lg bg-[#C5B4FF] font-pixel text-base flex items-center justify-center gap-1"
                    >
                      <ImageIcon className="w-3.5 h-3.5" /> Galería
                    </Link>
                    <button
                      type="button"
                      onClick={() => handleDeleteRoom(room.id, room.name)}
                      className="win9x-btn py-1.5 rounded-lg bg-[#FF8A8A] font-pixel text-base flex items-center justify-center gap-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Borrar
                    </button>
                  </div>
                </div>
              </RetroWindow>
            ))
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}