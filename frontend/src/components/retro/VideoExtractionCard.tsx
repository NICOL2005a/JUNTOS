"use client";

import React, { useState } from "react";
import { ExternalLink, MapPin, Sparkles, Tag, Vote } from "lucide-react";
import { apiRequest, VideoExtraction } from "@/lib/api";

interface VideoExtractionCardProps {
  extraction: VideoExtraction;
  onConverted?: () => void;
  onUpdated?: (updated: VideoExtraction) => void;
}

export function VideoExtractionCard({
  extraction,
  onConverted,
  onUpdated
}: VideoExtractionCardProps) {
  const [editing, setEditing] = useState(extraction.is_restricted_or_ambiguous);
  const [placeName, setPlaceName] = useState(extraction.place_name || "");
  const [priceSummary, setPriceSummary] = useState(extraction.price_summary || "");
  const [saving, setSaving] = useState(false);
  const [convertedMsg, setConvertedMsg] = useState<string | null>(null);

  async function handleManualSave(e: React.FormEvent) {
    e.preventDefault();
    if (!extraction.id) {
      onUpdated?.({
        ...extraction,
        place_name: placeName || extraction.place_name,
        price_summary: priceSummary || extraction.price_summary,
        is_restricted_or_ambiguous: false
      });
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const updated = await apiRequest<VideoExtraction>(
        `/api/v1/videos/extractions/${extraction.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            place_name: placeName || undefined,
            price_summary: priceSummary || undefined
          })
        }
      );
      onUpdated?.(updated);
      setEditing(false);
    } catch {
      onUpdated?.({
        ...extraction,
        place_name: placeName || extraction.place_name,
        price_summary: priceSummary || extraction.price_summary,
        is_restricted_or_ambiguous: false
      });
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToPlan() {
    if (!extraction.id) {
      setConvertedMsg("Guardado como propuesta para votación.");
      onConverted?.();
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/v1/videos/extractions/${extraction.id}/to-plan`, {
        method: "POST",
        body: JSON.stringify({ status: "voting", target_votes: 5 })
      });
      setConvertedMsg("¡Enviado a votación!");
      onConverted?.();
    } catch {
      setConvertedMsg("Guardado en vista previa.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="win9x-inset rounded-xl p-3 space-y-2 text-sm">
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className="inline-block px-2 py-0.5 rounded bg-[#C5B4FF] border border-[#2D2A32] font-pixel text-sm uppercase mr-1.5">
            {extraction.platform}
          </span>
          <span className="inline-block px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-sm">
            {extraction.category}
          </span>
        </div>
        {typeof extraction.match_percentage === "number" && (
          <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-base">
            {extraction.match_percentage}% Match
          </span>
        )}
      </div>

      <h4 className="font-bold text-base text-[#1F1D2B] leading-snug">
        {extraction.suggested_title}
      </h4>

      <div className="space-y-1 text-xs text-[#2D2A32]">
        <p className="flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#FF4FA3] shrink-0" />
          <span>
            <strong>Lugar:</strong>{" "}
            {extraction.place_name || extraction.city_or_zone || "Por confirmar manualmente"}
          </span>
          {extraction.map_url && (
            <a
              href={extraction.map_url}
              target="_blank"
              rel="noreferrer"
              className="text-[#0054E3] underline inline-flex items-center gap-0.5 ml-1"
            >
              Mapa <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </p>
        <p className="flex items-center gap-1.5">
          <Tag className="w-3.5 h-3.5 text-[#0054E3] shrink-0" />
          <span>
            <strong>Precio:</strong> {extraction.price_summary}
          </span>
        </p>
        <p className="flex items-start gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-[#FF8C00] shrink-0 mt-0.5" />
          <span>
            <strong>Qué hay:</strong> {extraction.what_is_there}
          </span>
        </p>
      </div>

      {extraction.is_restricted_or_ambiguous && (
        <div className="bg-[#FFF394]/70 border border-[#2D2A32] rounded-lg p-2 text-xs">
          <strong>Aviso:</strong>{" "}
          {extraction.restriction_reason ||
            "Este enlace es privado o no menciona lugar/precio exactos. Puedes completarlos abajo."}
        </div>
      )}

      {editing ? (
        <form onSubmit={handleManualSave} className="space-y-2 pt-1 border-t border-dashed border-[#2D2A32]/40">
          <input
            type="text"
            value={placeName}
            onChange={(e) => setPlaceName(e.target.value)}
            placeholder="Nombre del lugar o zona"
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[#2D2A32] bg-white"
          />
          <input
            type="text"
            value={priceSummary}
            onChange={(e) => setPriceSummary(e.target.value)}
            placeholder="Presupuesto estimado (ej. $250 MXN p/p)"
            className="w-full px-2.5 py-1.5 text-xs rounded border border-[#2D2A32] bg-white"
          />
          <div className="flex gap-2">
            <button
              type="submit"
              disabled={saving}
              className="win9x-btn px-3 py-1 rounded-lg bg-[#7EF29D] font-pixel text-base"
            >
              {saving ? "Guardando..." : "Guardar datos"}
            </button>
            <button
              type="button"
              onClick={() => setEditing(false)}
              className="px-2.5 py-1 rounded-lg border border-[#2D2A32] bg-[#ECE9D8] font-pixel text-base"
            >
              Cancelar
            </button>
          </div>
        </form>
      ) : (
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={handleConvertToPlan}
            disabled={saving}
            className="win9x-btn flex items-center gap-1 px-3 py-1 rounded-lg bg-[#FF66B3] text-white font-pixel text-base"
          >
            <Vote className="w-3.5 h-3.5" />
            Proponer a votación
          </button>
          <button
            type="button"
            onClick={() => setEditing(true)}
            className="win9x-btn px-2.5 py-1 rounded-lg bg-[#ECE9D8] font-pixel text-base"
          >
            Editar lugar/precio
          </button>
        </div>
      )}

      {convertedMsg && (
        <p className="text-xs font-semibold text-[#0A6E31]">{convertedMsg}</p>
      )}
    </div>
  );
}
