"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { CalendarDays, Check, CheckCircle2, MapPin, MessageCircle, Save, Users, X } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, CalendarEventItem, PlanItem, RoomItem } from "@/lib/api";

interface RoomMember {
  user_id: string;
  full_name: string;
  avatar_url?: string | null;
  role: string;
}

function defaultDateTimeLocal() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
}

export default function RoomDetailPage() {
  const params = useParams<{ id: string }>();
  const roomId = params?.id || "";

  const [room, setRoom] = useState<RoomItem | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [members, setMembers] = useState<RoomMember[]>([]);
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [events, setEvents] = useState<CalendarEventItem[]>([]);
  const [saving, setSaving] = useState(false);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleAt, setScheduleAt] = useState(defaultDateTimeLocal());
  const [savingCal, setSavingCal] = useState(false);

  useEffect(() => {
    if (!roomId) return;
    Promise.all([
      apiRequest<RoomItem>(`/api/v1/rooms/${roomId}`),
      apiRequest<RoomMember[]>(`/api/v1/rooms/${roomId}/members`),
      apiRequest<PlanItem[]>(`/api/v1/plans?room_id=${roomId}`),
      apiRequest<CalendarEventItem[]>(`/api/v1/calendar?room_id=${roomId}`)
    ])
      .then(([r, m, p, ev]) => {
        setRoom(r);
        setName(r.name);
        setDescription(r.description || "");
        setMembers(m);
        setPlans(p);
        setEvents(ev);
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudo cargar la Room.");
      });
  }, [roomId]);

  async function handleSaveRoom(e: React.FormEvent) {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSavedMsg(null);
    setError(null);
    try {
      const updated = await apiRequest<RoomItem>(`/api/v1/rooms/${roomId}`, {
        method: "PUT",
        body: JSON.stringify({ name: name.trim(), description: description.trim() })
      });
      setRoom(updated);
      setSavedMsg("Cambios guardados.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo actualizar la Room.");
    } finally {
      setSaving(false);
    }
  }

  async function handleVote(planId: string, vote: "yes" | "no") {
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/vote`, {
        method: "POST",
        body: JSON.stringify({ vote })
      });
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo registrar el voto.");
    }
  }

  async function handleMarkVisited(planId: string) {
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" })
      });
      setPlans((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo marcar como visitado.");
    }
  }

  async function handleAddToCalendar(plan: PlanItem) {
    if (!scheduleAt) return;
    setSavingCal(true);
    setError(null);
    try {
      const created = await apiRequest<CalendarEventItem>("/api/v1/calendar", {
        method: "POST",
        body: JSON.stringify({
          room_id: roomId,
          plan_id: plan.id,
          title: plan.title,
          location_name: plan.place_name || plan.address || undefined,
          latitude: plan.latitude ?? undefined,
          longitude: plan.longitude ?? undefined,
          start_at: new Date(scheduleAt).toISOString()
        })
      });
      setEvents((prev) => [...prev, created]);
      setSchedulingId(null);
      setSavedMsg(`"${plan.title}" agregado al calendario.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo agregar al calendario.");
    } finally {
      setSavingCal(false);
    }
  }

  const activeVotes = plans.filter((p) => ["voting", "proposed", "scheduled"].includes(p.status));
  const visitedPlans = plans.filter((p) => p.status === "completed");

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title={room ? `Room: ${room.name}` : "Detalle de Room"} pink showBack backHref="/rooms">
          <form onSubmit={handleSaveRoom} className="space-y-2.5 text-xs">
            <div className="flex items-center justify-between">
              <span className="px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-sm">
                Código: {room?.invite_code || "..."}
              </span>
              <Link
                href={`/chat?room=${roomId}&name=${encodeURIComponent(room?.name || "Room")}`}
                className="win9x-btn px-3 py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-base flex items-center gap-1"
              >
                <MessageCircle className="w-3.5 h-3.5" /> Abrir Chat
              </Link>
            </div>

            <div>
              <label className="font-bold block mb-1">Nombre de la Room</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="win9x-inset w-full px-3 py-1.5 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="font-bold block mb-1">Descripción</label>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                className="win9x-inset w-full px-3 py-1.5 rounded-lg text-xs"
              />
            </div>

            <button
              type="submit"
              disabled={saving}
              className="win9x-btn w-full py-2 rounded-xl bg-[#7EF29D] font-pixel text-xl flex items-center justify-center gap-1"
            >
              <Save className="w-4 h-4" />
              {saving ? "Guardando..." : "Guardar cambios de la Room"}
            </button>
            {savedMsg && <p className="font-bold text-[#0A6E31]">{savedMsg}</p>}
            {error && <p className="font-bold text-red-700">{error}</p>}
          </form>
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
            <div className="space-y-2.5">
              {activeVotes.map((p) => {
                const yesCount = p.yes_votes ?? p.votes_count ?? 0;
                const noCount = p.no_votes ?? 0;
                const accepted = Boolean(p.is_accepted || p.status === "scheduled");
                return (
                  <div key={p.id} className="win9x-inset rounded-xl p-2.5 space-y-2 text-xs">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-bold truncate">{p.title}</p>
                        <p className="text-[#2D2A32]/75 flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#FF4FA3] shrink-0" />
                          <span className="truncate">{p.place_name || "Lugar por definir"}</span>
                        </p>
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
            </div>
          )}
        </RetroWindow>

        <RetroWindow title={`Lugares visitados y salidas agendadas (${visitedPlans.length + events.length})`}>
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
                    Visitado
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