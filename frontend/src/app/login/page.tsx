"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { RetroWindow } from "@/components/retro/RetroWindow";
import { apiRequest } from "@/lib/api";
import { supabase } from "@/lib/supabase";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await apiRequest<{ access_token: string }>("/api/v1/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password })
      });
      if (res.access_token) {
        window.localStorage.setItem("juntos_access_token", res.access_token);
      }
      router.push("/home");
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "No se pudo iniciar sesión.");
    } finally {
      setLoading(false);
    }
  }

async function handleOAuth(provider: "google" | "apple") {
    setError(null);
    if (!supabase) {
      setError("Supabase no está configurado en el frontend.");
      return;
    }
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider,
      options: { redirectTo: `${window.location.origin}/home` }
    });
    if (oauthError) {
      setError(`No se pudo iniciar con ${provider}: ${oauthError.message}`);
    }
  }

  async function handleForgotPassword() {
    setError(null);
    if (!email) {
      setError("Escribe primero tu correo arriba para enviarte el enlace.");
      return;
    }
    if (!supabase) {
      setError("Supabase no está configurado en el frontend.");
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`
    });
    setError(
      resetError
        ? resetError.message
        : "Te enviamos un enlace de recuperación a tu correo."
    );
  }
    if (oauthError) {
      setError(`No se pudo iniciar con ${provider}: ${oauthError.message}`);
    }
  }

  async function handleForgotPassword() {
    setError(null);
    if (!email) {
      setError("Escribe primero tu correo arriba para enviarte el enlace.");
      return;
    }
    if (!supabase) {
      setError("Supabase no está configurado.");
      return;
    }
    const { error: resetError } = await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/login`
    });
    setError(
      resetError
        ? resetError.message
        : "Te enviamos un enlace de recuperación a tu correo."
    );
  }

  return (
    <main className="flex-1 p-4 flex flex-col justify-center">
      <RetroWindow title="Iniciar Sesión — Juntos" showBack backHref="/">
        <div className="space-y-4">
          <div className="text-center">
            <h1 className="font-pixel text-4xl text-[#0054E3]">¡Bienvenido!</h1>
            <p className="text-xs text-[#2D2A32]/80">
              Conéctate para ver tus Rooms y próximas salidas
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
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
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="win9x-inset w-full px-3 py-2 rounded-lg text-sm"
              />
              <button
                type="button"
                onClick={handleForgotPassword}
                className="text-xs text-[#0054E3] underline mt-1"
              >
                ¿Olvidaste tu contraseña?
              </button>

            {error && (
              <p className="text-xs bg-[#FFF394] border border-[#2D2A32] rounded-lg px-2.5 py-1.5">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="win9x-btn w-full py-2.5 rounded-xl bg-[#7EF29D] font-pixel text-2xl text-[#2D2A32]"
            >
              {loading ? "Conectando..." : "Iniciar sesión"}
            </button>
          </form>

          <div className="flex items-center gap-2 text-xs text-[#2D2A32]/70">
            <span className="flex-1 h-px bg-[#2D2A32]/25" />
            <span>o continúa con</span>
            <span className="flex-1 h-px bg-[#2D2A32]/25" />
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => handleOAuth("google")}
              className="win9x-btn py-2 rounded-xl bg-white text-xs font-bold"
            >
              G Google
            </button>
            <button
              type="button"
              onClick={() => handleOAuth("apple")}
              className="win9x-btn py-2 rounded-xl bg-[#2D2A32] text-white text-xs font-bold"
            >
               Apple
            </button>
          </div>

          <p className="text-center text-xs pt-1">
            ¿Aún no tienes cuenta?{" "}
            <Link href="/register" className="text-[#FF4FA3] font-bold underline">
              Registrarse
            </Link>
          </p>
        </div>
      </RetroWindow>
    </main>
  );
}
