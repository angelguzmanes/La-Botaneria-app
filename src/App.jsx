
import React, {
  useEffect,
  useState,
  useCallback
} from "react";

import { QRCodeSVG } from "qrcode.react";
import { Html5Qrcode } from "html5-qrcode";
import { supabase } from "./supabase";

const rojo = "#A50000";
const amarillo = "#FFC400";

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
  background: rojo,
  color: "white",
  fontSize: 16,
  fontWeight: 800,
  cursor: "pointer",
  marginTop: 10
};

const secundario = {
  ...boton,
  background: "#F5E9DD",
  color: rojo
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

function EscanerQR({ onLeido, onError }) {
  useEffect(() => {
    const lector = new Html5Qrcode("lector-botaneria");
    let cancelado = false;
    let iniciado = false;
    let detectado = false;

    async function abrirCamara() {
      try {
        await lector.start(
          { facingMode: "environment" },
          {
            fps: 10,
            qrbox: { width: 230, height: 230 }
          },
          (texto) => {
            if (detectado || cancelado) return;
            detectado = true;
            onLeido(texto.trim());
          },
          () => {}
        );

        iniciado = true;

        if (cancelado) {
          await lector.stop();
        }
      } catch (err) {
        if (!cancelado) {
          onError(
            "No se pudo abrir la cámara. Revisa los permisos de Chrome."
          );
        }
      }
    }

    abrirCamara();

    return () => {
      cancelado = true;
      if (iniciado) {
        lector.stop().catch(() => {});
      }
    };
  }, [onLeido, onError]);

  return (
    <div>
      <div
        id="lector-botaneria"
        style={{
          width: "100%",
          overflow: "hidden",
          borderRadius: 14
        }}
      />
      <p style={{ fontSize: 13, textAlign: "center" }}>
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
  const [cantidad, setCantidad] = useState(1);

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

    supabase.auth.getSession().then(({ data, error: err }) => {
      if (!activo) return;
      if (err) setError(err.message);
      setUsuario(data?.session?.user || null);
      setIniciando(false);
    }).catch((err) => {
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
    if (!user || !supabase) return;

    const [p, w] = await Promise.all([
      supabase
        .from("profiles")
        .select(
          "first_name,last_name,birthday,is_admin"
        )
        .eq("id", user.id)
        .single(),

      supabase
        .from("wallets")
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

    let activo = true;

    setCorreo(usuario.email || "");

    async function cargar() {
      try {
        await cargarTarjeta(usuario);
      } catch (err) {
        if (activo) {
          setError(
            "No se pudo cargar tu tarjeta: " +
            err.message
          );
        }
      }
    }

    cargar();
    return () => {
      activo = false;
    };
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
        "Revisa tu correo para obtener el código de seis dígitos."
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
      setError("Introduce seis dígitos.");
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
      setModo("entrar");
      setCodigo("");
      setNombre("");
      setApellido("");
      setCorreo("");
      setCumple("");
      setEsperandoCodigo(false);
      setEscaneando(false);
      setCliente(null);
      setClienteId("");
      setMensaje("");
    }

    setCargando(false);
  }

  const buscarCliente = useCallback(
    async (id) => {
      setError("");
      setMensaje("");

      const uuid = id.trim();

      if (!uuidValido(uuid)) {
        setError("El código del cliente no es válido.");
        return;
      }

      if (!esAdmin) {
        setError("No tienes permiso para consultar clientes.");
        return;
      }

      setCargando(true);
      setCliente(null);

      try {
        const { data, error: err } =
          await supabase.rpc(
            "admin_customer_lookup",
            { p_customer_id: uuid }
          );

        if (err) throw err;

        if (!data || data.length === 0) {
          throw new Error("No se encontró al cliente.");
        }

        setCliente(data[0]);
        setClienteId(uuid);
      } catch (err) {
        setError(err.message);
      } finally {
        setCargando(false);
      }
    },
    [esAdmin]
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
    if (!esAdmin || !cliente) return;

    const n = operacion === "stamp"
      ? Number(cantidad)
      : 1;

    if (
      !Number.isInteger(n) ||
      n < 1 ||
      n > 50
    ) {
      setError("La cantidad debe ser de 1 a 50.");
      return;
    }

    const descripcion = operacion === "stamp"
      ? `agregar ${n} sello(s)`
      : operacion === "reward"
        ? "canjear una recompensa"
        : "registrar el regalo de cumpleaños";

    if (!window.confirm(
      `¿Confirmas ${descripcion} para ${cliente.full_name}?`
    )) {
      return;
    }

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

      const { data, error: lookupError } =
        await supabase.rpc(
          "admin_customer_lookup",
          { p_customer_id: cliente.customer_id }
        );

      if (lookupError) {
        setMensaje(
          "Operación registrada. Actualiza la consulta para ver el saldo."
        );
      } else if (data?.length) {
        setCliente(data[0]);
        setMensaje("¡Operación registrada correctamente!");
      }

      if (usuario?.id === cliente.customer_id) {
        await cargarTarjeta(usuario);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  const mesCumple = Number(
    perfil?.birthday?.slice(5, 7)
  );

  const cumpleDisponible =
    mesCumple === new Date().getMonth() + 1 &&
    wallet?.birthday_redeemed_year !==
      new Date().getFullYear();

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
        borderBottom: `5px solid ${amarillo}`
      }}>
        <img
          src="/logo.png"
          alt="La Botanería"
          style={{
            display: "block",
            width: "100%",
            maxWidth: 290,
            height: "auto",
            margin: "0 auto"
          }}
        />

        <p style={{
          fontWeight: 800,
          color: rojo,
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
          background: rojo,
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
              color: rojo,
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
              <h2 style={{ color: rojo }}>
                👋 ¡Bienvenido!
              </h2>

              <div style={{
                display: "flex",
                gap: 10
              }}>
                <button
                  style={{
                    ...boton,
                    background: modo === "entrar"
                      ? rojo : "#F5E9DD",
                    color: modo === "entrar"
                      ? "white" : rojo,
                    fontSize: 14
                  }}
                  onClick={() => cambiarModo("entrar")}
                >
                  Ya tengo cuenta
                </button>

                <button
                  style={{
                    ...boton,
                    background: modo === "registro"
                      ? rojo : "#F5E9DD",
                    color: modo === "registro"
                      ? "white" : rojo,
                    fontSize: 14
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
                  placeholder="ejemplo@correo.com"
                  onChange={e => setCorreo(e.target.value)}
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

                <button
                  style={boton}
                  disabled={cargando}
                >
                  {cargando
                    ? "Enviando..."
                    : "Enviarme código"}
                </button>
              </form>
            </>
          ) : !usuario && esperandoCodigo ? (
            <form onSubmit={verificarCodigo}>
              <h2 style={{ color: rojo }}>
                Verifica tu correo
              </h2>

              <p>
                Enviamos el código a {correo}
              </p>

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
                  setCodigo(
                    e.target.value.replace(/\D/g, "")
                  )
                }
                required
              />

              <button
                style={boton}
                disabled={cargando}
              >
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
              <h2 style={{ color: rojo }}>
                ¡Hola, {perfil?.first_name || "cliente"}!
              </h2>

              <p>Tu sesión está iniciada.</p>

              {esAdmin && (
                <p style={{
                  color: rojo,
                  fontWeight: 800
                }}>
                  🔐 Cuenta administradora
                </p>
              )}

              <button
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
              <div style={{ fontSize: 32 }}>
                🏆
              </div>

              <h2 style={{ color: rojo }}>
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
                  {Array.from(
                    { length: 10 },
                    (_, i) => (
                      <div
                        key={i}
                        style={{
                          aspectRatio: "1",
                          minWidth: 0,
                          borderRadius: "50%",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "center",
                          background: i < sellos
                            ? amarillo : "#FFF3D6",
                          border: `2px solid ${
                            i < sellos
                              ? rojo : "#E9D7AF"
                          }`,
                          color: rojo,
                          fontWeight: 900
                        }}
                      >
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
                    )
                  )}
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
                    background: rojo
                  }} />
                </div>

                <p style={{
         
