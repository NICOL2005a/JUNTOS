"use client";

import React, { useEffect, useState } from "react";
import { CalendarDays, MapPin, Plus } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, CalendarEventItem } from "@/lib/api";

const DEMO_EVENTS: CalendarEventItem[] = [
  {
    id: "cal-1",
    title: "Cine + Tacos (Amigos del cole)",
    location_name: "Cinépolis Plaza Jardín",
    start_at: "2026-12-18T19:30:00"
  },
  {
    id: "cal-2",
    title: "Brunch en pareja <3",
    location_name: "Café Retro Roma",
    start_at: "2026-12-21T11:00:00"
  }
];

export default function CalendarPage() {
  const [events, setEvents] = useState<CalendarEventItem[]>(DEMO_EVENTS);
  const [selectedDay, setSelectedDay] = useState<number>(18);
  const [newTitle, setNewTitle] = useState("");
  const [newLocation, setNewLocation] = useState("");

  useEffect(() => {
    apiRequest<CalendarEventItem[]>("/api/v1/calendar")
      .then((res) => {
        if (res.length) setEvents(res);
      })
      .catch(() => {});
  }, []);

  const markedDays = new Set(
    events.map((ev) => new Date(ev.start_at).getDate()).filter((d) => !Number.isNaN(d))
  );

  async function handleAddEvent(e: React.FormEvent) {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const startAt = `2026-12-${String(selectedDay).padStart(2, "0")}T19:00:00Z`;
    try {
      const created = await apiRequest<CalendarEventItem>("/api/v1/calendar", {
        method: "POST",
        body: JSON.stringify({
          title: newTitle.trim(),
          location_name: newLocation.trim() || undefined,
          start_at: startAt
        })
      });
      setEvents((prev) => [...prev, created]);
    } catch {
      setEvents((prev) => [
        ...prev,
        {
          id: `local-${Date.now()}`,
          title: newTitle.trim(),
          location_name: newLocation.trim(),
          start_at: startAt
        }
      ]);
    }
    setNewTitle("");
    setNewLocation("");
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Calendario — Diciembre 2026" pink>
          <div className="grid grid-cols-7 gap-1 text-center font-pixel text-base mb-1">
            {["L", "M", "X", "J", "V", "S", "D"].map((d) => (
              <div key={d} className="text-[#0054E3]">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 text-center">
            {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => {
              const isMarked = markedDays.has(day);
              const isSelected = selectedDay === day;
              return (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`py-1.5 rounded-lg border text-xs font-bold relative ${
                    isSelected
                      ? "bg-[#FF66B3] text-white border-[#2D2A32]"
                      : isMarked
                      ? "bg-[#FFF394] text-[#2D2A32] border-[#2D2A32]"
                      : "bg-white/85 border-[#2D2A32]/30"
                  }`}
                >
                  {day}
                  {isMarked && (
                    <span className="block w-1.5 h-1.5 rounded-full bg-[#0054E3] mx-auto mt-0.5" />
                  )}
                </button>
              );
            })}
          </div>
        </RetroWindow>

        <RetroWindow title="Tus próximas salidas">
          <div className="space-y-2">
            {events.map((ev) => (
              <div key={ev.id} className="win9x-inset rounded-xl p-2.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-sm">{ev.title}</p>
                  <p className="text-xs text-[#2D2A32]/80 flex items-center gap-1">
                    <MapPin className="w-3 h-3 text-[#FF4FA3]" />
                    {ev.location_name || "Lugar por definir"}
                  </p>
                </div>
                <span className="px-2 py-1 rounded bg-[#8BD3FF] border border-[#2D2A32] font-pixel text-sm shrink-0 flex items-center gap-1">
                  <CalendarDays className="w-3.5 h-3.5" />
                  {new Date(ev.start_at).toLocaleDateString("es-MX", {
                    day: "2-digit",
                    month: "short"
                  })}
                </span>
              </div>
            ))}

            <form onSubmit={handleAddEvent} className="pt-2 border-t border-dashed border-[#2D2A32]/30 space-y-2">
              <p className="font-pixel text-base text-[#0054E3]">
                Agendar para el {selectedDay} de diciembre:
              </p>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Título de la salida"
                className="win9x-inset w-full px-2.5 py-1.5 rounded text-xs"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  placeholder="Lugar"
                  className="win9x-inset flex-1 px-2.5 py-1.5 rounded text-xs"
                />
                <button
                  type="submit"
                  className="win9x-btn px-3 py-1.5 rounded bg-[#7EF29D] font-pixel text-base flex items-center gap-1"
                >
                  <Plus className="w-3.5 h-3.5" /> Agendar
                </button>
              </div>
            </form>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}
