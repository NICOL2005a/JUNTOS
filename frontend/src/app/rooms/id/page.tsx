"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarDays, CheckCircle2, Image as ImageIcon, MapPin, MessageCircle, Save, Users, Vote } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, CalendarEventItem, PlanItem, RoomItem } from "@/lib/api";

interface RoomMember {
  user_id: string;
  role: "admin" | "member";
  full_name?: string | null;
  avatar_url?: string | null;
  tastes: string[];
}

export default function RoomDetailPage() {
  const params = useParams();
  const roomId = String(params.id || "");

  const [room, setRoom] = useState<RoomItem | null>(null);
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!roomId) return;
    Promise.all([
      apiRequest<RoomItem>(`/api/v1/rooms/${roomId}`),
      apiRequest<RoomMember[]>(`/api/v1/rooms/${roomId}/members`),
      apiRequest<PlanItem[]>(`/api/v1/plans?room_id=${roomId}`),
      apiRequest<CalendarEventItem[]>(`/api/v1/calendar?room_id=${roomId}`)
    ])
      .then(([roomData, membersData, plansData, eventsData]) => {
        setRoom(roomData);
        setName(roomData.name);
        setDescription(roomData.description || "");
        setMembers(membersData);
        setPlans(plansData);
        setEvents(eventsData);
      })
      .catch((err: unknown) => {
        setMsg(err instanceof Error ? err.message : "No se pudo cargar la Room.");
      })
      .finally(() => setLoading(false));
  }, [roomId]);

  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setMsg(null);
    try {
      const updated = await apiRequest<RoomItem>(`/api/v1/rooms/${roomId}`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim(), description: description.trim() })
      });
      setRoom(updated);
      setMsg("Cambios guardados.");
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "No se pudo actualizar la Room.");
    } finally {
      setSaving(false);
    }
  }

  async function handleVote(planId: string) {
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/vote`, { method: "POST" });
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: unknown) {
      setMsg(err instanceof Error ? err.message : "No se pudo registrar el voto.");
    }
  }

  const activeVotes = plans.filter((p) => p.status === "voting" || p.status === "proposed");
  const visitedPlans = plans.filter((p) => p.status === "completed" || p.status === "scheduled");

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title={room ? `Room: ${room.name}` : "Detalle de Room"} pink showBack backHref="/rooms">
          {loading ? (
            <p className="text-xs text-[#2D2A32]/75">Cargando información de la Room...</p>
          ) : (
            <div className="space-y-3">
              {room && (
                <p className="text-xs text-[#2D2A32]/80">
                  Código de invitación: <code className="bg-white px-1.5 py-0.5 rounded border">{room.invite_code}</code>
                </p>
              )}

              <div className="grid grid-cols-3 gap-1.5">
                <Link
                  href={`/chat?room=${roomId}&name=${encodeURIComponent(room?.name || "Room")}`}
                  className="win9x-btn py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base flex items-center justify-center gap-1"
                >
                  <MessageCircle className="w-3.5 h-3.5" /> Chat
                </Link>
                <Link
                  href={`/vote?room=${roomId}`}
                  className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-base flex items-center justify-center gap-1"
                >
                  <Vote className="w-3.5 h-3.5" /> Votar
                </Link>
                <Link
                  href={`/gallery?room=${roomId}`}
                  className="win9x-btn py-1.5 rounded-lg bg-[#C5B4FF] font-pixel text-base flex items-center justify-center gap-1"
                >
                  <ImageIcon className="w-3.5 h-3.5" /> Galería
                </Link>
              </div>

              <form onSubmit={handleSaveRoom} className="space-y-2 pt-2 border-t border-dashed border-[#2D2A32]/30">
                <p className="font-pixel text-base text-[#0054E3]">Editar Room</p>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nombre de la Room"
                  className="win9x-inset w-full px-3 py-1.5 rounded text-xs"
                />
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Descripción de la Room"
                  className="win9x-inset w-full px-3 py-1.5 rounded text-xs"
                />
                <button
                  type="submit"
                  disabled={saving}
                  className="win9x-btn px-3 py-1.5 rounded-lg bg-[#7EF29D] font-pixel text-base flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  {saving ? "Guardando..." : "Guardar cambios"}
                </button>
                {msg && <p className="text-xs font-semibold text-[#0054E3]">{msg}</p>}
              </form>
            </div>
          )}
        </RetroWindow>

        <RetroWindow title={`Integrantes (${members.length})`}>
          {members.length === 0 ? (
            <p className="text-xs text-[#2D2A32]/70">Sin integrantes visibles.</p>
          ) : (
            <div className="space-y-2">
              {members.map((m) => (
                <div key={m.user_id} className="win9x-inset rounded-xl p-2 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <Users className="w-4 h-4 text-[#0054E3] shrink-0" />
                    <span className="font-bold truncate">{m.full_name || "Usuario"}</span>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-xs uppercase shrink-0">
                    {m.role}
                  </span>
                </div>
              ))}
            </div>
          )}
        </RetroWindow>

        <RetroWindow title={`Votaciones activas (${activeVotes.length})`}>
          {activeVotes.length === 0 ? (
            <p className="text-xs text-[#2D2A32]/70">No hay votaciones activas en esta Room todavía.</p>
          ) : (
            <div className="space-y-2">
              {activeVotes.map((p) => (
                <div key={p.id} className="win9x-inset rounded-xl p-2.5 flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0">
                    <p className="font-bold truncate">{p.title}</p>
                    <p className="text-[#2D2A32]/75 flex items-center gap-1">
                      <MapPin className="w-3 h-3 text-[#FF4FA3] shrink-0" />
                      <span className="truncate">{p.place_name || "Lugar por definir"}</span>
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleVote(p.id)}
                    className={`win9x-btn px-2.5 py-1 rounded font-pixel text-sm shrink-0 ${
                      p.user_voted ? "bg-[#7EF29D]" : "bg-[#FFF394]"
                    }`}
                  >
                    {p.user_voted ? "Votado" : "Votar"} ({p.votes_count}/{p.target_votes})
                  </button>
                </div>
              ))}
            </div>
          )}
        </RetroWindow>

        <RetroWindow title="Lugares visitados y salidas agendadas">
          {visitedPlans.length === 0 && events.length === 0 ? (
            <p className="text-xs text-[#2D2A32]/70">Aún no hay salidas registradas en esta Room.</p>
          ) : (
            <div className="space-y-2 text-xs">
              {visitedPlans.map((p) => (
                <div key={p.id} className="win9x-inset rounded-xl p-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5 text-[#0A6E31]" /> {p.title}
                    </p>
                    <p className="text-[#2D2A32]/75">{p.place_name || "Sin lugar"}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#7EF29D] border border-[#2D2A32] font-pixel text-xs">
                    {p.status}
                  </span>
                </div>
              ))}
              {events.map((ev) => (
                <div key={ev.id} className="win9x-inset rounded-xl p-2 flex items-center justify-between gap-2">
                  <div>
                    <p className="font-bold flex items-center gap-1">
                      <CalendarDays className="w-3.5 h-3.5 text-[#0054E3]" /> {ev.title}
                    </p>
                    <p className="text-[#2D2A32]/75">{ev.location_name || "Lugar por definir"}</p>
                  </div>
                  <span className="px-2 py-0.5 rounded bg-[#8BD3FF] border border-[#2D2A32] font-pixel text-xs shrink-0">
                    {new Date(ev.start_at).toLocaleDateString("es-MX", { day: "2-digit", month: "short" })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}