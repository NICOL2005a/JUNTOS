"use client";

import React, { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Camera, Plus } from "lucide-react";
import { BottomNav } from "@/components/retro/BottomNav";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest, GalleryPhotoItem } from "@/lib/api";

const DEMO_PHOTOS: GalleryPhotoItem[] = [
  {
    id: "p1",
    room_id: "room-cole",
    image_url: "https://images.unsplash.com/photo-1529156069898-49953e39b3ac?w=400&q=80",
    caption: "Tarde de parque y picnic"
  },
  {
    id: "p2",
    room_id: "room-cole",
    image_url: "https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=400&q=80",
    caption: "Cena retro en la Roma"
  },
  {
    id: "p3",
    room_id: "room-cole",
    image_url: "https://images.unsplash.com/photo-1489599849927-2ee91cede3ba?w=400&q=80",
    caption: "Noche de cine"
  },
  {
    id: "p4",
    room_id: "room-cole",
    image_url: "https://images.unsplash.com/photo-1511632765486-a01980e01a18?w=400&q=80",
    caption: "Concierto indie"
  }
];

function GalleryContent() {
  const searchParams = useSearchParams();
  const roomId = searchParams.get("room") || "room-cole";
  const [photos, setPhotos] = useState<GalleryPhotoItem[]>(DEMO_PHOTOS);
  const [caption, setCaption] = useState("");
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<GalleryPhotoItem[]>(`/api/v1/rooms/${roomId}/photos`)
      .then((res) => {
        if (res.length) setPhotos(res);
      })
      .catch(() => {});
  }, [roomId]);

  async function handleUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    const form = new FormData();
    form.append("file", file);
    form.append("caption", caption || "Recuerdo en Juntos");
    try {
      const created = await apiRequest<GalleryPhotoItem>(
        `/api/v1/rooms/${roomId}/photos/upload`,
        { method: "POST", body: form }
      );
      setPhotos((prev) => [created, ...prev]);
      setStatusMsg("¡Foto subida a Supabase Storage!");
    } catch {
      setPhotos((prev) => [
        {
          id: `local-${Date.now()}`,
          room_id: roomId,
          image_url: URL.createObjectURL(file),
          caption: caption || "Nuevo recuerdo"
        },
        ...prev
      ]);
      setStatusMsg("Foto agregada en vista previa.");
    }
    setCaption("");
  }

  return (
    <div className="flex-1 flex flex-col">
      <main className="flex-1 p-3.5 space-y-3.5">
        <RetroWindow title="Galería de Recuerdos" pink showBack backHref="/rooms">
          <div className="space-y-3">
            <div className="flex gap-2">
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Descripción de la foto..."
                className="win9x-inset flex-1 px-2.5 py-1.5 rounded-lg text-xs"
              />
              <label className="win9x-btn px-3 py-1.5 rounded-lg bg-[#7EF29D] font-pixel text-base flex items-center gap-1 cursor-pointer shrink-0">
                <Plus className="w-4 h-4" />
                <Camera className="w-3.5 h-3.5" />
                Agregar fotos
                <input type="file" accept="image/*" className="hidden" onChange={handleUpload} />
              </label>
            </div>

            {statusMsg && <p className="text-xs font-semibold text-[#0054E3]">{statusMsg}</p>}

            <div className="grid grid-cols-2 gap-2.5">
              {photos.map((photo) => (
                <div key={photo.id} className="win9x-inset rounded-xl overflow-hidden">
                  <img
                    src={photo.image_url}
                    alt={photo.caption || "Recuerdo"}
                    className="w-full h-32 object-cover border-b border-[#2D2A32]"
                  />
                  <p className="p-1.5 text-[11px] font-medium truncate">
                    {photo.caption || "Sin título"}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </RetroWindow>
      </main>
      <BottomNav />
    </div>
  );
}

export default function GalleryPage() {
  return (
    <Suspense fallback={<div className="p-4 font-pixel text-xl">Cargando galería...</div>}>
      <GalleryContent />
    </Suspense>
  );
}
