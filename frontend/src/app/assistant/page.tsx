"use client";

import React, { useState } from "react";
import Link from "next/link";
import { Bot, CalendarPlus, MapPin, Sparkles, Tag, Vote } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { VideoExtractionCard } from "@/components/retro/VideoExtractionCard";
import { apiRequest, VideoExtraction } from "@/lib/api";

interface SuggestionItem {
  title: string;
  category: string;
  place_name: string;
  price_summary: string;
  what_is_there: string;
  match_percentage: number;
  recommended_for: string[];
  reason: string;
}

const INITIAL_SUGGESTIONS: SuggestionItem[] = [
  {
    title: "Tarde de Cerámica + Matcha",
    category: "Arte",
    place_name: "Colonia Condesa, CDMX",
    price_summary: "$320 - $450 MXN p/p",
    what_is_there: "Taller libre para pintar piezas de cerámica, bebidas y música lo-fi.",
    match_percentage: 95,
    recommended_for: ["pareja", "amigos"],
    reason: "Coincide con tus gustos de Arte y Comida."
  }
];

export default function AssistantPage() {
  const [prompt, setPrompt] = useState("");
  const [reply, setReply] = useState(
    "¡Hola! Soy el Asistente IA de Juntos. Pídeme ideas para tu grupo o pega un link de video."
  );
  const [suggestions, setSuggestions] = useState<SuggestionItem[]>(INITIAL_SUGGESTIONS);
  const [extractedVideo, setExtractedVideo] = useState<VideoExtraction | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleAsk(e: React.FormEvent) {
    e.preventDefault();
    if (!prompt.trim()) return;
    setLoading(true);
    const urlMatch = prompt.match(/https?:\/\/[^\s]+/i);
    try {
      const res = await apiRequest<{
        reply: string;
        suggestions: SuggestionItem[];
        extracted_video?: VideoExtraction | null;
      }>("/api/v1/assistant/suggest", {
        method: "POST",
        body: JSON.stringify({
          prompt: prompt.trim(),
          video_url: urlMatch ? urlMatch[0] : undefined
        })
      });
      setReply(res.reply);
      if (res.suggestions?.length) setSuggestions(res.suggestions);
      if (res.extracted_video) setExtractedVideo(res.extracted_video);
    } catch {
      setReply("Aquí tienes sugerencias listas para votar o agendar con tu Room.");
    } finally {
      setLoading(false);
      setPrompt("");
    }
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Asistente IA — Gemini" pink showBack backHref="/home">
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 win9x-inset rounded-xl p-2.5">
              <div className="w-10 h-10 rounded-xl bg-[#C5B4FF] border-2 border-[#2D2A32] flex items-center justify-center shrink-0">
                <Bot className="w-6 h-6 text-[#2D2A32]" />
              </div>
              <p className="text-xs leading-relaxed text-[#1F1D2B]">{reply}</p>
            </div>

            {extractedVideo && <VideoExtractionCard extraction={extractedVideo} />}

            <div className="space-y-2.5">
              {suggestions.map((item, idx) => (
                <div key={idx} className="win9x-inset rounded-xl p-2.5 space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-sm">{item.title}</h3>
                    <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-sm shrink-0">
                      {item.match_percentage}% Match
                    </span>
                  </div>
                  <p className="text-xs flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5 text-[#FF4FA3]" /> {item.place_name}
                  </p>
                  <p className="text-xs flex items-center gap-1">
                    <Tag className="w-3.5 h-3.5 text-[#0054E3]" /> {item.price_summary}
                  </p>
                  <p className="text-xs text-[#2D2A32]/85">{item.what_is_there}</p>
                  <div className="flex gap-2 pt-1">
                    <Link
                      href="/vote"
                      className="win9x-btn px-2.5 py-1 rounded-lg bg-[#FFF394] font-pixel text-sm flex items-center gap-1"
                    >
                      <Vote className="w-3.5 h-3.5" /> Enviar a votación
                    </Link>
                    <Link
                      href="/calendar"
                      className="win9x-btn px-2.5 py-1 rounded-lg bg-[#8BD3FF] font-pixel text-sm flex items-center gap-1"
                    >
                      <CalendarPlus className="w-3.5 h-3.5" /> Ver detalles / Agendar
                    </Link>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleAsk} className="space-y-2 pt-1">
              <textarea
                rows={2}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder="Escribe una idea (ej. 'Salida barata para 6 amigos') o pega un link de video..."
                className="win9x-inset w-full px-3 py-2 rounded-lg text-xs"
              />
              <button
                type="submit"
                disabled={loading}
                className="win9x-btn w-full py-2 rounded-xl bg-[#C5B4FF] font-pixel text-xl flex items-center justify-center gap-1.5"
              >
                <Sparkles className="w-4 h-4" />
                {loading ? "Pensando..." : "Pedir sugerencias a Gemini"}
              </button>
            </form>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}
