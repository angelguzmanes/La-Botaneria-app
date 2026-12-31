
import React, {
  useEffect,
  useState,
  useRef,
  useCallback
} from "react";
import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "./supabase";

const ROJO = "#A50000";
const AMARILLO = "#FFC400";

const tarjeta = {
  background: "#FFFFFF",
  borderRadius: 22,
  padding: 22,
  marginBottom: 20,
  boxShadow: "0 6px 24px rgba(90,30,0,.09)"
};

const boton = {
  width: "100%",
  padding: 15,
  border: "none",
  borderRadius: 14,
  background: ROJO,
  color: "white",
  fontSize: 16,
  fontWeight: 800,
  cursor: "pointer",
  marginTop: 10
};

const secundario = {
  ...boton,
  background: "#F5E9DD",
  color: ROJO
};

const campo = {
  boxSizing: "border-box",
  width: "100%",
  padding: 14,
  borderRadius: 12,
  border: "1px solid #E5D9CD",
  fontSize: 16,
  marginTop: 8,
  marginBottom: 14,
  background: "#FFFDF9",
  color: "#292018"
};

const uuidValido = (valor) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    valor
  );

function EscanerQR({ alLeer, alError }) {
  const lectorRef = useRef(null);

  useEffect(() => {
    let cancelado = false;
    let detectado = false;

    const lector = new Html5Qrcode("lector-botaneria");
    lectorRef.current = lector;

    async function abrir() {
      try {
        await lector.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 220, height: 220 }
          },
          (texto) => {
            if (cancelado || detectado) return;
            detectado = true;
            alLeer(texto.trim());
          },
          () => {}
        );

        if (cancelado) {
          await lector.stop().catch(() => {});
          await lector.clear().catch(() => {});
        }
      } catch (err) {
        if (!cancelado) {
          alError(
            "No se pudo abrir la cámara. Revisa sus permisos."
          );
        }
      }
    }

    abrir();

    return () => {
      cancelado = true;
      lector.stop()
        .catch(() => {})
        .then(() => lector.clear().catch(() => {}));
    };
  }, [alLeer, alError]);

  return (
    <div>
      <div id="lector-botaneria" style={{
        width: "100%",
        borderRadius: 14,
        overflow: "hidden"
      }} />
      <p style={{ textAlign: "center", fontSize: 13 }}>
        Coloca el QR del cliente frente a la cámara.
      </p>
    </div>
  );
}

