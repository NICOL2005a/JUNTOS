"use client";

import React, { useEffect, useState } from "react";
import {
  AlertTriangle,
  ExternalLink,
  MapPin,
  Send,
  Sparkles,
  Tag,
  Users,
  Vote
} from "lucide-react";
import { apiRequest, RoomItem, VideoExtraction } from "@/lib/api";

interface VideoExtractionCardProps {
  extraction: VideoExtraction;
  roomId?: string;
  onConverted?: () => void;
  onUpdated?: (updated: VideoExtraction) => void;
}

const AUDIENCE_LABELS: Record<string, string> = {
  pareja: "Pareja",
  amigos: "Amigos",
  familia: "Familia"
};

const DOLLAR_CURRENCIES = new Set(["MXN", "USD", "CAD", "COP", "ARS", "CLP"]);

function formatAmount(value: number): string {
  return new Intl.NumberFormat("es-MX", {
    maximumFractionDigits: Number.isInteger(value) ? 0 : 2
  }).format(value);
}

/** "$150 - $300 MXN", "Desde $150 MXN", "Hasta $300 MXN" o null si no hay datos. */
export function formatPriceRange(
  min: number | null | undefined,
  max: number | null | undefined,
  currency: string | null | undefined
): string | null {
  const hasMin = typeof min === "number" && Number.isFinite(min);
  const hasMax = typeof max === "number" && Number.isFinite(max);
  if (!hasMin && !hasMax) return null;

  const code = (currency || "MXN").toUpperCase();
  const symbol = DOLLAR_CURRENCIES.has(code) ? "$" : "";
  const fmt = (v: number) => `${symbol}${formatAmount(v)}`;

  if (hasMin && hasMax) {
    return min === max ? `${fmt(min)} ${code}` : `${fmt(min)} - ${fmt(max)} ${code}`;
  }
  if (hasMin) return `Desde ${fmt(min as number)} ${code}`;
  return `Hasta ${fmt(max as number)} ${code}`;
}

function normalize(text: string | null | undefined): string {
  return (text || "").trim().toLowerCase().replace(/\s+/g, " ");
}

/** Solo muestra el resumen si aporta algo distinto a "Qué hay". */
function summaryIsUseful(summary: string | null | undefined, whatIsThere: string | null | undefined) {
  const s = normalize(summary);
  const w = normalize(whatIsThere);
  if (!s) return false;
  if (!w) return true;
  return s !== w && !w.includes(s) && !s.includes(w);
}

/**
 * El PATCH regresa varios campos con valores por defecto (título = nombre del
 * lugar, match en null, sin price_notes...). Se combinan con lo que ya había
 * para no perder información en pantalla.
 */
function mergePatchedExtraction(
  prev: VideoExtraction,
  patched: VideoExtraction
): VideoExtraction {
  return {
    ...prev,
    place_name: patched.place_name ?? prev.place_name,
    city_or_zone: patched.city_or_zone ?? prev.city_or_zone,
    formatted_address: patched.formatted_address ?? prev.formatted_address,
    latitude: patched.latitude ?? prev.latitude,
    longitude: patched.longitude ?? prev.longitude,
    location_confidence: patched.location_confidence ?? prev.location_confidence,
    map_url: patched.map_url ?? prev.map_url,
    price_summary: patched.price_summary || prev.price_summary,
    estimated_price_min: patched.estimated_price_min ?? prev.estimated_price_min,
    estimated_price_max: patched.estimated_price_max ?? prev.estimated_price_max,
    currency: patched.currency || prev.currency,
    category: patched.category || prev.category,
    what_is_there: patched.what_is_there || prev.what_is_there,
    restriction_reason: patched.restriction_reason ?? prev.restriction_reason,
    // Tras completar los datos a mano ya no se considera ambiguo.
    is_restricted_or_ambiguous: false
  };
}

