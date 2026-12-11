"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";

export default function RegisterPage() {
  const router = useRouter();
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleRegister(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (password !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    setLoading(true);
    try {
      const res = await apiRequest<{ access_token?: string }>("/api/v1/auth/signup", {
        method: "POST",
        body: JSON.stringify({ full_name: fullName, email, password })
      });
      if (res.access_token) {
        window.localStorage.setItem("juntos_access_token", res.access_token);
      }
      router.push("/profile");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo crear la cuenta.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="flex-1 p-4 flex flex-col justify-center">
      <RetroWindow title="Registro — Juntos" pink showBack backHref="/login">
        <div className="space-y-4">
          <div className="text-center">
            <h1 className="font-pixel text-4xl text-[#FF4FA3]">Crea tu cuenta</h1>
            <p className="text-xs text-[#2D2A32]/80">
              Únete a Rooms y planea citas increíbles
            </p>
          </div>

          <form onSubmit={handleRegister} className="space-y-2.5">
            <div>
              <label className="block text-xs font-bold mb-1">Nombre completo</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Claudia Mendoza"
                className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Correo electrónico</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="claudia@correo.com"
                className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Contraseña</label>
              <input
                type="password"
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Mínimo 6 caracteres"
                className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1">Confirmar contraseña</label>
              <input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Repite tu contraseña"
                className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
              />
            </div>

            {error && (
              <p className="text-xs bg-[#FFF394] border border-[#2D2A32] rounded-lg px-2.5 py-1.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="win9x-btn w-full py-2.5 rounded-xl bg-[#FF66B3] text-white font-pixel text-2xl mt-2"
            >
              {loading ? "Creando..." : "Registrarse"}
            </button>
          </form>

          <p className="text-center text-xs">
            ¿Ya tienes cuenta?{" "}
            <Link href="/login" className="text-[#0054E3] font-bold underline">
              Iniciar sesión
            </Link>
          </p>
        </div>
      </RetroWindow>
    </main>
  );
}
