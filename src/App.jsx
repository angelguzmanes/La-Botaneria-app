
import React, { useEffect, useState, useCallback } from "react";
import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "./supabase";

const ROJO = "#A50000";
const ORO = "#FFC400";

const card = {
  background: "white",
  borderRadius: 22,
  padding: 22,
  marginBottom: 20,
  boxShadow: "0 6px 24px rgba(90,30,0,.09)"
};

const btn = {
  width: "100%",
  padding: 15,
  border: 0,
  borderRadius: 14,
  background: ROJO,
  color: "white",
  fontSize: 16,
  fontWeight: 800,
  marginTop: 10,
  cursor: "pointer"
};

const soft = {
  ...btn,
  background: "#F5E9DD",
  color: ROJO
};

const input = {
  boxSizing: "border-box",
  width: "100%",
  padding: 14,
  margin: "8px 0 14px",
  border: "1px solid #E5D9CD",
  borderRadius: 12,
  fontSize: 16,
  color: "#292018",
  background: "#FFFDF9"
};

const validUUID = value =>
  /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

function History({ items, showAdmin = false }) {
  if (!items.length) {
    return <p>Aún no hay movimientos registrados.</p>;
  }

  return items.map(item => (
    <div key={item.movement_id} style={{
      border: "1px solid #E9D7AF",
      background: "#FFFFFF",
      borderRadius: 12,
      padding: 14,
      marginTop: 12
    }}>
      <p style={{ color: ROJO, fontWeight: 800 }}>
        {item.kind === "stamp"
          ? "🐙 Sellos recibidos"
          : item.kind === "reward"
            ? "🎁 Recompensas canjeadas"
            : item.kind === "birthday"
              ? "🎂 Regalo de cumpleaños"
              : "Movimiento"}
      </p>
      <p>Cantidad: <b>{item.amount}</b></p>
      <p style={{ fontSize: 13 }}>
        {new Date(item.created_at).toLocaleString("es-MX")}
      </p>
      {showAdmin && (
        <p style={{ fontSize: 13 }}>
          Administrador: {item.admin_name || "No identificado"}
        </p>
      )}
    </div>
  ));
}

function Scanner({ onFound, onError }) {
  useEffect(() => {
    const reader = new Html5Qrcode("qr-reader");
    let closed = false;
    let scanned = false;

    reader.start(
      { facingMode: "environment" },
      { fps: 10, qrbox: 220 },
      text => {
        if (!closed && !scanned) {
          scanned = true;
          onFound(text.trim());
        }
      },
      () => {}
    ).then(() => {
      if (closed) reader.stop().catch(() => {});
    }).catch(() => {
      if (!closed) onError("No se pudo abrir la cámara.");
    });

    return () => {
      closed = true;
      reader.stop().catch(() => {});
    };
  }, [onFound, onError]);

  return (
    <div>
      <div id="qr-reader" style={{ width: "100%" }} />
      <p style={{ textAlign: "center", fontSize: 13 }}>
        Coloca el código QR frente a la cámara.
      </p>
    </div>
  );
}