export default function App() {
  const [modo, setModo] = useState("entrar");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [cumple, setCumple] = useState("");
  const [codigo, setCodigo] = useState("");

  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [wallet, setWallet] = useState(null);

  const [iniciando, setIniciando] = useState(true);
  const [cargando, setCargando] = useState(false);
  const [esperandoCodigo, setEsperandoCodigo] =
    useState(false);

  const [error, setError] = useState("");
  const [mensaje, setMensaje] = useState("");

  const [escaneando, setEscaneando] = useState(false);
  const [clienteId, setClienteId] = useState("");
  const [cliente, setCliente] = useState(null);
  const [cantidad, setCantidad] = useState("1");
  const [cantidadCanje, setCantidadCanje] = useState("1");

  const [historial, setHistorial] = useState([]);
  const [cargandoHistorial, setCargandoHistorial] =
    useState(false);

  const esAdmin = perfil?.is_admin === true;
  const sellos = wallet?.stamps ?? 0;
  const recompensas = wallet?.rewards ?? 0;

  useEffect(() => {
    if (!supabase) {
      setError("No se pudo conectar con Supabase.");
      setIniciando(false);
      return;
    }

    let activo = true;

    const { data: listener } =
      supabase.auth.onAuthStateChange(
        (_evento, sesion) => {
          if (activo) {
            setUsuario(sesion?.user || null);
          }
        }
      );

    supabase.auth.getSession()
      .then(({ data, error: err }) => {
        if (!activo) return;
        if (err) setError(err.message);
        setUsuario(data?.session?.user || null);
        setIniciando(false);
      })
      .catch((err) => {
        if (!activo) return;
        setError(err.message);
        setIniciando(false);
      });

    return () => {
      activo = false;
      listener.subscription.unsubscribe();
    };
  }, []);

  const cargarTarjeta = useCallback(async (user) => {
    if (!supabase || !user) return;

    const [p, w] = await Promise.all([
      supabase.from("profiles")
        .select("first_name,last_name,birthday,is_admin")
        .eq("id", user.id)
        .single(),

      supabase.from("wallets")
        .select(
          "stamps,rewards,birthday_redeemed_year"
        )
        .eq("user_id", user.id)
        .single()
    ]);

    if (p.error) throw p.error;
    if (w.error) throw w.error;

    setPerfil(p.data);
    setWallet(w.data);
  }, []);

  useEffect(() => {
    if (!usuario) {
      setPerfil(null);
      setWallet(null);
      return;
    }

    setPerfil(null);
    setWallet(null);
    setCorreo(usuario.email || "");

    cargarTarjeta(usuario).catch((err) => {
      setError(
        "No se pudo cargar la tarjeta: " +
        err.message
      );
    });
  }, [usuario?.id, cargarTarjeta]);

  function cambiarModo(nuevoModo) {
    setModo(nuevoModo);
    setEsperandoCodigo(false);
    setCodigo("");
    setError("");
    setMensaje("");
  }

  async function enviarCodigo(e) {
    e.preventDefault();
    setError("");
    setMensaje("");

    if (!supabase) return;

    if (
      modo === "registro" &&
      (!nombre.trim() || !apellido.trim() || !cumple)
    ) {
      setError("Completa todos los campos.");
      return;
    }

    setCargando(true);

    try {
      const email = correo.trim().toLowerCase();

      const options = modo === "registro"
        ? {
            shouldCreateUser: true,
            data: {
              first_name: nombre.trim(),
              last_name: apellido.trim(),
              birthday: cumple
            }
          }
        : { shouldCreateUser: false };

      const { error: err } =
        await supabase.auth.signInWithOtp({
          email,
          options
        });

      if (err) throw err;

      setCorreo(email);
      setEsperandoCodigo(true);
      setMensaje(
        "Revisa tu correo para obtener el código."
      );
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  async function verificarCodigo(e) {
    e.preventDefault();
    setError("");
    setMensaje("");

    if (!/^\d{6}$/.test(codigo.trim())) {
      setError("Introduce un código de seis dígitos.");
      return;
    }

    setCargando(true);

    try {
      const { data, error: err } =
        await supabase.auth.verifyOtp({
          email: correo.trim().toLowerCase(),
          token: codigo.trim(),
          type: "email"
        });

      if (err) throw err;
      if (!data.user) {
        throw new Error("No se pudo verificar la cuenta.");
      }

      setUsuario(data.user);
      setEsperandoCodigo(false);
      setCodigo("");
      setMensaje("¡Correo verificado correctamente!");
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  async function cerrarSesion() {
    if (!supabase) return;

    setCargando(true);
    setError("");

    const { error: err } =
      await supabase.auth.signOut();

    if (err) {
      setError(err.message);
    } else {
      setUsuario(null);
      setPerfil(null);
      setWallet(null);
      setModo("entrar");
      setNombre("");
      setApellido("");
      setCorreo("");
      setCumple("");
      setCodigo("");
      setEsperandoCodigo(false);
      setEscaneando(false);
      setCliente(null);
      setClienteId("");
      setHistorial([]);
      setMensaje("");
    }

    setCargando(false);
  }

  const cargarHistorial = useCallback(async (id) => {
    if (!supabase) return;

    setCargandoHistorial(true);

    try {
      const { data, error: err } =
        await supabase.rpc(
          "admin_movement_history",
          { p_customer_id: id }
        );

      if (err) throw err;
      setHistorial(data || []);
    } catch (err) {
      setError(
        "No se pudo cargar el historial: " +
        err.message
      );
      setHistorial([]);
    } finally {
      setCargandoHistorial(false);
    }
  }, []);

  const buscarCliente = useCallback(
    async (id) => {
      const uuid = id.trim();
      setError("");
      setMensaje("");
      setCliente(null);
      setHistorial([]);

      if (!uuidValido(uuid)) {
        setError("El código del cliente no es válido.");
        return;
      }

      if (!esAdmin) {
        setError("No autorizado.");
        return;
      }

      setCargando(true);

      try {
        const { data, error: err } =
          await supabase.rpc(
            "admin_customer_lookup",
            { p_customer_id: uuid }
          );

        if (err) throw err;
        if (!data?.length) {
          throw new Error("Cliente no encontrado.");
        }

        setCliente(data[0]);
        setClienteId(uuid);
        setCantidad("1");
        setCantidadCanje("1");

        await cargarHistorial(uuid);
      } catch (err) {
        setError(err.message);
      } finally {
        setCargando(false);
      }
    },
    [esAdmin, cargarHistorial]
  );

  const qrLeido = useCallback(
    (texto) => {
      setEscaneando(false);
      setClienteId(texto);
      buscarCliente(texto);
    },
    [buscarCliente]
  );

  const errorCamara = useCallback(
    (texto) => {
      setEscaneando(false);
      setError(texto);
    },
    []
  );

  async function aplicarOperacion(operacion) {
    if (!esAdmin || !cliente || cargando) return;

    const n = operacion === "stamp"
      ? Number(cantidad)
      : operacion === "reward"
        ? Number(cantidadCanje)
        : 1;

    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 50
    ) {
      setError("La cantidad debe ser de 1 a 50.");
      return;
    }

    if (
      operacion === "reward" &&
      n > cliente.rewards
    ) {
      setError(
        `Solo tiene ${cliente.rewards} recompensas disponibles.`
      );
      return;
    }

    const descripcion = operacion === "stamp"
      ? `agregar ${n} sello(s)`
      : operacion === "reward"
        ? `canjear ${n} recompensa(s)`
        : "registrar el regalo de cumpleaños";

    if (!window.confirm(
      `¿Confirmas ${descripcion} para ${cliente.full_name}?`
    )) return;

    setCargando(true);
    setError("");
    setMensaje("");

    try {
      const { error: err } =
        await supabase.rpc("admin_apply", {
          customer_id: cliente.customer_id,
          operation: operacion,
          quantity: n
        });

      if (err) throw err;

      setMensaje("¡Operación registrada correctamente!");

      const { data, error: lookupError } =
        await supabase.rpc(
          "admin_customer_lookup",
          { p_customer_id: cliente.customer_id }
        );

      if (!lookupError && data?.length) {
        setCliente(data[0]);
      } else {
        setCliente(null);
        setMensaje(
          "Movimiento guardado. Busca de nuevo al cliente para confirmar su saldo."
        );
      }

      await cargarHistorial(cliente.customer_id);

      if (usuario?.id === cliente.customer_id) {
        await cargarTarjeta(usuario);
      }

      setCantidad("1");
      setCantidadCanje("1");
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  const cantidadSellos = Number(cantidad);
  const cantidadPremios = Number(cantidadCanje);

  const sellosValidos =
    Number.isInteger(cantidadSellos) &&
    cantidadSellos >= 1 &&
    cantidadSellos <= 50;

  const canjeValido =
    Number.isInteger(cantidadPremios) &&
    cantidadPremios >= 1 &&
    cantidadPremios <= 50 &&
    cliente &&
    cantidadPremios <= cliente.rewards;

  const mesCumple = Number(
    perfil?.birthday?.slice(5, 7)
  );

  const cumpleDisponible =
    mesCumple === new Date().getMonth() + 1 &&
    wallet?.birthday_redeemed_year !==
      new Date().getFullYear();

  const fechaMovimiento = (fecha) =>
    new Date(fecha).toLocaleString("es-MX", {
      dateStyle: "medium",
      timeStyle: "short"
    });

  const tipoMovimiento = (tipo) => {
    if (tipo === "stamp") return "🐙 Sellos agregados";
    if (tipo === "reward") return "🎁 Premios canjeados";
    if (tipo === "birthday") return "🎂 Regalo de cumpleaños";
    return tipo;
  };
  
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
        borderBottom: `5px solid ${AMARILLO}`
      }}>
        <img
          src="/logo.png"
          alt="La Botanería"
          style={{
            display: "block",
            width: "100%",
            maxWidth: 290,
            margin: "0 auto"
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
          padding: 24,
          borderRadius: 22,
          textAlign: "center",
          marginBottom: 20
        }}>
          <div style={{ fontSize: 36 }}>
            🔥🍗🔥
          </div>
          <h2>¡Come, disfruta y gana!</h2>
          <p>
            Compra 10 platos grandes y el 11.º
            va por nuestra cuenta.
          </p>
        </section>

        <section style={tarjeta}>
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

          {mensaje && (
            <p role="status" style={{
              background: "#FFF0B3",
              padding: 12,
              borderRadius: 10
            }}>
              {mensaje}
            </p>
          )}

          {iniciando ? (
            <p>Comprobando sesión...</p>
          ) : !usuario && !esperandoCodigo ? (
            <>
              <h2 style={{ color: ROJO }}>
                👋 ¡Bienvenido!
              </h2>

              <div style={{
                display: "flex",
                gap: 10
              }}>
                <button
                  type="button"
                  style={{
                    ...boton,
                    fontSize: 14,
                    background: modo === "entrar"
                      ? ROJO : "#F5E9DD",
                    color: modo === "entrar"
                      ? "white" : ROJO
                  }}
                  onClick={() => cambiarModo("entrar")}
                >
                  Ya tengo cuenta
                </button>

                <button
                  type="button"
                  style={{
                    ...boton,
                    fontSize: 14,
                    background: modo === "registro"
                      ? ROJO : "#F5E9DD",
                    color: modo === "registro"
                      ? "white" : ROJO
                  }}
                  onClick={() => cambiarModo("registro")}
                >
                  Registrarme
                </button>
              </div>

              <form onSubmit={enviarCodigo}>
                {modo === "registro" && (
                  <>
                    <label>Nombre</label>
                    <input
                      style={campo}
                      value={nombre}
                      onChange={e => setNombre(e.target.value)}
                      required
                    />

                    <label>Apellido</label>
                    <input
                      style={campo}
                      value={apellido}
                      onChange={e => setApellido(e.target.value)}
                      required
                    />
                  </>
                )}

                <label>Correo electrónico</label>
                <input
                  type="email"
                  style={campo}
                  value={correo}
                  onChange={e => setCorreo(e.target.value)}
                  placeholder="ejemplo@correo.com"
                  required
                />

                {modo === "registro" && (
                  <>
                    <label>Fecha de cumpleaños</label>
                    <input
                      type="date"
                      style={campo}
                      value={cumple}
                      onChange={e => setCumple(e.target.value)}
                      required
                    />
                  </>
                )}

                <button style={boton} disabled={cargando}>
                  {cargando ? "Enviando..." : "Enviarme código"}
                </button>
              </form>
            </>
          ) : !usuario && esperandoCodigo ? (
            <form onSubmit={verificarCodigo}>
              <h2 style={{ color: ROJO }}>
                Verifica tu correo
              </h2>
              <p>Enviamos un código a {correo}</p>
              <input
                style={{
                  ...campo,
                  textAlign: "center",
                  fontSize: 24
                }}
                placeholder="000000"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={codigo}
                onChange={e =>
                  setCodigo(e.target.value.replace(/\D/g, ""))
                }
                required
              />
              <button style={boton} disabled={cargando}>
                Verificar código
              </button>
              <button
                type="button"
                style={secundario}
                onClick={() => {
                  setEsperandoCodigo(false);
                  setCodigo("");
                  setError("");
                }}
              >
                Volver
              </button>
            </form>
          ) : (
            <div style={{ textAlign: "center" }}>
              <h2 style={{ color: ROJO }}>
                ¡Hola, {perfil?.first_name || "cliente"}!
              </h2>
              <p>Tu sesión está iniciada.</p>
              {esAdmin && (
                <p style={{
                  color: ROJO,
                  fontWeight: 800
                }}>
                  🔐 Cuenta administradora
                </p>
              )}
              <button
                type="button"
                style={secundario}
                onClick={cerrarSesion}
                disabled={cargando}
              >
                Cerrar sesión
              </button>
            </div>
          )}
        </section>

        {usuario && (
          <section style={tarjeta}>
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
                      background: i < sellos
                        ? AMARILLO : "#FFF3D6",
                      border: `2px solid ${
                        i < sellos ? ROJO : "#E9D7AF"
                      }`,
                      color: ROJO,
                      fontWeight: 900
                    }}>
                      {i < sellos ? (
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
                  height: 12,
                  background: "#F3E9DA",
                  borderRadius: 20,
                  overflow: "hidden"
                }}>
                  <div style={{
                    width: `${sellos * 10}%`,
                    height: "100%",
                    background: ROJO
                  }} />
                </div>

                <p style={{
                  color: ROJO,
                  fontWeight: 800,
                  textAlign: "center"
                }}>
                  {sellos} de 10 sellos
                </p>

                <p style={{ textAlign: "center" }}>
                  Premios disponibles: {recompensas}
                </p>

                {recompensas > 0 && (
                  <div style={{
                    background: "#FFF0B3",
                    border: `2px solid ${AMARILLO}`,
                    borderRadius: 18,
                    padding: 20,
                    margin: "20px 0",
                    textAlign: "center"
                  }}>
                    <div style={{ fontSize: 44 }}>🎁</div>

                    <h2 style={{ color: ROJO }}>
                      ¡Gracias a tu lealtad!
                    </h2>

                    <p>
                      Has obtenido:
                    </p>

                    <div style={{
                      fontSize: 42,
                      fontWeight: 900,
                      color: ROJO
                    }}>
                      {recompensas}
                    </div>

                    <h3 style={{ color: ROJO }}>
                      {recompensas === 1
                        ? "Plato grande combinado"
                        : "Platos grandes combinados"}
                    </h3>

                    <p style={{ fontWeight: 800 }}>
                      ¡Completamente gratis!
                    </p>

                    <p style={{ fontSize: 13 }}>
                      Puedes acumular tus recompensas
                      y canjearlas cuando tú quieras.
                      Muéstralas al personal de
                      La Botanería.
                    </p>
                  </div>
                )}

                <div style={{
                  textAlign: "center",
                  padding: 20,
                  background: "#FFF8EB",
                  borderRadius: 16
                }}>
                  <QRCodeSVG value={usuario.id} size={175} />
                  <p>Mi código QR</p>
                  <small>Muéstralo al pagar.</small>
                </div>

                <button
                  type="button"
                  style={boton}
                  onClick={async () => {
                    setError("");
                    try {
                      await cargarTarjeta(usuario);
                      setMensaje("Tarjeta actualizada.");
                    } catch (err) {
                      setError(err.message);
                    }
                  }}
                >
                  Actualizar mis sellos
                </button>
              </>
            ) : (
              <p>
                Cargando tarjeta. Si no aparece,
                revisa el mensaje de error.
              </p>
            )}
          </section>
        )}

        {usuario && esAdmin && (
          <section style={tarjeta}>
            <h2 style={{ color: ROJO }}>
              🔐 Panel de administrador
            </h2>

            <button
              type="button"
              style={boton}
              onClick={() => {
                setError("");
                setEscaneando(!escaneando);
              }}
            >
              {escaneando
                ? "Cerrar cámara"
                : "📷 Escanear QR del cliente"}
            </button>

            {escaneando && (
              <div style={{ marginTop: 16 }}>
                <EscanerQR
                  alLeer={qrLeido}
                  alError={errorCamara}
                />
              </div>
            )}

            <p style={{ textAlign: "center" }}>
              O introduce el identificador manualmente:
            </p>

            <label>ID del cliente</label>
            <input
              style={campo}
              value={clienteId}
              placeholder="UUID del cliente"
              onChange={e => {
                setClienteId(e.target.value);
                setCliente(null);
                setHistorial([]);
              }}
            />

            <button
              type="button"
              style={secundario}
              disabled={cargando || !clienteId.trim()}
              onClick={() => buscarCliente(clienteId)}
            >
              Buscar cliente
            </button>

            {cliente && (
              <div style={{
                background: "#FFF8EB",
                border: `2px solid ${AMARILLO}`,
                borderRadius: 16,
                padding: 18,
                marginTop: 20
              }}>
                <h3 style={{ color: ROJO }}>
                  👤 {cliente.full_name}
                </h3>

                <p>
                  Sellos: <b>{cliente.stamps} de 10</b>
                </p>

                <p>
                  Platos gratis disponibles:{" "}
                  <b>{cliente.rewards}</b>
                </p>

                <label>
                  Platos grandes comprados
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  style={campo}
                  value={cantidad}
                  onChange={e => setCantidad(e.target.value)}
                />

                <button
                  type="button"
                  style={boton}
                  disabled={cargando || !sellosValidos}
                  onClick={() => aplicarOperacion("stamp")}
                >
                  Agregar sellos
                </button>

                <hr style={{
                  border: "none",
                  borderTop: "1px solid #E9D7AF",
                  margin: "25px 0"
                }} />

                <h3 style={{ color: ROJO }}>
                  🎁 Canjear recompensas
                </h3>

                <p>
                  Recompensas disponibles:{" "}
                  <b>{cliente.rewards}</b>
                </p>

                <label>
                  ¿Cuántos platos quiere canjear?
                </label>
                <input
                  type="number"
                  min="1"
                  max="50"
                  step="1"
                  style={campo}
                  value={cantidadCanje}
                  onChange={e =>
                    setCantidadCanje(e.target.value)
                  }
                />

                {cantidadCanje !== "" &&
                  !canjeValido && (
                  <p style={{
                    color: ROJO,
                    fontWeight: 700
                  }}>
                    {cantidadPremios > cliente.rewards
                      ? `Solo tiene ${cliente.rewards} recompensa(s) disponible(s).`
                      : "Introduce una cantidad válida de 1 a 50."}
                  </p>
                )}

                <button
                  type="button"
                  style={{
                    ...boton,
                    opacity: canjeValido ? 1 : 0.5
                  }}
                  disabled={cargando || !canjeValido}
                  onClick={() => aplicarOperacion("reward")}
                >
                  Canjear {canjeValido
                    ? cantidadPremios
                    : 0} recompensa(s)
                </button>

                <button
                  type="button"
                  style={secundario}
                  disabled={cargando}
                  onClick={() => aplicarOperacion("birthday")}
                >
                  Registrar regalo de cumpleaños
                </button>

                <hr style={{
                  border: "none",
                  borderTop: "1px solid #E9D7AF",
                  margin: "25px 0"
                }} />

                <h3 style={{ color: ROJO }}>
                  📋 Historial de movimientos
                </h3>

                <button
                  type="button"
                  style={secundario}
                  disabled={cargandoHistorial}
                  onClick={() =>
                    cargarHistorial(cliente.customer_id)
                  }
                >
                  {cargandoHistorial
                    ? "Cargando historial..."
                    : "Actualizar historial"}
                </button>

                {!cargandoHistorial &&
                  historial.length === 0 && (
                  <p style={{ color: "#777" }}>
                    No hay movimientos para mostrar.
                  </p>
                )}

                {historial.map((mov) => (
                  <div
                    key={mov.movement_id}
                    style={{
                      background: "#FFFFFF",
                      border: "1px solid #E9D7AF",
                      borderRadius: 12,
                      padding: 12,
                      marginTop: 10
                    }}
                  >
                    <p style={{
                      fontWeight: 800,
                      color: ROJO,
                      marginTop: 0
                    }}>
                      {tipoMovimiento(mov.kind)}
                    </p>

                    <p>
                      Cantidad: <b>{mov.amount}</b>
                    </p>

                    <p style={{ fontSize: 13 }}>
                      {fechaMovimiento(mov.created_at)}
                    </p>

                    <p style={{ fontSize: 13 }}>
                      Administrador:{" "}
                      {mov.admin_name || "No identificado"}
                    </p>
                  </div>
                ))}

                <button
                  type="button"
                  style={{
                    ...secundario,
                    marginTop: 20
                  }}
                  onClick={() => {
                    setCliente(null);
                    setClienteId("");
                    setHistorial([]);
                    setMensaje("");
                  }}
                >
                  Buscar otro cliente
                </button>
              </div>
            )}
          </section>
        )}

        <section style={{
          ...tarjeta,
          background: "#FFF0B3",
          textAlign: "center",
          border: `2px solid ${AMARILLO}`
        }}>
          <div style={{ fontSize: 42 }}>🎂</div>

          <h2 style={{ color: ROJO }}>
            ¡Tu cumpleaños sabe mejor!
          </h2>

          <div style={{
            fontSize: 36,
            fontWeight: 900,
            color: ROJO
          }}>
            7 BONELESS
          </div>

          <p style={{ fontWeight: 700 }}>
            ¡De regalo por tu cumpleaños!
          </p>

          <p>
            En la compra de cualquier plato mediano.
            Válido una vez durante tu mes de cumpleaños.
          </p>

          {usuario && cumpleDisponible && (
            <p style={{
              fontWeight: 800,
              color: ROJO
            }}>
              ¡Tu regalo está disponible este mes!
            </p>
          )}
        </section>

        <footer style={{
          textAlign: "center",
          
          padding: "24px 10px"
        }}>
          <img
            src="/logo.png"
            alt="La Botanería"
            style={{
              display: "block",
              width: "100%",
              maxWidth: 150,
              margin: "0 auto 12px"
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
