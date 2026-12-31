
import React, { useEffect, useState } from "react";
import { QRCodeSVG } from "qrcode.react";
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

const campo = {
  boxSizing: "border-box",
  width: "100%",
  padding: 14,
  borderRadius: 12,
  border: "1px solid #E5D9CD",
  fontSize: 16,
  marginTop: 8,
  marginBottom: 14,
  background: "#FFFDF9"
};

export default function App() {
  const [modo, setModo] = useState("entrar");
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [cumple, setCumple] = useState("");
  const [codigo, setCodigo] = useState("");
  const [esperandoCodigo, setEsperandoCodigo] = useState(false);
  const [usuario, setUsuario] = useState(null);
  const [perfil, setPerfil] = useState(null);
  const [wallet, setWallet] = useState(null);
  const [cargando, setCargando] = useState(false);
  const [iniciando, setIniciando] = useState(true);
  const [mensaje, setMensaje] = useState("");
  const [error, setError] = useState("");

  const [clienteId, setClienteId] = useState("");
  const [cantidad, setCantidad] = useState(1);

  useEffect(() => {
    if (!supabase) {
      setError("Falta conectar Supabase.");
      setIniciando(false);
      return;
    }

    let activo = true;

    const { data: auth } = supabase.auth.onAuthStateChange(
      (_evento, sesion) => {
        if (activo) setUsuario(sesion?.user || null);
      }
    );

    supabase.auth.getSession().then(({ data }) => {
      if (activo) {
        setUsuario(data.session?.user || null);
        setIniciando(false);
      }
    }).catch(() => {
      if (activo) setIniciando(false);
    });

    return () => {
      activo = false;
      auth.subscription.unsubscribe();
    };
  }, []);

  async function cargarTarjeta(user) {
    if (!user || !supabase) return;

    const [p, w] = await Promise.all([
      supabase.from("profiles")
        .select("first_name,last_name,birthday,is_admin")
        .eq("id", user.id)
        .single(),

      supabase.from("wallets")
        .select("stamps,rewards,birthday_redeemed_year")
        .eq("user_id", user.id)
        .single()
    ]);

    if (p.error) throw p.error;
    if (w.error) throw w.error;

    setPerfil(p.data);
    setWallet(w.data);
  }

  useEffect(() => {
    if (!usuario) {
      setPerfil(null);
      setWallet(null);
      return;
    }

    setCorreo(usuario.email || "");

    cargarTarjeta(usuario).catch(err => {
      setError(
        "No se pudo cargar la tarjeta: " + err.message
      );
    });
  }, [usuario?.id]);

  async function enviarCodigo(e) {
    e.preventDefault();
    setError("");
    setMensaje("");

    if (!supabase) return;

    setCargando(true);

    try {
      const email = correo.trim().toLowerCase();

      if (
        modo === "registro" &&
        (!nombre.trim() || !apellido.trim() || !cumple)
      ) {
        throw new Error("Completa todos los campos.");
      }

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
      setMensaje("Revisa tu correo para obtener el código.");
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  async function verificar(e) {
    e.preventDefault();
    setError("");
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

  async function salir() {
    const { error: err } = await supabase.auth.signOut();

    if (err) {
      setError(err.message);
      return;
    }

    setUsuario(null);
    setModo("entrar");
    setEsperandoCodigo(false);
    setCodigo("");
    setCorreo("");
    setMensaje("");
    setError("");
  }

  async function agregarSellos() {
    const n = Number(cantidad);

    if (!Number.isInteger(n) || n < 1 || n > 50) {
      setError("Indica entre 1 y 50 platos grandes.");
      return;
    }

    if (!window.confirm(
      `¿Confirmas agregar ${n} sello(s) a este cliente?`
    )) return;

    setCargando(true);
    setError("");

    try {
      const { error: err } = await supabase.rpc(
        "admin_apply",
        {
          customer_id: clienteId.trim(),
          operation: "stamp",
          quantity: n
        }
      );

      if (err) throw err;

      setMensaje("¡Sellos agregados correctamente!");

      if (clienteId.trim() === usuario.id) {
        await cargarTarjeta(usuario);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setCargando(false);
    }
  }

  const esAdmin = perfil?.is_admin === true;
  const sellos = wallet?.stamps ?? 0;
  const recompensas = wallet?.rewards ?? 0;

  const mesActual = new Date().getMonth() + 1;
  const mesCumple = Number(
    perfil?.birthday?.slice(5, 7)
  );

  const cumpleDisponible =
    mesActual === mesCumple &&
    wallet?.birthday_redeemed_year !==
      new Date().getFullYear();

  return (
    <main style={{
      minHeight: "100vh",
      background: "#FFF8EB",
      fontFamily: "Arial, sans-serif",
      color: "#292018",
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
          color: rojo,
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
          background: rojo,
          color: "white",
          padding: 24,
          borderRadius: 22,
          textAlign: "center",
          marginBottom: 20
        }}>
          <div style={{ fontSize: 36 }}>🔥🍗🔥</div>
          <h2>¡Come, disfruta y gana!</h2>
          <p>
            Compra 10 platos grandes y
            el 11.º va por nuestra cuenta.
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
                ¡Bienvenido!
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
                  onClick={() => setModo("entrar")}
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
                  onClick={() => setModo("registro")}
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

                <button style={boton} disabled={cargando}>
                  {cargando
                    ? "Enviando..."
                    : "Enviarme código"}
                </button>
              </form>
            </>
          ) : !usuario && esperandoCodigo ? (
            <form onSubmit={verificar}>
              <h2 style={{ color: rojo }}>
                Verifica tu correo
              </h2>

              <p>Enviamos el código a {correo}</p>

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

              <button style={boton} disabled={cargando}>
                Verificar código
              </button>

              <button
                type="button"
                style={{
                  ...boton,
                  background: "#F5E9DD",
                  color: rojo
                }}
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
                <p style={{ color: rojo, fontWeight: 800 }}>
                  🔐 Cuenta administradora
                </p>
              )}

              <button
                style={{
                  ...boton,
                  background: "#F5E9DD",
                  color: rojo
                }}
                onClick={salir}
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
              <h2 style={{ color: rojo }}>
                Mi tarjeta de lealtad
              </h2>
            </div>

            {wallet ? (
              <>
                <div style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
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
                        ? amarillo : "#FFF3D6",
                      border: `2px solid ${
                        i < sellos ? rojo : "#E9D7AF"
                      }`,
                      color: rojo,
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
                    background: rojo
                  }} />
                </div>

                <p style={{
                  textAlign: "center",
                  color: rojo,
                  fontWeight: 800
                }}>
                  {sellos} de 10 sellos
                </p>

                <p style={{ textAlign: "center" }}>
                  Premios disponibles: {recompensas}
                </p>

                <div style={{
                  textAlign: "center",
                  padding: 20,
                  background: "#FFF8EB",
                  borderRadius: 16
                }}>
                  <QRCodeSVG
                    value={usuario.id}
                    size={175}
                  />
                  <p>Mi código QR</p>
                  <small>Muéstralo al pagar.</small>
                </div>

                <button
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
                No se pudo cargar la tarjeta.
                Revisa el mensaje de error.
              </p>
            )}
          </section>
        )}

        {usuario && esAdmin && (
          <section style={tarjeta}>
            <h2 style={{ color: rojo }}>
              🔐 Panel de administrador
            </h2>

            <p>
              Ingresa el identificador del cliente
              para acreditar sus platos grandes.
            </p>

            <label>ID del cliente</label>
            <input
              style={campo}
              placeholder="UUID del cliente"
              value={clienteId}
              onChange={e => setClienteId(e.target.value)}
            />

            <label>Platos grandes comprados</label>
            <input
              type="number"
              min="1"
              max="50"
              style={campo}
              value={cantidad}
              onChange={e => setCantidad(e.target.value)}
            />

            <button
              style={boton}
              disabled={cargando || !clienteId.trim()}
              onClick={agregarSellos}
            >
              Agregar sellos
            </button>

            <p style={{ fontSize: 12, color: "#777" }}>
              El lector de cámara y los canjes
              se integrarán después.
            </p>
          </section>
        )}

        <section style={{
          ...tarjeta,
          background: "#FFF0B3",
          textAlign: "center",
          border: `2px solid ${amarillo}`
        }}>
          <div style={{ fontSize: 42 }}>🎂</div>

          <h2 style={{ color: rojo }}>
            ¡Tu cumpleaños sabe mejor!
          </h2>

          <h1 style={{ color: rojo }}>
            7 BONELESS
          </h1>

          <p style={{ fontWeight: 700 }}>
            ¡De regalo por tu cumpleaños!
          </p>

          <p>
            En la compra de cualquier plato mediano.
            Válido una vez durante tu mes de cumpleaños.
          </p>

          {usuario && cumpleDisponible && (
            <p style={{ fontWeight: 800, color: rojo }}>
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
              height: "auto",
              margin: "0 auto 12px"
            }}
          />

          <p style={{
            fontSize: 12,
            color: rojo
          }}>
            Club de Recompensas
          </p>
        </footer>
      </div>
    </main>
  );
}
