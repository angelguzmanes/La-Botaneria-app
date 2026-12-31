
import React, { useEffect, useState } from "react";
import { supabase } from "./supabase";

const ROJO = "#A50000";

const boton = {
  width: "100%",
  padding: 14,
  border: 0,
  borderRadius: 12,
  background: ROJO,
  color: "white",
  fontSize: 16,
  fontWeight: 800,
  marginTop: 10,
  cursor: "pointer"
};

const campo = {
  width: "100%",
  boxSizing: "border-box",
  border: "1px solid #E5D9CD",
  borderRadius: 12,
  padding: 13,
  fontSize: 15,
  marginTop: 7,
  marginBottom: 12,
  fontFamily: "inherit"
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

export default function PushNotifications({
  user,
  isAdmin = false
}) {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [title, setTitle] = useState(
    "¡Tenemos una sorpresa para ti! 🍗"
  );

  const [body, setBody] = useState(
    "Visítanos en La Botanería. ¡Te esperamos!"
  );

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
      } catch (e) {
        console.error("Comprobacion de push:", e);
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
          "Tu navegador no admite notificaciones push."
        );
      }

      const vapid =
        import.meta.env.VITE_VAPID_PUBLIC_KEY;

      if (!vapid) {
        throw new Error(
          "No se encontró la clave VAPID en Vercel."
        );
      }

      const permission =
        await Notification.requestPermission();

      if (permission !== "granted") {
        throw new Error(
          "Es necesario permitir las notificaciones."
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
        throw new Error("Suscripción incompleta.");
      }

      const { error: saveError } =
        await supabase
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
      setMessage("Notificaciones activadas.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function sendTest() {
    if (!isAdmin || busy) return;

    const cleanTitle = title.trim();
    const cleanBody = body.trim();

    if (
      cleanTitle.length < 3 ||
      cleanTitle.length > 80 ||
      cleanBody.length < 5 ||
      cleanBody.length > 240
    ) {
      setError(
        "El título debe tener de 3 a 80 caracteres " +
        "y el mensaje de 5 a 240."
      );
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const { data, error: functionError } =
        await supabase.functions.invoke("test-push", {
          body: {
            title: cleanTitle,
            body: cleanBody
          }
        });

      if (functionError) throw functionError;
      if (data?.error) throw new Error(data.error);

      if (data?.sent > 0) {
        setMessage(
          `Prueba enviada a ${data.sent} dispositivo(s) ` +
          "de tu cuenta administradora. " +
          "Ningún cliente recibió este mensaje."
        );
      } else {
        setError(
          data?.message ||
          "No hay dispositivos registrados."
        );
      }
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
      <h2 style={{ color: ROJO }}>
        🔔 Mis notificaciones
      </h2>

      <p>
        Activa las notificaciones para recibir avisos
        de cumpleaños y promociones de La Botanería.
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
          color: ROJO,
          padding: 12,
          borderRadius: 10
        }}>
          {error}
        </p>
      )}

      {isAdmin && (
        <div style={{
          marginTop: 25,
          paddingTop: 20,
          borderTop: "2px solid #E9D7AF"
        }}>
          <h3 style={{ color: ROJO }}>
            📢 Centro de notificaciones
          </h3>

          <p>
            Escribe tu promoción y envía primero
            una prueba a tus propios dispositivos.
          </p>

          <label htmlFor="push-title">
            Título de la notificación
          </label>

          <input
            id="push-title"
            style={campo}
            value={title}
            maxLength={80}
            onChange={e => setTitle(e.target.value)}
          />

          <label htmlFor="push-body">
            Mensaje
          </label>

          <textarea
            id="push-body"
            style={{
              ...campo,
              resize: "vertical",
              minHeight: 100
            }}
            value={body}
            maxLength={240}
            onChange={e => setBody(e.target.value)}
          />

          <p style={{
            fontSize: 12,
            color: "#666"
          }}>
            {body.length} de 240 caracteres
          </p>

          <div style={{
            background: "#FFF8EB",
            border: "1px solid #E9D7AF",
            borderRadius: 15,
            padding: 18,
            marginTop: 16
          }}>
            <p style={{
              fontSize: 12,
              color: "#777",
              marginTop: 0
            }}>
              VISTA PREVIA
            </p>

            <p style={{
              color: ROJO,
              fontWeight: 800,
              marginBottom: 5
            }}>
              🔔 {title || "Título"}
            </p>

            <p style={{
              fontSize: 14,
              marginBottom: 0
            }}>
              {body || "Mensaje de la promoción"}
            </p>
          </div>

          <button
            type="button"
            style={{
              ...boton,
              background: "#F5E9DD",
              color: ROJO,
              opacity: active ? 1 : 0.5
            }}
            disabled={busy || !active}
            onClick={sendTest}
          >
            📱 Enviar prueba a mi celular
          </button>

          <p style={{
            color: "#666",
            fontSize: 12,
            textAlign: "center"
          }}>
            Las pruebas solo se envían a los dispositivos
            registrados en tu cuenta administradora.
            No consumen promociones mensuales.
          </p>

          <div style={{
            marginTop: 18,
            background: "#FFF0B3",
            borderRadius: 12,
            padding: 14
          }}>
            <p style={{
              fontWeight: 800,
              color: ROJO,
              marginTop: 0
            }}>
              📣 Envío a todos los clientes
            </p>

            <p style={{
              fontSize: 14,
              marginBottom: 0
            }}>
              Próximo paso: conectar el envío general
              con confirmación y el límite de
              tres promociones al mes.
              Por seguridad, todavía no está habilitado.
            </p>
          </div>
        </div>
      )}
    </section>
  );
}
