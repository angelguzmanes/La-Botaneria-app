
import React, { useState } from "react";

export default function App() {
  const [nombre, setNombre] = useState("");
  const [apellido, setApellido] = useState("");
  const [correo, setCorreo] = useState("");
  const [cumple, setCumple] = useState("");
  const [sellos, setSellos] = useState(0);
  const [registrado, setRegistrado] = useState(false);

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
    padding: 16,
    border: "none",
    borderRadius: 14,
    background: rojo,
    color: "white",
    fontSize: 16,
    fontWeight: 800,
    cursor: "pointer"
  };

  const campo = {
    boxSizing: "border-box",
    width: "100%",
    padding: 15,
    borderRadius: 12,
    border: "1px solid #E5D9CD",
    fontSize: 16,
    marginTop: 8,
    background: "#FFFDF9",
    color: "#292018"
  };

  function registrar(e) {
    e.preventDefault();

    if (
      !nombre.trim() ||
      !apellido.trim() ||
      !correo.trim() ||
      !cumple
    ) {
      alert("Completa todos los campos.");
      return;
    }

    setRegistrado(true);
  }

  return (
    <main
      style={{
        minHeight: "100vh",
        background: "#FFF8EB",
        color: "#292018",
        fontFamily: "Arial, sans-serif",
        paddingBottom: 40
      }}
    >
      <header
        style={{
          background: "white",
          padding: "28px 20px",
          textAlign: "center",
          borderBottom: `5px solid ${amarillo}`
        }}
      >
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

        <p
          style={{
            fontWeight: 800,
            color: rojo,
            letterSpacing: 1,
            marginBottom: 0
          }}
        >
          CLUB DE RECOMPENSAS
        </p>
      </header>

      <div
        style={{
          maxWidth: 480,
          margin: "auto",
          padding: 18
        }}
      >
        <section
          style={{
            background: rojo,
            color: "white",
            padding: 24,
            borderRadius: 22,
            marginBottom: 20,
            textAlign: "center"
          }}
        >
          <div style={{ fontSize: 36 }}>
            🔥🍗🔥
          </div>

          <h2 style={{ marginBottom: 8 }}>
            ¡Come, disfruta y gana!
          </h2>

          <p style={{ lineHeight: 1.5 }}>
            Cada visita te acerca a tu próxima recompensa.
          </p>
        </section>

        <section style={tarjeta}>
          <h2
            style={{
              color: rojo,
              marginTop: 0
            }}
          >
            👋 ¡Bienvenido!
          </h2>

          <p>
            Regístrate y comienza a acumular recompensas.
          </p>

          {!registrado ? (
            <form onSubmit={registrar}>
              <div style={{ marginBottom: 16 }}>
                <label>
                  Nombre
                  <input
                    type="text"
                    style={campo}
                    placeholder="Escribe tu nombre"
                    value={nombre}
                    onChange={(e) =>
                      setNombre(e.target.value)
                    }
                    required
                  />
                </label>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label>
                  Apellido
                  <input
                    type="text"
                    style={campo}
                    placeholder="Escribe tu apellido"
                    value={apellido}
                    onChange={(e) =>
                      setApellido(e.target.value)
                    }
                    required
                  />
                </label>
              </div>

              <div style={{ marginBottom: 16 }}>
                <label>
                  Correo electrónico
                  <input
                    type="email"
                    style={campo}
                    placeholder="ejemplo@correo.com"
                    value={correo}
                    onChange={(e) =>
                      setCorreo(e.target.value)
                    }
                    required
                  />
                </label>
              </div>

              <div style={{ marginBottom: 20 }}>
                <label>
                  Fecha de cumpleaños
                  <input
                    type="date"
                    style={campo}
                    value={cumple}
                    onChange={(e) =>
                      setCumple(e.target.value)
                    }
                    required
                  />
                </label>
              </div>

              <button type="submit" style={boton}>
                Crear mi tarjeta
              </button>

              <p
                style={{
                  fontSize: 12,
                  color: "#777",
                  textAlign: "center"
                }}
              >
                Versión de demostración.
                Los datos todavía no se guardan.
              </p>
            </form>
          ) : (
            <div style={{ textAlign: "center" }}>
              <div style={{ fontSize: 40 }}>
                🎉
              </div>

              <h3 style={{ color: rojo }}>
                ¡Bienvenido, {nombre}!
              </h3>

              <p>
                Tu tarjeta de demostración está lista.
              </p>

              <p
                style={{
                  fontSize: 13,
                  color: "#666"
                }}
              >
                {correo}
              </p>

              <button
                style={boton}
                onClick={() => setRegistrado(false)}
              >
                Editar mis datos
              </button>
            </div>
          )}
        </section>

        <section style={tarjeta}>
          <div style={{ textAlign: "center" }}>
            <div style={{ fontSize: 32 }}>
              🏆
            </div>

            <h2
              style={{
                color: rojo,
                marginBottom: 6
              }}
            >
              Mi tarjeta de lealtad
            </h2>

            <p>
              {registrado
                ? `¡Vamos, ${nombre.trim()}!`
                : "¡Tus recompensas te esperan!"}
            </p>
          </div>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(5, minmax(0, 1fr))",
              gap: 10,
              margin: "25px 0"
            }}
          >
            {Array.from({ length: 10 }, (_, i) => {
              const ganado = i < sellos;

              return (
                <div
                  key={i}
                  style={{
                    aspectRatio: "1",
                    minWidth: 0,
                    borderRadius: "50%",
                    display: "flex",
                    justifyContent: "center",
                    alignItems: "center",
                    overflow: "hidden",
                    background: ganado
                      ? amarillo
                      : "#FFF3D6",
                    border: `2px solid ${
                      ganado ? rojo : "#E9D7AF"
                    }`,
                    color: rojo,
                    fontSize: 20,
                    fontWeight: 900
                  }}
                >
                  {ganado ? (
                    <img
                      src="/pulpo-sello.png"
                      alt="Sello de pulpo ganado"
                      style={{
                        display: "block",
                        width: "76%",
                        height: "76%",
                        objectFit: "contain"
                      }}
                    />
                  ) : (
                    i + 1
                  )}
                </div>
              );
            })}
          </div>

          <div
            style={{
              background: "#F3E9DA",
              height: 12,
              borderRadius: 20,
              overflow: "hidden"
            }}
          >
            <div
              style={{
                width: `${sellos * 10}%`,
                height: "100%",
                background: rojo,
                transition: "width .3s"
              }}
            />
          </div>

          <p
            style={{
              textAlign: "center",
              fontWeight: 800,
              color: rojo
            }}
          >
            {sellos} de 10 sellos
          </p>

          {sellos === 10 && (
            <p
              style={{
                background: "#FFF0B3",
                padding: 14,
                borderRadius: 12,
                textAlign: "center",
                fontWeight: 800
              }}
            >
              🎉 ¡Completaste tu tarjeta!
            </p>
          )}

          <button
            style={boton}
            onClick={() =>
              setSellos((s) => Math.min(10, s + 1))
            }
          >
            + Agregar sello de prueba
          </button>

          <button
            onClick={() => setSellos(0)}
            style={{
              ...boton,
              background: "#F5E9DD",
              color: rojo,
              marginTop: 10
            }}
          >
            Reiniciar demostración
          </button>
        </section>

        <section
          style={{
            ...tarjeta,
            background: "#FFF0B3",
            textAlign: "center",
            border: `2px solid ${amarillo}`
          }}
        >
          <div style={{ fontSize: 42 }}>
            🎂
          </div>

          <h2 style={{ color: rojo }}>
            ¡Tu cumpleaños sabe mejor!
          </h2>

          <div
            style={{
              fontSize: 36,
              fontWeight: 900,
              color: rojo
            }}
          >
            7 BONELESS
          </div>

          <p style={{ fontWeight: 700 }}>
            ¡De regalo por tu cumpleaños!
          </p>

          <p style={{ fontSize: 13 }}>
            Promoción sujeta a validación
            y condiciones del establecimiento.
          </p>
        </section>

        <footer
          style={{
            textAlign: "center",
            padding: "24px 10px"
          }}
        >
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

          <p
            style={{
              fontSize: 12,
              color: rojo,
              margin: 0
            }}
          >
            Club de Recompensas
          </p>
        </footer>
      </div>
    </main>
  );
}
