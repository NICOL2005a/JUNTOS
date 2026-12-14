"use client";

import React, { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { CalendarDays, Check, CheckCircle2, MapPin, X } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, PlanItem } from "@/lib/api";

function defaultDateTimeLocal() {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  d.setMinutes(0, 0, 0);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T18:00`;
}

function VoteContent() {
  const searchParams = useSearchParams();
  const roomId = searchParams.get("room");
  const [options, setOptions] = useState<PlanItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [schedulingId, setSchedulingId] = useState<string | null>(null);
  const [scheduleAt, setScheduleAt] = useState(defaultDateTimeLocal());
  const [savingCal, setSavingCal] = useState(false);

  useEffect(() => {
    const query = roomId ? `?room_id=${roomId}` : "";
    apiRequest<PlanItem[]>(`/api/v1/plans${query}`)
      .then((res) => {
        setOptions(res.filter((p) => ["proposed", "voting", "scheduled"].includes(p.status)));
      })
      .catch((err: unknown) => {
        setError(err instanceof Error ? err.message : "No se pudieron cargar las votaciones.");
      })
      .finally(() => setLoading(false));
  }, [roomId]);

  async function handleVote(planId: string, vote: "yes" | "no") {
    setError(null);
    setStatusMsg(null);
    try {
      const updated = await apiRequest<PlanItem>(`/api/v1/plans/${planId}/vote`, {
        method: "POST",
        body: JSON.stringify({ vote })
      });
      setOptions((prev) => prev.map((o) => (o.id === updated.id ? updated : o)));
      setStatusMsg(vote === "yes" ? "Votaste que SÍ." : "Votaste que NO.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo registrar tu voto.");
    }
  }

  async function handleMarkVisited(planId: string) {
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest<PlanItem>(`/api/v1/plans/${planId}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status: "completed" })
      });
      setOptions((prev) => prev.filter((o) => o.id !== planId));
      setStatusMsg("¡Listo! Se movió al apartado de lugares visitados.");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo marcar como visitado.");
    }
  }

  async function handleAddToCalendar(plan: PlanItem) {
    if (!scheduleAt) return;
    setSavingCal(true);
    setError(null);
    setStatusMsg(null);
    try {
      await apiRequest("/api/v1/calendar", {
        method: "POST",
        body: JSON.stringify({
          room_id: plan.room_id || roomId || undefined,
          plan_id: plan.id,
          title: plan.title,
          location_name: plan.place_name || plan.address || undefined,
          latitude: plan.latitude ?? undefined,
          longitude: plan.longitude ?? undefined,
          start_at: new Date(scheduleAt).toISOString()
        })
      });
      setSchedulingId(null);
      setStatusMsg(`"${plan.title}" agregado al calendario.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo agregar al calendario.");
    } finally {
      setSavingCal(false);
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Votación de actividad" pink showBack backHref={roomId ? `/rooms/${roomId}` : "/rooms"}>
          <div className="space-y-3">
            <h1 className="font-pixel text-3xl text-[#0054E3]">¿Vamos a este lugar?</h1>

            {loading ? (
              <p className="text-xs text-[#2D2A32]/75">Cargando votaciones...</p>
            ) : options.length === 0 ? (
              <div className="win9x-inset rounded-xl p-3 text-xs space-y-2">
                <p>No hay votaciones activas en este momento.</p>
                <Link href="/explore" className="win9x-btn inline-block px-3 py-1.5 rounded-lg bg-[#FFF394] font-pixel text-base">
                  Ir a Explorar para proponer uno
                </Link>
              </div>
            ) : (
              <div className="space-y-2.5">
                {options.map((opt) => {
                  const yesCount = opt.yes_votes ?? opt.votes_count ?? 0;
                  const noCount = opt.no_votes ?? 0;
                  const accepted = Boolean(opt.is_accepted || opt.status === "scheduled");
                  return (
                    <div key={opt.id} className="win9x-inset rounded-xl p-3 space-y-2 text-xs">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <strong className="text-sm">{opt.title}</strong>
                          <p className="text-[#2D2A32]/80">{opt.place_name || "Lugar por definir"}</p>
                          {opt.price_summary && (
                            <p className="text-[11px] text-[#FF4FA3] font-semibold">{opt.price_summary}</p>
                          )}
                        </div>
                        {accepted && (
                          <span className="px-2 py-0.5 rounded bg-[#7EF29D] border border-[#2D2A32] font-pixel text-xs flex items-center gap-1 shrink-0">
                            <CheckCircle2 className="w-3.5 h-3.5 text-[#0A6E31]" /> Aceptado
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleVote(opt.id, "yes")}
                          className={`win9x-btn flex-1 py-1.5 rounded-lg font-pixel text-base flex items-center justify-center gap-1 ${
                            opt.user_vote === "yes" ? "bg-[#7EF29D]" : "bg-white"
                          }`}
                        >
                          <Check className="w-4 h-4 text-[#0A6E31]" /> Sí ({yesCount})
                        </button>
                        <button
                          type="button"
                          onClick={() => handleVote(opt.id, "no")}
                          className={`win9x-btn flex-1 py-1.5 rounded-lg font-pixel text-base flex items-center justify-center gap-1 ${
                            opt.user_vote === "no" ? "bg-[#FF9EC7]" : "bg-white"
                          }`}
                        >
                          <X className="w-4 h-4 text-red-700" /> No ({noCount})
                        </button>
                      </div>

                      {accepted && (
                        <div className="space-y-2 pt-1">
                          <div className="grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => setSchedulingId(schedulingId === opt.id ? null : opt.id)}
                              className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-sm flex items-center justify-center gap-1"
                            >
                              <CalendarDays className="w-3.5 h-3.5" /> Agregar a calendario
                            </button>
                            <button
                              type="button"
                              onClick={() => handleMarkVisited(opt.id)}
                              className="win9x-btn py-1.5 rounded-lg bg-[#8BD3FF] font-pixel text-sm flex items-center justify-center gap-1"
                            >
                              <CheckCircle2 className="w-3.5 h-3.5" /> Ya visitado
                            </button>
                          </div>

                          {schedulingId === opt.id && (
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
                                onClick={() => handleAddToCalendar(opt)}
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

            {statusMsg && (
              <div className="flex items-center justify-between gap-2 text-xs font-bold text-[#0A6E31]">
                <span>{statusMsg}</span>
                <Link href="/calendar" className="underline text-[#0054E3]">
                  Ver calendario
                </Link>
              </div>
            )}
            {error && <p className="text-xs font-bold text-red-700">{error}</p>}

            <Link
              href="/map"
              className="win9x-btn w-full py-2 rounded-lg bg-[#FFF394] font-pixel text-base flex items-center justify-center gap-1"
            >
              <MapPin className="w-4 h-4" /> Ver en mapa
            </Link>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}

export default function VotePage() {
  return (
    <Suspense fallback={<div className="p-4 font-pixel text-xl">Cargando votación...</div>}>
      <VoteContent />
    </Suspense>
  );
}