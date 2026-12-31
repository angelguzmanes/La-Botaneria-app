import React, { useEffect, useState, useRef } from "react";
import { supabase } from "./supabase";

const ROJO = "#A50000";
const AMARILLO = "#FFC400";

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

function formatDate(value) {
  if (!value) return "";

  return new Date(value).toLocaleString("es-MX", {
    timeZone: "America/Mexico_City",
    dateStyle: "medium",
    timeStyle: "short"
  });
}

function statusLabel(status) {
  const labels = {
    queued: "En espera",
    processing: "Procesando o pendiente de revisión",
    sent: "Procesada",
    failed: "Fallida"
  };

  return labels[status] || status;
}

async function invokeFunction(name, body) {
  const { data, error } =
    await supabase.functions.invoke(name, { body });

  if (error) {
    let detail;

    try {
      detail = await error.context?.json();
    } catch {
      detail = null;
    }

    throw new Error(
      detail?.error || error.message
    );
  }

  if (data?.error) {
    throw new Error(data.error);
  }

  return data;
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

  const [tested, setTested] = useState(null);
  const [confirmed, setConfirmed] = useState(false);
  const [dashboard, setDashboard] = useState(null);
  const [dashboardError, setDashboardError] = useState("");
  const [loadingDashboard, setLoadingDashboard] =
    useState(false);

  const [showHistory, setShowHistory] = useState(false);
  const [pendingRequest, setPendingRequest] = useState(null);

  const operationLock = useRef(false);

  const storageKey =
    `botaneria-promotion-${user?.id || ""}`;

  const validMessage =
    title.trim().length >= 3 &&
    title.trim().length <= 80 &&
    body.trim().length >= 5 &&
    body.trim().length <= 240;

  const testMatches =
    tested?.title === title.trim() &&
    tested?.body === body.trim();

  const remaining = dashboard?.remaining ?? 0;

  useEffect(() => {
    let cancelled = false;

    setActive(false);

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

  async function loadDashboard() {
    if (!isAdmin || !user?.id) return;

    setLoadingDashboard(true);
    setDashboardError("");

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          "admin_promotion_dashboard"
        );

      if (rpcError) throw rpcError;

      if (
        !data ||
        typeof data.remaining !== "number"
      ) {
        throw new Error(
          "No se pudo obtener el contador."
        );
      }

      setDashboard(data);

    } catch (e) {
      setDashboard(null);
      setDashboardError(e.message);
    } finally {
      setLoadingDashboard(false);
    }
  }

  useEffect(() => {
    setDashboard(null);
    setTested(null);
    setConfirmed(false);
    setPendingRequest(null);

    if (!isAdmin || !user?.id) return;

    try {
      const saved = localStorage.getItem(storageKey);

      if (saved) {
        const request = JSON.parse(saved);

        if (
          request?.request_id &&
          typeof request.title === "string" &&
          typeof request.body === "string"
        ) {
          setPendingRequest(request);
          setTitle(request.title);
          setBody(request.body);
        }
      }
    } catch (e) {
      console.error("Solicitud pendiente:", e);
    }

    loadDashboard();
  }, [isAdmin, user?.id]);

  function startOperation() {
    if (operationLock.current) return false;

    operationLock.current = true;
    setBusy(true);
    setError("");
    setMessage("");

    return true;
  }

  function finishOperation() {
    operationLock.current = false;
    setBusy(false);
  }

  function changeTitle(value) {
    setTitle(value);
    setTested(null);
    setConfirmed(false);
  }

  function changeBody(value) {
    setBody(value);
    setTested(null);
    setConfirmed(false);
  }

  async function activate() {
    if (!startOperation()) return;

    try {
      if (!user?.id) {
        throw new Error(
          "Inicia sesión para continuar."
        );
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
      finishOperation();
    }
  }

  async function sendTest() {
    if (!isAdmin || !active || pendingRequest) return;

    if (!validMessage) {
      setError(
        "El título debe tener de 3 a 80 caracteres " +
        "y el mensaje de 5 a 240."
      );
      return;
    }

    if (!startOperation()) return;

    const cleanTitle = title.trim();
    const cleanBody = body.trim();

    setTested(null);
    setConfirmed(false);

    try {
      const data = await invokeFunction("test-push", {
        title: cleanTitle,
        body: cleanBody
      });

      if (data?.sent > 0) {
        setTested({
          title: cleanTitle,
          body: cleanBody
        });

        setMessage(
          `Prueba aceptada para ${data.sent} dispositivo(s) ` +
          "de tu cuenta administradora. " +
          "Revisa que la notificación haya llegado. " +
          "Ningún cliente recibió esta prueba."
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
      finishOperation();
    }
  }

  function clearPendingRequest() {
    localStorage.removeItem(storageKey);
    setPendingRequest(null);
    setTested(null);
    setConfirmed(false);
  }

  async function processPromotion(request) {
    try {
      const data = await invokeFunction(
        "send-promotion",
        {
          title: request.title,
          body: request.body,
          request_id: request.request_id,
          confirm: true
        }
      );

      if (data?.status === "sent") {
        setMessage(
          `Promoción procesada. ` +
          `Aceptadas: ${data.sent ?? 0}. ` +
          `Fallidas: ${data.failed ?? 0}.`
        );

        clearPendingRequest();

      } else if (data?.status === "failed") {
        setError(
          "No se pudo enviar la promoción. " +
          "No se consumió una promoción mensual."
        );

        clearPendingRequest();

      } else {
        setMessage(
          "La campaña está pendiente de revisión. " +
          "Consulta el historial antes de repetirla."
        );
      }

    } catch (e) {
      setError(
        e.message +
        " Revisa el historial. " +
        "No generes otro envío hasta aclarar el resultado."
      );

    } finally {
      setShowHistory(true);
      await loadDashboard();
      finishOperation();
    }
  }

  async function sendPromotion() {
    if (
      !isAdmin ||
      !dashboard ||
      remaining <= 0 ||
      !testMatches ||
      !confirmed ||
      !validMessage ||
      pendingRequest
    ) return;

    if (!startOperation()) return;

    try {
      const request = {
        request_id: crypto.randomUUID(),
        title: title.trim(),
        body: body.trim()
      };

      localStorage.setItem(
        storageKey,
        JSON.stringify(request)
      );

      setPendingRequest(request);
      setConfirmed(false);

      await processPromotion(request);

    } catch (e) {
      setError(e.message);
      finishOperation();
    }
  }

  async function checkPending() {
    if (!isAdmin || !pendingRequest) return;
    if (!startOperation()) return;

    try {
      const { data, error: rpcError } =
        await supabase.rpc(
          "admin_promotion_dashboard"
        );

      if (rpcError) throw rpcError;

      setDashboard(data);
      setShowHistory(true);

      setMessage(
        "Historial actualizado. " +
        "Revisa el estado de la campaña. " +
        "No se ha realizado un nuevo envío."
      );

    } catch (e) {
      setError(e.message);
    } finally {
      finishOperation();
    }
  }

  async function retryPending() {
    if (!isAdmin || !pendingRequest) return;

    const accepted = window.confirm(
      "Se volverá a consultar o procesar la misma " +
      "solicitud, utilizando su identificador original. " +
      "Si todavía no fue registrada, podría enviarse " +
      "a todos los clientes. ¿Continuar?"
    );

    if (!accepted || !startOperation()) return;

    await processPromotion(pendingRequest);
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
        style={{
          ...boton,
          opacity: busy || active ? 0.65 : 1
        }}
        disabled={busy || active}
        onClick={activate}
      >
        {active
          ? "Notificaciones activadas ✓"
          : busy
            ? "Procesando..."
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

          <div style={{
            background: "#FFF4D5",
            padding: 18,
            borderRadius: 16,
            marginBottom: 20
          }}>
            <p style={{
              color: ROJO,
              fontWeight: 800,
              marginTop: 0
            }}>
              Promociones disponibles este mes
            </p>

            <div style={{
              color: ROJO,
              fontSize: 36,
              fontWeight: 900
            }}>
              {dashboard
                ? `${remaining} de 3`
                : "— de 3"}
            </div>

            <div style={{
              display: "flex",
              gap: 7,
              marginTop: 12
            }}>
              {[0, 1, 2].map(i => (
                <div
                  key={i}
                  style={{
                    flex: 1,
                    height: 12,
                    borderRadius: 20,
                    background:
                      dashboard && i < remaining
                        ? AMARILLO
                        : "#E5D9CD"
                  }}
                />
              ))}
            </div>

            <p style={{
              fontSize: 12,
              color: "#666"
            }}>
              El contador se renueva el primer día
              de cada mes.
            </p>

            {dashboardError && (
              <p style={{ color: ROJO }}>
                {dashboardError}
              </p>
            )}

            <button
              type="button"
              style={{
                ...boton,
                background: "white",
                color: ROJO,
                fontSize: 13
              }}
              disabled={busy || loadingDashboard}
              onClick={loadDashboard}
            >
              {loadingDashboard
                ? "Actualizando..."
                : "↻ Actualizar contador"}
            </button>
          </div>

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
            disabled={busy || Boolean(pendingRequest)}
            onChange={e => changeTitle(e.target.value)}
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
            disabled={busy || Boolean(pendingRequest)}
            onChange={e => changeBody(e.target.value)}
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
            marginTop: 16,
            overflowWrap: "anywhere"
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
              opacity:
                active && !busy && !pendingRequest
                  ? 1 : 0.5
            }}
            disabled={
              busy ||
              !active ||
              !validMessage ||
              Boolean(pendingRequest)
            }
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
            de tu cuenta administradora.
            No consumen promociones mensuales.
          </p>

          {testMatches && (
            <div style={{
              background: "#E8F5E9",
              color: "#216B35",
              padding: 12,
              borderRadius: 10,
              fontWeight: 700,
              fontSize: 14
            }}>
              ✓ Prueba procesada. Revisa tu celular.
            </div>
          )}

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

            <p style={{ fontSize: 14 }}>
              La promoción se enviará a los clientes
              que tengan activadas las promociones.
              Los administradores quedan excluidos.
            </p>

            {!testMatches && !pendingRequest && (
              <p style={{
                color: ROJO,
                fontSize: 13
              }}>
                Primero debes enviar una prueba
                del mensaje actual.
              </p>
            )}

            {dashboard && remaining === 0 && (
              <p style={{
                color: ROJO,
                fontWeight: 700
              }}>
                Ya utilizaste las tres promociones
                de este mes.
              </p>
            )}

            <label style={{
              display: "flex",
              alignItems: "flex-start",
              gap: 10,
              fontSize: 14,
              marginTop: 15
            }}>
              <input
                type="checkbox"
                checked={confirmed}
                disabled={
                  busy ||
                  !testMatches ||
                  !dashboard ||
                  remaining <= 0 ||
                  Boolean(pendingRequest)
                }
                onChange={e =>
                  setConfirmed(e.target.checked)
                }
                style={{
                  width: 20,
                  height: 20,
                  accentColor: ROJO,
                  flexShrink: 0
                }}
              />

              <span>
                Confirmo que revisé la notificación
                de prueba y autorizo su envío
                a todos los clientes suscritos.
              </span>
            </label>

            <button
              type="button"
              style={{
                ...boton,
                opacity:
                  confirmed &&
                  testMatches &&
                  remaining > 0 &&
                  !busy &&
                  !pendingRequest
                    ? 1 : 0.45
              }}
              disabled={
                busy ||
                !dashboard ||
                remaining <= 0 ||
                !testMatches ||
                !confirmed ||
                !validMessage ||
                Boolean(pendingRequest)
              }
              onClick={sendPromotion}
            >
              {busy
                ? "Procesando..."
                : "📣 Enviar a todos los clientes"}
            </button>

            <p style={{
              fontSize: 12,
              color: "#666",
              textAlign: "center",
              marginBottom: 0
            }}>
              Esta acción puede consumir una
              promoción mensual.
            </p>
          </div>

          {pendingRequest && (
            <div style={{
              background: "#FFF4D5",
              border: "1px solid #E9D7AF",
              padding: 15,
              borderRadius: 12,
              marginTop: 16
            }}>
              <strong style={{ color: ROJO }}>
                Solicitud pendiente de revisión
              </strong>

              <p style={{ fontSize: 13 }}>
                Se conservó el identificador original
                para evitar crear otra campaña
                accidentalmente.
              </p>

              <button
                type="button"
                style={{
                  ...boton,
                  background: "white",
                  color: ROJO
                }}
                disabled={busy}
                onClick={checkPending}
              >
                Consultar historial
              </button>

              <button
                type="button"
                style={boton}
                disabled={busy}
                onClick={retryPending}
              >
                Revisar o reintentar misma solicitud
              </button>
            </div>
          )}

          <div style={{
            marginTop: 25,
            borderTop: "2px solid #E9D7AF",
            paddingTop: 18
          }}>
            <button
              type="button"
              style={{
                ...boton,
                background: "#F5E9DD",
                color: ROJO
              }}
              onClick={() =>
                setShowHistory(!showHistory)
              }
            >
              {showHistory
                ? "Ocultar historial ▲"
                : "📋 Ver historial de promociones ▼"}
            </button>

            {showHistory && (
              <div style={{ marginTop: 15 }}>
                {!dashboard && (
                  <p>
                    No se pudo consultar el historial.
                  </p>
                )}

                {dashboard?.history?.length === 0 && (
                  <p style={{
                    color: "#777",
                    textAlign: "center",
                    padding: 15
                  }}>
                    Todavía no hay promociones
                    registradas.
                  </p>
                )}

                {dashboard?.history?.map(item => (
                  <div
                    key={item.id}
                    style={{
                      border: "1px solid #E9D7AF",
                      background: "#FFFDF8",
                      padding: 15,
                      borderRadius: 12,
                      marginBottom: 12,
                      overflowWrap: "anywhere"
                    }}
                  >
                    <p style={{
                      color: ROJO,
                      fontWeight: 800,
                      marginTop: 0,
                      marginBottom: 6
                    }}>
                      {item.title}
                    </p>

                    <p style={{ fontSize: 14 }}>
                      {item.body}
                    </p>

                    <p style={{
                      color: "#666",
                      fontSize: 12
                    }}>
                      {formatDate(item.created_at)}
                    </p>

                    <p style={{ fontSize: 13 }}>
                      Administrador:{" "}
                      {item.admin_name || "Administrador"}
                    </p>

                    <p style={{
                      fontWeight: 700,
                      color:
                        item.status === "sent"
                          ? "#216B35"
                          : ROJO,
                      fontSize: 13
                    }}>
                      Estado: {statusLabel(item.status)}
                    </p>

                    <div style={{
                      display: "flex",
                      gap: 10
                    }}>
                      <div style={{
                        flex: 1,
                        background: "#E8F5E9",
                        color: "#216B35",
                        padding: 12,
                        borderRadius: 10,
                        textAlign: "center"
                      }}>
                        <strong style={{ fontSize: 22 }}>
                          {item.sent_count ?? 0}
                        </strong>
                        <div style={{ fontSize: 12 }}>
                          Aceptadas
                        </div>
                      </div>

                      <div style={{
                        flex: 1,
                        background: "#FFE5E5",
                        color: ROJO,
                        padding: 12,
                        borderRadius: 10,
                        textAlign: "center"
                      }}>
                        <strong style={{ fontSize: 22 }}>
                          {item.failed_count ?? 0}
                        </strong>
                        <div style={{ fontSize: 12 }}>
                          Fallidas
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
