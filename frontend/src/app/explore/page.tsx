"use client";

import React, { useEffect, useState } from "react";
import { Link2, MapPin, Search, Sparkles, Tag } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import { apiRequest, PlanItem, VideoExtraction } from "@/lib/api";

const CATEGORIES = ["Todos", "Comida", "Cultura", "Deportes", "Cine", "Música"];

const DEMO_PLANS: PlanItem[] = [
  {
    id: "exp-1",
    title: "Kayak al amanecer en Xochimilco",
    description: "Recorrido guiado por canales, café de olla y desayuno típico.",
    category: "Deportes",
    place_name: "Embarcadero Cuemanco, CDMX",
    price_summary: "$350 - $480 MXN p/p",
    match_percentage: 91,
    status: "catalog",
    target_votes: 5,
    votes_count: 1,
    user_voted: false
  },
  {
    id: "exp-2",
    title: "Museo Jumex + Brunch",
    description: "Exposición contemporánea y terraza con pastelería artesanal.",
    category: "Cultura",
    place_name: "Polanco, CDMX",
    price_summary: "$220 - $390 MXN p/p",
    match_percentage: 87,
    status: "catalog",
    target_votes: 5,
    votes_count: 2,
    user_voted: false
  }
];

export default function ExplorePage() {
  const [query, setQuery] = useState("");
  const [selectedCat, setSelectedCat] = useState("Todos");
  const [plans, setPlans] = useState<PlanItem[]>(DEMO_PLANS);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoContext, setVideoContext] = useState("");
  const [extracting, setExtracting] = useState(false);
  const [extraction, setExtraction] = useState<VideoExtraction | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams();
    if (selectedCat !== "Todos") params.set("category", selectedCat);
    if (query.trim()) params.set("q", query.trim());
    apiRequest<PlanItem[]>(`/api/v1/plans?${params.toString()}`)
      .then((res) => {
        if (res.length) setPlans(res);
      })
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

  const filteredPlans = plans.filter((p) => {
    const catOk = selectedCat === "Todos" || p.category.toLowerCase() === selectedCat.toLowerCase();
    const qOk =
      !query.trim() ||
      p.title.toLowerCase().includes(query.toLowerCase()) ||
      (p.place_name || "").toLowerCase().includes(query.toLowerCase());
    return catOk && qOk;
  });

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Explorar — Ideas y Videos IA" pink>
          <div className="space-y-3">
            <div className="relative">
              <Search className="w-4 h-4 absolute left-3 top-2.5 text-[#2D2A32]/60" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Buscar lugares, planes o zonas..."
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
          </div>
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
            {error && <p className="text-xs text-red-700">{error}</p>}
          </form>

          {extraction && (
            <div className="mt-3">
              <VideoExtractionCard
                extraction={extraction}
                onUpdated={(u) => setExtraction(u)}
              />
            </div>
          )}
        </RetroWindow>

        <div className="space-y-2.5">
          {filteredPlans.map((plan) => (
            <div key={plan.id} className="win9x-panel rounded-xl p-3 space-y-1.5">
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
            </div>
          ))}
        </div>
      </main>
      <BottomNav />
    </div>
  );
}