export default function App() {
  const [user, setUser] = useState(null);
  const [profile, setProfile] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const [mode, setMode] = useState("login");
  const [waiting, setWaiting] = useState(false);
  const [first, setFirst] = useState("");
  const [last, setLast] = useState("");
  const [email, setEmail] = useState("");
  const [birthday, setBirthday] = useState("");
  const [code, setCode] = useState("");

  const [scanning, setScanning] = useState(false);
  const [clientId, setClientId] = useState("");
  const [client, setClient] = useState(null);
  const [birthdayInfo, setBirthdayInfo] = useState(null);
  const [birthdayInfoError, setBirthdayInfoError] = useState("");

  const [stampsQty, setStampsQty] = useState("1");
  const [redeemQty, setRedeemQty] = useState("1");

  const [adminHistory, setAdminHistory] = useState([]);
  const [ownHistory, setOwnHistory] = useState([]);
  const [adminHistoryBusy, setAdminHistoryBusy] = useState(false);
  const [ownHistoryBusy, setOwnHistoryBusy] = useState(false);
  const [ownHistoryError, setOwnHistoryError] = useState("");

  const admin = profile?.is_admin === true;
  const stamps = wallet?.stamps ?? 0;
  const rewards = wallet?.rewards ?? 0;

  const validStamps =
    stampsQty.trim() !== "" &&
    Number.isInteger(Number(stampsQty)) &&
    Number(stampsQty) >= 1 &&
    Number(stampsQty) <= 50;

  const validRedeem = Boolean(
    client &&
    redeemQty.trim() !== "" &&
    Number.isInteger(Number(redeemQty)) &&
    Number(redeemQty) >= 1 &&
    Number(redeemQty) <= 50 &&
    Number(redeemQty) <= client.rewards
  );

  async function loadCard(account) {
    const [p, w] = await Promise.all([
      supabase.from("profiles")
        .select("first_name,last_name,birthday,is_admin")
        .eq("id", account.id)
        .single(),
      supabase.from("wallets")
        .select("stamps,rewards,birthday_redeemed_year")
        .eq("user_id", account.id)
        .single()
    ]);

    if (p.error) throw p.error;
    if (w.error) throw w.error;

    setProfile(p.data);
    setWallet(w.data);
  }

  const loadOwnHistory = useCallback(async () => {
    setOwnHistoryBusy(true);
    setOwnHistoryError("");

    try {
      const { data, error: err } = await supabase.rpc(
        "customer_movement_history"
      );
      if (err) throw err;
      setOwnHistory(data || []);
    } catch (e) {
      setOwnHistoryError(e.message);
    } finally {
      setOwnHistoryBusy(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setError("No se pudo conectar con Supabase.");
      setLoading(false);
      return;
    }

    let active = true;

    const { data: listener } = supabase.auth.onAuthStateChange(
      (_, session) => {
        if (active) setUser(session?.user || null);
      }
    );

    supabase.auth.getSession().then(({ data, error: err }) => {
      if (!active) return;
      if (err) setError(err.message);
      setUser(data?.session?.user || null);
      setLoading(false);
    }).catch(e => {
      if (active) {
        setError(e.message);
        setLoading(false);
      }
    });

    return () => {
      active = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setProfile(null);
      setWallet(null);
      setOwnHistory([]);
      return;
    }

    setEmail(user.email || "");
    loadCard(user).catch(e => setError(e.message));
    loadOwnHistory();
  }, [user?.id, loadOwnHistory]);

  async function sendCode(e) {
    e.preventDefault();
    setBusy(true);
    setError("");
    setMessage("");

    try {
      if (
        mode === "register" &&
        (!first.trim() || !last.trim() || !birthday)
      ) {
        throw new Error("Completa todos los campos.");
      }

      const options = mode === "register"
        ? {
            shouldCreateUser: true,
            data: {
              first_name: first.trim(),
              last_name: last.trim(),
              birthday
            }
          }
        : { shouldCreateUser: false };

      const { error: err } = await supabase.auth.signInWithOtp({
        email: email.trim().toLowerCase(),
        options
      });

      if (err) throw err;
      setWaiting(true);
      setMessage("Revisa tu correo para obtener el código.");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    setBusy(true);
    setError("");

    try {
      const { data, error: err } = await supabase.auth.verifyOtp({
        email: email.trim().toLowerCase(),
        token: code.trim(),
        type: "email"
      });

      if (err) throw err;
      if (!data.user) throw new Error("Código no válido.");

      setUser(data.user);
      setWaiting(false);
      setCode("");
      setMessage("¡Correo verificado!");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  async function logout() {
    const { error: err } = await supabase.auth.signOut();

    if (err) {
      setError(err.message);
      return;
    }

    setUser(null);
    setProfile(null);
    setWallet(null);
    setClient(null);
    setBirthdayInfo(null);
    setAdminHistory([]);
    setOwnHistory([]);
    setScanning(false);
    setWaiting(false);
    setMode("login");
    setEmail("");
    setMessage("");
    setError("");
  }

  async function loadAdminHistory(id) {
    setAdminHistoryBusy(true);

    try {
      const { data, error: err } = await supabase.rpc(
        "admin_movement_history",
        { p_customer_id: id }
      );
      if (err) throw err;
      setAdminHistory(data || []);
    } catch (e) {
      setError("Historial: " + e.message);
      setAdminHistory([]);
    } finally {
      setAdminHistoryBusy(false);
    }
  }

  async function loadBirthdayInfo(id) {
    setBirthdayInfo(null);
    setBirthdayInfoError("");

    try {
      const { data, error: err } = await supabase.rpc(
        "admin_birthday_info",
        { p_customer_id: id }
      );
      if (err) throw err;
      setBirthdayInfo(data?.[0] || null);
    } catch (e) {
      setBirthdayInfoError(
        "No se pudo consultar el cumpleaños: " + e.message
      );
    }
  }

  const findClient = useCallback(async id => {
    const clean = id.trim();

    setError("");
    setMessage("");
    setClient(null);
    setBirthdayInfo(null);
    setAdminHistory([]);

    if (!validUUID(clean)) {
      setError("Código de cliente inválido.");
      return;
    }

    setBusy(true);

    try {
      const { data, error: err } = await supabase.rpc(
        "admin_customer_lookup",
        { p_customer_id: clean }
      );

      if (err) throw err;
      if (!data?.length) throw new Error("Cliente no encontrado.");

      setClient(data[0]);
      setClientId(clean);
      setRedeemQty("1");

      await loadBirthdayInfo(clean);
      await loadAdminHistory(clean);
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }, []);

  const onScanned = useCallback(text => {
    setScanning(false);
    setClientId(text);
    findClient(text);
  }, [findClient]);

  const onScanError = useCallback(text => {
    setScanning(false);
    setError(text);
  }, []);

  async function apply(kind) {
    if (!admin || !client || busy) return;

    const qty = kind === "stamp"
      ? Number(stampsQty)
      : kind === "reward"
        ? Number(redeemQty)
        : 1;

    if (!Number.isInteger(qty) || qty < 1 || qty > 50) {
      setError("La cantidad debe ser entre 1 y 50.");
      return;
    }

    if (kind === "reward" && qty > client.rewards) {
      setError("No tiene suficientes recompensas.");
      return;
    }

    if (kind === "birthday" && !clientBirthdayAvailable) {
      setError("El regalo de cumpleaños no está disponible.");
      return;
    }

    const action = kind === "stamp"
      ? "agregar sellos"
      : kind === "reward"
        ? "canjear platos gratis"
        : "registrar regalo de cumpleaños";

    if (!window.confirm(
      `¿Confirmas ${action} (cantidad ${qty}) para ${client.full_name}?`
    )) return;

    setBusy(true);
    setError("");
    setMessage("");

    try {
      const id = client.customer_id;

      const { error: err } = await supabase.rpc("admin_apply", {
        customer_id: id,
        operation: kind,
        quantity: qty
      });

      if (err) throw err;

      const { data, error: lookupError } = await supabase.rpc(
        "admin_customer_lookup",
        { p_customer_id: id }
      );

      if (lookupError || !data?.length) {
        setClient(null);
        setMessage("Guardado. Busca otra vez al cliente.");
      } else {
        setClient(data[0]);
        setMessage("¡Operación registrada correctamente!");
      }

      await loadAdminHistory(id);
      await loadBirthdayInfo(id);

      if (user?.id === id) {
        await loadCard(user);
        await loadOwnHistory();
      }

      setStampsQty("1");
      setRedeemQty("1");
    } catch (e) {
      setError(e.message);
    } finally {
      setBusy(false);
    }
  }

  function changeMode(next) {
    setMode(next);
    setWaiting(false);
    setCode("");
    setError("");
    setMessage("");
  }

  const birthdayMonth = Number(profile?.birthday?.slice(5, 7));
  const birthdayThisMonth =
    Boolean(profile?.birthday) &&
    birthdayMonth === new Date().getMonth() + 1;

  const birthdayUsed =
    wallet?.birthday_redeemed_year === new Date().getFullYear();

  const birthdayAvailable = birthdayThisMonth && !birthdayUsed;

  const clientBirthdayMonth =
    Number(birthdayInfo?.birthday?.slice(5, 7));

  const clientBirthdayThisMonth =
    Boolean(birthdayInfo?.birthday) &&
    clientBirthdayMonth === new Date().getMonth() + 1;

  const clientBirthdayUsed =
    birthdayInfo?.birthday_redeemed_year ===
    new Date().getFullYear();

  const clientBirthdayAvailable =
    clientBirthdayThisMonth && !clientBirthdayUsed;

  const clientBirthdayText = birthdayInfo?.birthday
    ? `${birthdayInfo.birthday.slice(8, 10)}/${
        birthdayInfo.birthday.slice(5, 7)
      }/${birthdayInfo.birthday.slice(0, 4)}`
    : "No registrada";

  return (
    <main style={{
      minHeight: "100vh",
      background: "#FFF8EB",
      color: "#292018",
      fontFamily: "Arial, sans-serif",
      paddingBottom: 40
    }}>
      <header style={{
        background: "white",
        padding: "28px 20px",
        textAlign: "center",
        borderBottom: `5px solid ${ORO}`
      }}>
        <img
          src="/logo.png"
          alt="La Botanería"
          style={{
            width: "100%",
            maxWidth: 290,
            height: "auto"
          }}
        />

        <p style={{
          color: ROJO,
          fontWeight: 800,
          letterSpacing: 1
        }}>
          CLUB DE RECOMPENSAS
        </p>
      </header>

      <div style={{
        maxWidth: 480,
        margin: "auto",
        padding: 18
      }}>
        <section style={{
          background: ROJO,
          color: "white",
          borderRadius: 22,
          padding: 24,
          textAlign: "center",
          marginBottom: 20
        }}>
          <div style={{ fontSize: 34 }}>🔥🍗🔥</div>
          <h2>¡Come, disfruta y gana!</h2>
          <p>
            Compra 10 platos grandes y el 11.º
            va por nuestra cuenta.
          </p>
        </section>

        <section style={card}>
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

          {message && (
            <p role="status" style={{
              background: "#FFF0B3",
              padding: 12,
              borderRadius: 10
            }}>
              {message}
            </p>
          )}

          {loading ? (
            <p>Comprobando sesión...</p>
          ) : !user && !waiting ? (
            <>
              <h2 style={{ color: ROJO }}>
                👋 ¡Bienvenido!
              </h2>

              <div style={{
                display: "flex",
                gap: 8
              }}>
                <button
                  type="button"
                  style={{
                    ...btn,
                    fontSize: 14,
                    background: mode === "login"
                      ? ROJO : "#F5E9DD",
                    color: mode === "login"
                      ? "white" : ROJO
                  }}
                  onClick={() => changeMode("login")}
                >
                  Ya tengo cuenta
                </button>

                <button
                  type="button"
                  style={{
                    ...btn,
                    fontSize: 14,
                    background: mode === "register"
                      ? ROJO : "#F5E9DD",
                    color: mode === "register"
                      ? "white" : ROJO
                  }}
                  onClick={() => changeMode("register")}
                >
                  Registrarme
                </button>
              </div>

              <form onSubmit={sendCode}>
                {mode === "register" && (
                  <>
                    <label>Nombre</label>
                    <input
                      style={input}
                      value={first}
                      onChange={e => setFirst(e.target.value)}
                      required
                    />

                    <label>Apellido</label>
                    <input
                      style={input}
                      value={last}
                      onChange={e => setLast(e.target.value)}
                      required
                    />
                  </>
                )}

                <label>Correo electrónico</label>
                <input
                  type="email"
                  style={input}
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  required
                />

                {mode === "register" && (
                  <>
                    <label>Fecha de cumpleaños</label>
                    <input
                      type="date"
                      style={input}
                      value={birthday}
                      onChange={e => setBirthday(e.target.value)}
                      required
                    />
                  </>
                )}

                <button style={btn} disabled={busy}>
                  {busy ? "Enviando..." : "Enviarme código"}
                </button>
              </form>
            </>
          ) : !user && waiting ? (
            <form onSubmit={verify}>
              <h2 style={{ color: ROJO }}>
                Verifica tu correo
              </h2>

              <p>Enviamos el código a {email}</p>

              <input
                style={input}
                value={code}
                placeholder="000000"
                maxLength={6}
                inputMode="numeric"
                autoComplete="one-time-code"
                onChange={e =>
                  setCode(e.target.value.replace(/\D/g, ""))
                }
                required
              />

              <button style={btn} disabled={busy}>
                Verificar código
              </button>

              <button
                type="button"
                style={soft}
                onClick={() => {
                  setWaiting(false);
                  setCode("");
                }}
              >
                Volver
              </button>
            </form>
          ) : (
            <div style={{ textAlign: "center" }}>
              <h2 style={{ color: ROJO }}>
                ¡Hola, {profile?.first_name || "cliente"}!
              </h2>

              <p>Tu sesión está iniciada.</p>

              {admin && (
                <p style={{
                  color: ROJO,
                  fontWeight: 800
                }}>
                  🔐 Cuenta administradora
                </p>
              )}

              <button style={soft} onClick={logout}>
                Cerrar sesión
              </button>
            </div>
          )}
        </section>

        {user && birthdayAvailable && (
          <section style={{
            ...card,
            background: "#FFF0B3",
            border: `2px solid ${ORO}`,
            textAlign: "center"
          }}>
            <div style={{ fontSize: 48 }}>🎉🎂</div>

            <h2 style={{ color: ROJO }}>
              ¡Feliz mes de cumpleaños!
            </h2>

            <p>
              La Botanería tiene un regalo especial
              para ti.
            </p>

            <h2 style={{ color: ROJO }}>
              ¡7 BONELESS GRATIS!
            </h2>

            <p>
              En la compra de cualquier plato mediano.
            </p>

            <p style={{
              fontWeight: 800,
              color: ROJO
            }}>
              ¡Disfrútalo durante tu mes de cumpleaños!
            </p>
          </section>
        )}

        {user && (
          <section style={card}>
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 32 }}>🏆</div>

              <h2 style={{ color: ROJO }}>
                Mi tarjeta de lealtad
              </h2>
            </div>

            {wallet ? (
              <>
                <div style={{
                  display: "grid",
                  gridTemplateColumns:
                    "repeat(5, minmax(0, 1fr))",
                  gap: 10,
                  margin: "25px 0"
                }}>
                  {Array.from({ length: 10 }, (_, i) => (
                    <div key={i} style={{
                      aspectRatio: "1",
                      minWidth: 0,
                      borderRadius: "50%",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      background: i < stamps
                        ? ORO : "#FFF3D6",
                      border: `2px solid ${
                        i < stamps ? ROJO : "#E9D7AF"
                      }`,
                      color: ROJO,
                      fontWeight: 900
                    }}>
                      {i < stamps ? (
                        <img
                          src="/pulpo-sello.png"
                          alt="Sello ganado"
                          style={{
                            width: "76%",
                            height: "76%",
                            objectFit: "contain"
                          }}
                        />
                      ) : i + 1}
                    </div>
                  ))}
                </div>

                <div style={{
                  background: "#F3E9DA",
                  height: 12,
                  borderRadius: 20,
                  overflow: "hidden"
                }}>
                  <div style={{
                    height: "100%",
                    width: `${stamps * 10}%`,
                    background: ROJO
                  }} />
                </div>

                <p style={{
                  textAlign: "center",
                  color: ROJO,
                  fontWeight: 800
                }}>
                  {stamps} de 10 sellos
                </p>

                <p style={{ textAlign: "center" }}>
                  Premios disponibles: {rewards}
                </p>

                {rewards > 0 && (
                  <div style={{
                    background: "#FFF0B3",
                    border: `2px solid ${ORO}`,
                    borderRadius: 18,
                    padding: 20,
                    textAlign: "center",
                    margin: "20px 0"
                  }}>
                    <div style={{ fontSize: 42 }}>🎁</div>

                    <h2 style={{ color: ROJO }}>
                      ¡Gracias a tu lealtad!
                    </h2>

                    <p>Has obtenido:</p>

                    <div style={{
                      fontSize: 42,
                      fontWeight: 900,
                      color: ROJO
                    }}>
                      {rewards}
                    </div>

                    <h3 style={{ color: ROJO }}>
                      {rewards === 1
                        ? "Plato grande combinado"
                        : "Platos grandes combinados"}
                    </h3>

                    <p>
                      <b>¡Completamente gratis!</b>
                    </p>

                    <p>
                      Puedes acumular tus recompensas
                      y canjearlas cuando quieras.
                    </p>
                  </div>
                )}

                <div style={{
                  textAlign: "center",
                  background: "#FFF8EB",
                  padding: 20,
                  borderRadius: 16
                }}>
                  <QRCodeSVG
                    value={user.id}
                    size={175}
                  />

                  <p>Mi código QR</p>
                  <small>Muéstralo al pagar.</small>
                </div>

                <button
                  style={btn}
                  onClick={async () => {
                    setError("");
                    try {
                      await loadCard(user);
                      await loadOwnHistory();
                      setMessage("Tarjeta actualizada.");
                    } catch (e) {
                      setError(e.message);
                    }
                  }}
                >
                  Actualizar mis sellos
                </button>
              </>
            ) : (
              <p>Cargando tarjeta...</p>
            )}
          </section>
        )}

        {user && admin && (
          <section style={card}>
            <h2 style={{ color: ROJO }}>
              🔐 Panel de administrador
            </h2>

            <button
              style={btn}
              onClick={() => setScanning(!scanning)}
            >
              {scanning
                ? "Cerrar cámara"
                : "📷 Escanear QR del cliente"}
            </button>

            {scanning && (
              <Scanner
                onFound={onScanned}
                onError={onScanError}
              />
            )}

            <p>
              O introduce el identificador manualmente:
            </p>

            <label>ID del cliente</label>

            <input
              style={input}
              value={clientId}
              placeholder="UUID del cliente"
              onChange={e => {
                setClientId(e.target.value);
                setClient(null);
                setBirthdayInfo(null);
                setAdminHistory([]);
              }}
            />

            <button
              style={soft}
              disabled={busy || !clientId.trim()}
              onClick={() => findClient(clientId)}
            >
              Buscar cliente
            </button>

            {client && (
              <div style={{
                background: "#FFF8EB",
                border: `2px solid ${ORO}`,
                borderRadius: 16,
                padding: 18,
                marginTop: 20
              }}>
                <h3 style={{ color: ROJO }}>
                  👤 {client.full_name}
                </h3>

                <p>
                  🎂 Fecha de nacimiento:
                  <b> {clientBirthdayText}</b>
                </p>

                {birthdayInfoError && (
                  <p style={{ color: ROJO }}>
                    {birthdayInfoError}
                  </p>
                )}

                <p>
                  Sellos: <b>{client.stamps} de 10</b>
                </p>

                <p>
                  Platos gratis disponibles:{" "}
                  <b>{client.rewards}</b>
                </p>

                <hr style={{
                  margin: "25px 0",
                  borderColor: "#E9D7AF"
                }} />

                <h3 style={{ color: ROJO }}>
                  🐙 Agregar sellos
                </h3>

                <label>
                  Platos grandes comprados
                </label>

                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  style={input}
                  value={stampsQty}
                  onChange={e =>
                    setStampsQty(e.target.value)
                  }
                />

                <button
                  style={btn}
                  disabled={busy || !validStamps}
                  onClick={() => apply("stamp")}
                >
                  Agregar sellos
                </button>

                <hr style={{
                  margin: "25px 0",
                  borderColor: "#E9D7AF"
                }} />

                <h3 style={{ color: ROJO }}>
                  🎁 Canjear recompensas
                </h3>

                <p>
                  Disponibles: <b>{client.rewards}</b>
                </p>

                <label>
                  ¿Cuántos platos quiere canjear?
                </label>

                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  style={input}
                  value={redeemQty}
                  onChange={e =>
                    setRedeemQty(e.target.value)
                  }
                />

                {!validRedeem && (
                  <p style={{
                    color: ROJO,
                    fontWeight: 700
                  }}>
                    {Number(redeemQty) > client.rewards
                      ? `Solo tiene ${client.rewards} recompensa(s).`
                      : "Introduce una cantidad válida."}
                  </p>
                )}

                <button
                  style={{
                    ...btn,
                    opacity: validRedeem ? 1 : 0.5
                  }}
                  disabled={busy || !validRedeem}
                  onClick={() => apply("reward")}
                >
                  Canjear recompensas
                </button>

                <hr style={{
                  margin: "25px 0",
                  borderColor: "#E9D7AF"
                }} />

                <h3 style={{ color: ROJO }}>
                  🎂 Regalo de cumpleaños
                </h3>

                {clientBirthdayAvailable ? (
                  <>
                    <p style={{
                      color: "#267441",
                      fontWeight: 800
                    }}>
                      🎁 Regalo disponible este mes.
                    </p>

                    <p>
                      El cliente puede recibir 7 boneless
                      gratis en la compra de cualquier
                      plato mediano.
                    </p>

                    <button
                      style={btn}
                      disabled={busy}
                      onClick={() => apply("birthday")}
                    >
                      Registrar regalo de cumpleaños
                    </button>
                  </>
                ) : clientBirthdayUsed ? (
                  <p style={{
                    color: "#777",
                    fontWeight: 800
                  }}>
                    ✅ El cliente ya utilizó su
                    regalo de cumpleaños este año.
                  </p>
                ) : clientBirthdayThisMonth ? (
                  <p style={{
                    color: "#777"
                  }}>
                    Consultando disponibilidad...
                  </p>
                ) : (
                  <p style={{
                    color: "#777",
                    fontWeight: 700
                  }}>
                    🔒 El regalo solo se puede
                    canjear durante el mes de
                    cumpleaños del cliente.
                  </p>
                )}

                <hr style={{
                  margin: "25px 0",
                  borderColor: "#E9D7AF"
                }} />

                <h3 style={{ color: ROJO }}>
                  📋 Historial del cliente
                </h3>

                <button
                  style={soft}
                  disabled={adminHistoryBusy}
                  onClick={() =>
                    loadAdminHistory(client.customer_id)
                  }
                >
                  {adminHistoryBusy
                    ? "Actualizando..."
                    : "Actualizar historial"}
                </button>

                <History
                  items={adminHistory}
                  showAdmin
                />

                <button
                  style={soft}
                  onClick={() => {
                    setClient(null);
                    setClientId("");
                    setBirthdayInfo(null);
                    setBirthdayInfoError("");
                    setAdminHistory([]);
                    setMessage("");
                  }}
                >
                  Buscar otro cliente
                </button>
              </div>
            )}
          </section>
        )}

        <section style={{
          ...card,
          background: "#FFF0B3",
          textAlign: "center",
          border: `2px solid ${ORO}`
        }}>
          <div style={{ fontSize: 42 }}>🎂</div>

          <h2 style={{ color: ROJO }}>
            ¡Tu cumpleaños sabe mejor!
          </h2>

          <h1 style={{ color: ROJO }}>
            7 BONELESS
          </h1>

          <p>
            <b>¡De regalo por tu cumpleaños!</b>
          </p>

          <p>
            En la compra de cualquier plato mediano.
            Válido una vez durante tu mes de cumpleaños.
          </p>

          {user && birthdayAvailable && (
            <p style={{
              color: ROJO,
              fontWeight: 800
            }}>
              🎉 ¡Tu regalo está disponible este mes!
            </p>
          )}

          {user && birthdayThisMonth && birthdayUsed && (
            <p style={{
              color: ROJO,
              fontWeight: 700
            }}>
              ✅ Ya disfrutaste tu regalo de cumpleaños
              este año. ¡Gracias por celebrar con nosotros!
            </p>
          )}
        </section>

        {user && (
          <section style={card}>
            <h2 style={{
              color: ROJO,
              textAlign: "center"
            }}>
              📋 Mi historial de movimientos
            </h2>

            <p style={{
              textAlign: "center",
              fontSize: 14
            }}>
              Consulta tus sellos recibidos,
              recompensas canjeadas y
              regalos de cumpleaños.
            </p>

            <button
              style={soft}
              disabled={ownHistoryBusy}
              onClick={loadOwnHistory}
            >
              {ownHistoryBusy
                ? "Actualizando..."
                : "Actualizar historial"}
            </button>

            {ownHistoryError && (
              <p role="alert" style={{
                background: "#FFE5E5",
                color: ROJO,
                padding: 12,
                borderRadius: 10
              }}>
                {ownHistoryError}
              </p>
            )}

            <History items={ownHistory} />
          </section>
        )}

        <footer style={{
          textAlign: "center",
          padding: 24
        }}>
          <img
            src="/logo.png"
            alt="La Botanería"
            style={{
              width: "100%",
              maxWidth: 150
            }}
          />

          <p style={{
            fontSize: 12,
            color: ROJO
          }}>
            Club de Recompensas
          </p>
        </footer>
      </div>
    </main>
  );
}
