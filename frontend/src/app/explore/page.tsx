"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Compass, Link2, MapPin, Search, Send, Sparkles, Tag, Vote } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import {
  apiRequest,
  AssistantSuggestResponse,
  AssistantSuggestionItem,
  PlanItem,
  RoomItem,
  VideoExtraction
} from "@/lib/api";

const CATEGORIES = ["Todos", "Comida", "Café", "Cultura", "Deportes", "Cine", "Música"];

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("Todos");
  const [plans, setPlans] = useState<PlanItem[]>([]);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState("");

  const [videoUrl, setVideoUrl] = useState("");
  const [videoContext, setVideoContext] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extraction, setExtraction] = useState<VideoExtraction | null>(null);
  const [error, setError] = useState<string | null>(null);

  const [zoneQuery, setZoneQuery] = useState("");
  const [zonePrefs, setZonePrefs] = useState("");
  const [searchingZone, setSearchingZone] = useState(false);
  const [zoneReply, setZoneReply] = useState<string | null>(null);
  const [zoneSuggestions, setZoneSuggestions] = useState<AssistantSuggestionItem[]>([]);
  const [actionMsg, setActionMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<RoomItem[]>("/api/v1/rooms")
      .then((res) => {
        setRooms(res);
        if (res.length > 0) setSelectedRoomId(res[0].id);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCat !== "Todos") params.set("category", selectedCat);
    if (query.trim()) params.set("q", query.trim());
    apiRequest<PlanItem[]>(`/api/v1/plans?${params.toString()}`)
      .then((res) => setPlans(res))
      .catch(() => {});
  }, [selectedCat, query]);

  async function handleExtractVideo(e: React.FormEvent) {
    e.preventDefault();
    if (!videoUrl.trim()) return;
    setExtracting(true);
    setError(null);
    try {
      const res = await apiRequest<VideoExtraction>("/api/v1/videos/extract", {
        method: "POST",
        body: JSON.stringify({
          source_url: videoUrl.trim(),
          user_context: videoContext.trim() || undefined
        })
      });
      setExtraction(res);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo analizar el enlace.");
    } finally {
      setExtracting(false);
    }
  }

  async function handleZoneSearch(e: React.FormEvent) {
    e.preventDefault();
    if (!zoneQuery.trim()) return;
    setSearchingZone(true);
    setError(null);
    setActionMsg(null);
    try {
      const prompt = `Recomienda 3 lugares reales y concretos para salir en la zona: ${zoneQuery.trim()}. ${
        zonePrefs.trim() ? `Preferencias: ${zonePrefs.trim()}.` : ""
      } Incluye nombre real del lugar, categoría, rango de precios en MXN y qué hay ahí.`;
      const res = await apiRequest<AssistantSuggestResponse>("/api/v1/assistant/suggest", {
        method: "POST",
        body: JSON.stringify({
          room_id: selectedRoomId || undefined,
          prompt
        })
      });
      setZoneReply(res.reply);
      setZoneSuggestions(res.suggestions || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo buscar por zona con Gemini.");
    } finally {
      setSearchingZone(false);
    }
  }

  async function sendToRoomVote(item: {
    title: string;
    description: string;
    category: string;
    place_name?: string | null;
    price_summary?: string | null;
  }) {
    if (!selectedRoomId) {
      setError("Primero crea o únete a una Room para enviar lugares.");
      return;
    }
    setError(null);
    try {
      await apiRequest<PlanItem>("/api/v1/plans", {
        method: "POST",
        body: JSON.stringify({
          room_id: selectedRoomId,
          title: item.title,
          description: item.description,
          category: item.category || "General",
          place_name: item.place_name || undefined,
          price_summary: item.price_summary || undefined,
          status: "voting",
          target_votes: 5
        })
      });
      const rName = rooms.find((r) => r.id === selectedRoomId)?.name || "la Room";
      setActionMsg(`"${item.title}" enviado a votación en ${rName}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo enviar a la Room.");
    }
  }

  async function sendToRoomChat(item: {
    title: string;
    description: string;
    place_name?: string | null;
    price_summary?: string | null;
  }) {
    if (!selectedRoomId) {
      setError("Primero crea o únete a una Room para enviar al chat.");
      return;
    }
    setError(null);
    try {
      const content = `Idea de salida: ${item.title}${
        item.place_name ? ` (${item.place_name})` : ""
      }${item.price_summary ? ` · ${item.price_summary}` : ""}${
        item.description ? ` — ${item.description}` : ""
      }`;
      await apiRequest(`/api/v1/rooms/${selectedRoomId}/messages`, {
        method: "POST",
        body: JSON.stringify({ content, auto_extract_video: false })
      });
      const rName = rooms.find((r) => r.id === selectedRoomId)?.name || "la Room";
      setActionMsg(`"${item.title}" enviado al chat de ${rName}.`);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo enviar al chat.");
    }
  }

  const uniqueFilteredPlans = useMemo(() => {
    const seen = new Set<string>();
    return plans.filter((p) => {
      const catOk = selectedCat === "Todos" || p.category.toLowerCase() === selectedCat.toLowerCase();
      const qOk =
        !query.trim() ||
        p.title.toLowerCase().includes(query.toLowerCase()) ||
        (p.place_name || "").toLowerCase().includes(query.toLowerCase());
      if (!catOk || !qOk) return false;
      const key = `${p.title.trim().toLowerCase()}|${(p.place_name || "").trim().toLowerCase()}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [plans, selectedCat, query]);

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Explorar — Ideas, Zonas y Videos IA" pink>
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#2D2A32]/60" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filtrar lugares o planes guardados..."
                className="win9x-inset w-full pl-9 pr-3 py-2 rounded-lg text-sm"
              />
            </div>

            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {CATEGORIES.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setSelectedCat(cat)}
                  className={`px-3 py-1 rounded-full border-2 border-[#2D2A32] font-pixel text-base shrink-0 ${
                    selectedCat === cat ? "bg-[#0054E3] text-white" : "bg-white text-[#2D2A32]"
                  }`}
                >
                  {cat}
                </button>
              ))}
            </div>

            {rooms.length > 0 && (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-bold shrink-0">Enviar a Room:</span>
                <select
                  value={selectedRoomId}
                  onChange={(e) => setSelectedRoomId(e.target.value)}
                  className="win9x-inset flex-1 px-2.5 py-1.5 rounded-lg text-xs bg-white"
                >
                  {rooms.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>
        </RetroWindow>

        {actionMsg && (
          <div className="win9x-panel rounded-xl p-2.5 bg-[#7EF29D] text-xs font-bold text-[#0A6E31]">
            {actionMsg}
          </div>
        )}
        {error && (
          <div className="win9x-panel rounded-xl p-2.5 bg-[#FFD6E8] text-xs font-bold text-red-700">
            {error}
          </div>
        )}

        <RetroWindow title="Buscar lugares por zona con Gemini">
          <form onSubmit={handleZoneSearch} className="space-y-2">
            <div className="relative">
              <Compass className="w-4 h-4 absolute left-3 top-2.5 text-[#0054E3]" />
              <input
                type="text"
                required
                value={zoneQuery}
                onChange={(e) => setZoneQuery(e.target.value)}
                placeholder="Zona o colonia (ej. Roma Norte, Coyoacán, Nezahualcóyotl)..."
                className="win9x-inset w-full pl-9 pr-3 py-2 rounded-lg text-xs"
              />
            </div>
            <input
              type="text"
              value={zonePrefs}
              onChange={(e) => setZonePrefs(e.target.value)}
              placeholder="Qué buscan (opcional: café tranquilo, tacos, plan barato...)"
              className="win9x-inset w-full px-3 py-1.5 rounded-lg text-xs"
            />
            <button
              type="submit"
              disabled={searchingZone}
              className="win9x-btn w-full py-2 rounded-xl bg-[#8BD3FF] font-pixel text-xl flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              {searchingZone ? "Buscando lugares con Gemini..." : "Buscar por zona con Gemini"}
            </button>
          </form>

          {zoneReply && <p className="text-xs text-[#2D2A32]/85 mt-2.5">{zoneReply}</p>}

          {zoneSuggestions.length > 0 && (
            <div className="space-y-2 mt-2.5">
              {zoneSuggestions.map((s, idx) => (
                <div key={`${s.title}-${idx}`} className="win9x-inset rounded-xl p-2.5 space-y-1.5 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-xs">
                        {s.category}
                      </span>
                      <h4 className="font-bold text-sm mt-1">{s.title}</h4>
                    </div>
                    <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-sm shrink-0">
                      {s.match_percentage}%
                    </span>
                  </div>
                  <p className="text-[#2D2A32]/85">{s.what_is_there}</p>
                  <div className="flex flex-wrap gap-3 text-xs">
                    <span className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-[#FF4FA3]" /> {s.place_name}
                    </span>
                    <span className="flex items-center gap-1">
                      <Tag className="w-3.5 h-3.5 text-[#0054E3]" /> {s.price_summary}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() =>
                        sendToRoomVote({
                          title: s.title,
                          description: s.what_is_there,
                          category: s.category,
                          place_name: s.place_name,
                          price_summary: s.price_summary
                        })
                      }
                      className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-sm flex items-center justify-center gap-1"
                    >
                      <Vote className="w-3.5 h-3.5" /> Mandar a votar
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        sendToRoomChat({
                          title: s.title,
                          description: s.what_is_there,
                          place_name: s.place_name,
                          price_summary: s.price_summary
                        })
                      }
                      className="win9x-btn py-1.5 rounded-lg bg-[#C5B4FF] font-pixel text-sm flex items-center justify-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" /> Mandar al chat
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </RetroWindow>

        <RetroWindow title="Extraer plan desde Link de Video">
          <form onSubmit={handleExtractVideo} className="space-y-2">
            <div className="relative">
              <Link2 className="w-4 h-4 absolute left-3 top-2.5 text-[#FF4FA3]" />
              <input
                type="url"
                required
                value={videoUrl}
                onChange={(e) => setVideoUrl(e.target.value)}
                placeholder="Pega link de TikTok, Instagram Reel o YouTube..."
                className="win9x-inset w-full pl-9 pr-3 py-2 rounded-lg text-xs"
              />
            </div>
            <input
              type="text"
              value={videoContext}
              onChange={(e) => setVideoContext(e.target.value)}
              placeholder="Contexto opcional (caption, zona o notas del video)"
              className="win9x-inset w-full px-3 py-1.5 rounded-lg text-xs"
            />
            <button
              type="submit"
              disabled={extracting}
              className="win9x-btn w-full py-2 rounded-xl bg-[#C5B4FF] font-pixel text-xl flex items-center justify-center gap-1.5"
            >
              <Sparkles className="w-4 h-4" />
              {extracting ? "Analizando con Gemini..." : "Extraer lugar, precio y qué hay"}
            </button>
          </form>

          {extraction && (
            <div className="mt-3">
              <VideoExtractionCard
                extraction={extraction}
                roomId={selectedRoomId || undefined}
                onUpdated={(u) => setExtraction(u)}
              />
            </div>
          )}
        </RetroWindow>

        <div className="space-y-2.5">
          {uniqueFilteredPlans.length === 0 ? (
            <div className="win9x-panel rounded-xl p-3 text-xs text-[#2D2A32]/75">
              Aún no hay lugares guardados con ese filtro. Prueba buscar por zona o analizar un link arriba.
            </div>
          ) : (
            uniqueFilteredPlans.map((plan) => (
              <div key={plan.id} className="win9x-panel rounded-xl p-3 space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-xs mr-1.5">
                      {plan.category}
                    </span>
                    <h3 className="font-bold text-sm mt-1">{plan.title}</h3>
                  </div>
                  {typeof plan.match_percentage === "number" && (
                    <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-sm shrink-0">
                      {plan.match_percentage}%
                    </span>
                  )}
                </div>
                <p className="text-xs text-[#2D2A32]/85">{plan.description}</p>
                <div className="flex flex-wrap gap-3 text-xs pt-0.5">
                  <span className="flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FF4FA3]" /> {plan.place_name || "Por definir"}
                  </span>
                  <span className="flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-[#0054E3]" /> {plan.price_summary || "Gratis / Variable"}
                  </span>
                </div>
                {rooms.length > 0 && (
                  <div className="grid grid-cols-2 gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => sendToRoomVote(plan)}
                      className="win9x-btn py-1.5 rounded-lg bg-[#FFF394] font-pixel text-sm flex items-center justify-center gap-1"
                    >
                      <Vote className="w-3.5 h-3.5" /> Mandar a votar
                    </button>
                    <button
                      type="button"
                      onClick={() => sendToRoomChat(plan)}
                      className="win9x-btn py-1.5 rounded-lg bg-[#C5B4FF] font-pixel text-sm flex items-center justify-center gap-1"
                    >
                      <Send className="w-3.5 h-3.5" /> Mandar al chat
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