export function VideoExtractionCard({
  extraction,
  roomId,
  onConverted,
  onUpdated
}: VideoExtractionCardProps) {
  // Estado local: assistant y chat no pasan onUpdated, así que la tarjeta
  // necesita su propia copia para reflejar lo que regresa el PATCH.
  const [data, setData] = useState<VideoExtraction>(extraction);
  const [editing, setEditing] = useState(extraction.is_restricted_or_ambiguous);
  const [placeName, setPlaceName] = useState(extraction.place_name || "");
  const [priceSummary, setPriceSummary] = useState(extraction.price_summary || "");
  const [saving, setSaving] = useState(false);
  const [convertedMsg, setConvertedMsg] = useState<string | null>(null);
  const [rooms, setRooms] = useState<RoomItem[]>([]);
  const [selectedRoomId, setSelectedRoomId] = useState(roomId || "");

  useEffect(() => {
    setData(extraction);
  }, [extraction]);

  useEffect(() => {
    if (roomId) {
      setSelectedRoomId(roomId);
      return;
    }
    apiRequest<RoomItem[]>("/api/v1/rooms")
      .then((res) => {
        setRooms(res);
        if (res.length > 0) setSelectedRoomId((prev) => prev || res[0].id);
      })
      .catch(() => {});
  }, [roomId]);

  const audiences = (data.recommended_for ?? []).filter(Boolean);
  const placeLabel = data.place_name || data.city_or_zone || "Por confirmar manualmente";
  const showZoneUnderPlace =
    !!data.place_name && !!data.city_or_zone && !normalize(data.formatted_address).includes(normalize(data.city_or_zone));
  const showAddress =
    !!data.formatted_address && normalize(data.formatted_address) !== normalize(placeLabel);
  const priceRange = formatPriceRange(
    data.estimated_price_min,
    data.estimated_price_max,
    data.currency
  );
  const showRange = !!priceRange && normalize(priceRange) !== normalize(data.price_summary);
  const showSummary = summaryIsUseful(data.summary, data.what_is_there);

  function applyUpdate(next: VideoExtraction) {
    setData(next);
    setPlaceName(next.place_name || "");
    setPriceSummary(next.price_summary || "");
    onUpdated?.(next);
  }

  function localEdit(): VideoExtraction {
    return {
      ...data,
      place_name: placeName || data.place_name,
      price_summary: priceSummary || data.price_summary,
      is_restricted_or_ambiguous: false
    };
  }

  async function handleManualSave(e: React.FormEvent) {
    e.preventDefault();
    if (!data.id) {
      applyUpdate(localEdit());
      setEditing(false);
      return;
    }
    setSaving(true);
    try {
      const patched = await apiRequest<VideoExtraction>(
        `/api/v1/videos/extractions/${data.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            place_name: placeName || undefined,
            price_summary: priceSummary || undefined
          })
        }
      );
      applyUpdate(mergePatchedExtraction(data, patched));
      setEditing(false);
    } catch {
      applyUpdate(localEdit());
      setEditing(false);
    } finally {
      setSaving(false);
    }
  }

  async function handleConvertToPlan() {
    if (!data.id) {
      setConvertedMsg("Guardado como propuesta para votación.");
      onConverted?.();
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/v1/videos/extractions/${data.id}/to-plan`, {
        method: "POST",
        body: JSON.stringify({
          room_id: selectedRoomId || undefined,
          status: "voting",
          target_votes: 5
        })
      });
      setConvertedMsg("¡Enviado a votación!");
      onConverted?.();
    } catch {
      setConvertedMsg("No se pudo enviar a votación.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSendToChat() {
    if (!selectedRoomId) {
      setConvertedMsg("Elige una Room para enviarlo al chat.");
      return;
    }
    setSaving(true);
    try {
      await apiRequest(`/api/v1/rooms/${selectedRoomId}/messages`, {
        method: "POST",
        body: JSON.stringify({
          content: `Idea compartida: ${data.suggested_title} (${placeLabel}) — ${data.price_summary}`,
          shared_url: data.source_url,
          video_extraction_id: data.id || undefined,
          auto_extract_video: false
        })
      });
      setConvertedMsg("¡Enviado al chat de la Room!");
    } catch (err: unknown) {
      setConvertedMsg(err instanceof Error ? err.message : "No se pudo enviar al chat.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="win9x-inset rounded-xl p-3 space-y-2.5 text-sm">
      {/* Encabezado / badges */}
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-block px-2 py-0.5 rounded bg-[#C5B4FF] border border-[#2D2A32] font-pixel text-sm uppercase">
            {data.platform}
          </span>
          {data.category && (
            <span className="inline-block px-2 py-0.5 rounded bg-[#FFF394] border border-[#2D2A32] font-pixel text-sm">
              {data.category}
            </span>
          )}
          {audiences.map((group) => (
            <span
              key={group}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#8BD3FF] border border-[#2D2A32] font-pixel text-sm"
            >
              <Users className="w-3 h-3" />
              {AUDIENCE_LABELS[group] ?? group}
            </span>
          ))}
        </div>
        {typeof data.match_percentage === "number" && (
          <span className="px-2 py-0.5 rounded-full bg-[#7EF29D] border border-[#2D2A32] font-pixel text-base shrink-0">
            {data.match_percentage}% Match
          </span>
        )}
      </div>

      {/* Título y resumen */}
      <div className="space-y-0.5">
        <h4 className="font-bold text-base text-[#1F1D2B] leading-snug">
          {data.suggested_title}
        </h4>
        {showSummary && (
          <p className="text-xs text-[#2D2A32]/80 leading-relaxed">{data.summary}</p>
        )}
      </div>

      {/* Alerta */}
      {data.is_restricted_or_ambiguous && (
        <div className="flex items-start gap-1.5 bg-[#FFF394]/70 border border-[#2D2A32] rounded-lg p-2 text-xs">
          <AlertTriangle className="w-3.5 h-3.5 text-[#FF8C00] shrink-0 mt-0.5" />
          <span>
            <strong>Aviso:</strong>{" "}
            {data.restriction_reason ||
              "Este enlace es privado o no menciona lugar/precio exactos. Puedes completarlos abajo."}
          </span>
        </div>
      )}

      <div className="space-y-2 text-xs text-[#2D2A32]">
        {/* Ubicación */}
        <section className="rounded-lg border border-[#2D2A32]/30 bg-white/60 p-2 space-y-1">
          <div className="flex items-start justify-between gap-2">
            <p className="flex items-start gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-[#FF4FA3] shrink-0 mt-0.5" />
              <span className="min-w-0">
                <strong>Lugar:</strong> {placeLabel}
              </span>
            </p>
            {data.map_url && (
              <a
                href={data.map_url}
                target="_blank"
                rel="noreferrer"
                className="win9x-btn shrink-0 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#ECE9D8] font-pixel text-sm text-[#0054E3]"
              >
                Ver mapa <ExternalLink className="w-3 h-3" />
              </a>
            )}
          </div>
          {showZoneUnderPlace && (
            <p className="pl-5 text-[#2D2A32]/80">{data.city_or_zone}</p>
          )}
          {showAddress && (
            <p className="pl-5 text-[11px] text-[#2D2A32]/60 break-words">
              {data.formatted_address}
            </p>
          )}
        </section>

        {/* Costos */}
        <section className="rounded-lg border border-[#2D2A32]/30 bg-white/60 p-2 space-y-1">
          <p className="flex items-start gap-1.5">
            <Tag className="w-3.5 h-3.5 text-[#0054E3] shrink-0 mt-0.5" />
            <span>
              <strong>Precio:</strong> {data.price_summary || "No especificado"}
            </span>
          </p>
          {showRange && (
            <p className="pl-5">
              <span className="inline-block px-1.5 py-0.5 rounded bg-[#7EF29D]/60 border border-[#2D2A32]/40 font-pixel text-sm">
                {priceRange}
              </span>
            </p>
          )}
          {data.price_notes && (
            <p className="pl-5 text-[11px] italic text-[#2D2A32]/60">{data.price_notes}</p>
          )}
        </section>

        {/* Qué hay */}
        {data.what_is_there && (
          <section className="rounded-lg border border-[#2D2A32]/30 bg-white/60 p-2">
            <p className="flex items-start gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#FF8C00] shrink-0 mt-0.5" />
              <span>
                <strong>Qué hay:</strong> {data.what_is_there}
              </span>
            </p>
          </section>
        )}
      </div>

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
        <div className="space-y-2 pt-1">
          {!roomId && rooms.length > 0 && (
            <select
              value={selectedRoomId}
              onChange={(e) => setSelectedRoomId(e.target.value)}
              className="w-full px-2.5 py-1.5 text-xs rounded border border-[#2D2A32] bg-white"
            >
              {rooms.map((r) => (
                <option key={r.id} value={r.id}>
                  Room: {r.name}
                </option>
              ))}
            </select>
          )}
          <div className="flex flex-wrap gap-2">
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
              onClick={handleSendToChat}
              disabled={saving || !selectedRoomId}
              className="win9x-btn flex items-center gap-1 px-3 py-1 rounded-lg bg-[#8BD3FF] font-pixel text-base"
            >
              <Send className="w-3.5 h-3.5" />
              Mandar al chat
            </button>
            <button
              type="button"
              onClick={() => setEditing(true)}
              className="win9x-btn px-2.5 py-1 rounded-lg bg-[#ECE9D8] font-pixel text-base"
            >
              Editar lugar/precio
            </button>
          </div>
        </div>
      )}

      {convertedMsg && (
        <p className="text-xs font-semibold text-[#0A6E31]">{convertedMsg}</p>
      )}
    </div>
  );
}