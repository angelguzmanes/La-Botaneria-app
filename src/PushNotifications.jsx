
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

const rojo = "#A50000";

const boton = {
  width: "100%",
  padding: 14,
  border: 0,
  borderRadius: 12,
  background: rojo,
  color: "white",
  fontWeight: 800,
  marginTop: 10,
  cursor: "pointer"
};

function decodeVapid(key) {
  const base64 = (
    key + "=".repeat((4 - key.length % 4) % 4)
  )
    .replace(/-/g, "+")
    .replace(/_/g, "/");

  return Uint8Array.from(
    atob(base64),
    char => char.charCodeAt(0)
  );
}

export default function PushNotifications({ user }) {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    async function check() {
      try {
        if (
          !("serviceWorker" in navigator) ||
          !("PushManager" in window)
        ) return;

        const registration =
          await navigator.serviceWorker.ready;

        const subscription =
          await registration.pushManager.getSubscription();

        if (!subscription || !user?.id) return;

        const { data } = await supabase
          .from("push_subscriptions")
          .select("endpoint")
          .eq("user_id", user.id)
          .eq("endpoint", subscription.endpoint)
          .maybeSingle();

        if (!cancelled) {
          setActive(Boolean(data));
        }
      } catch (_) {
        // El usuario puede activar el permiso manualmente.
      }
    }

    check();

    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  async function activate() {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (!user?.id) {
        throw new Error("Inicia sesión para continuar.");
      }

      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        throw new Error(
          "Este navegador no admite push. En iPhone, " +
          "instala primero la app en la pantalla de inicio."
        );
      }

      const vapid =
        import.meta.env.VITE_VAPID_PUBLIC_KEY;

      if (!vapid) {
        throw new Error(
          "Falta la clave pública VAPID en Vercel " +
          "o un nuevo despliegue."
        );
      }

      const permission =
        await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error(
          "Debes permitir las notificaciones en el navegador."
        );
      }

      const registration =
        await navigator.serviceWorker.ready;

      let subscription =
        await registration.pushManager.getSubscription();

      if (!subscription) {
        subscription =
          await registration.pushManager.subscribe({
            userVisibleOnly: true,
            applicationServerKey: decodeVapid(vapid)
          });
      }

      const payload = subscription.toJSON();

      if (
        !payload.endpoint ||
        !payload.keys?.p256dh ||
        !payload.keys?.auth
      ) {
        throw new Error(
          "El navegador no devolvió los datos de la suscripción."
        );
      }

      const { error: saveError } = await supabase
        .from("push_subscriptions")
        .upsert({
          endpoint: payload.endpoint,
          user_id: user.id,
          p256dh: payload.keys.p256dh,
          auth_key: payload.keys.auth,
          promotions_enabled: true,
          birthdays_enabled: true
        }, {
          onConflict: "endpoint"
        });

      if (saveError) throw saveError;

      setActive(true);

      setMessage(
        "Notificaciones activadas. " +
        "Ya puedes enviar una prueba."
      );
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function testPush() {
    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { data, error: functionError } =
        await supabase.functions.invoke("test-push", {
          body: {}
        });

      if (functionError) throw functionError;
      if (data?.error) throw new Error(data.error);

      setMessage(
        data?.sent > 0
          ? "Prueba enviada. Revisa las notificaciones del dispositivo."
          : "No se envió ninguna notificación; revisaremos la función de prueba."
      );
    } catch (e) {
      setError("Error en la prueba: " + e.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section style={{
      background: "white",
      padding: 22,
      borderRadius: 22,
      marginBottom: 20,
      boxShadow: "0 6px 24px rgba(90,30,0,.09)"
    }}>
      <h2 style={{ color: rojo }}>
        🔔 Mis notificaciones
      </h2>

      <p>
        Autoriza avisos de cumpleaños y promociones
        de La Botanería. Puedes cambiar los permisos
        desde tu navegador.
      </p>

      <button
        type="button"
        style={boton}
        disabled={busy}
        onClick={activate}
      >
        {busy
          ? "Procesando..."
          : active
            ? "Notificaciones activadas ✓"
            : "Activar notificaciones"}
      </button>

      {active && (
        <button
          type="button"
          style={{
            ...boton,
            background: "#F5E9DD",
            color: rojo
          }}
          disabled={busy}
          onClick={testPush}
        >
          Enviar notificación de prueba
        </button>
      )}

      {message && (
        <p role="status" style={{
          background: "#FFF0B3",
          padding: 12,
          borderRadius: 10
        }}>
          {message}
        </p>
      )}

      {error && (
        <p role="alert" style={{
          background: "#FFE5E5",
          color: rojo,
          padding: 12,
          borderRadius: 10
        }}>
          {error}
        </p>
      )}
    </section>
  );
}
