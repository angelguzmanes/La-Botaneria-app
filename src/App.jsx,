
import React, { useState } from 'react';

export default function App() {
  const [nombre, setNombre] = useState('');
  const [sellos, setSellos] = useState(0);
  const [cumple, setCumple] = useState('');

  return (
    <main style={{
      fontFamily: 'Arial, sans-serif',
      background: '#f7f2e8',
      minHeight: '100vh',
      padding: 20,
      color: '#263b2c'
    }}>
      <section style={{
        maxWidth: 450,
        margin: 'auto',
        textAlign: 'center'
      }}>
        <h1>🌿 La Botanería</h1>
        <p>Programa de clientes frecuentes</p>

        <h2>Registro de cliente</h2>

        <input
          placeholder="Nombre completo"
          value={nombre}
          onChange={e => setNombre(e.target.value)}
          style={{ padding: 12, width: '90%' }}
        />

        <p>Fecha de cumpleaños</p>
        <input
          type="date"
          value={cumple}
          onChange={e => setCumple(e.target.value)}
        />

        <h2>Tu tarjeta de sellos</h2>
        <p>Cliente: {nombre || 'Invitado'}</p>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(5, 1fr)',
          gap: 10
        }}>
          {Array.from({ length: 10 }, (_, i) => (
            <div key={i} style={{
              borderRadius: '50%',
              background: i < sellos ? '#43834e' : '#ddd',
              padding: '15px 0',
              color: i < sellos ? 'white' : '#333'
            }}>
              {i + 1}
            </div>
          ))}
        </div>

        <p>{sellos} de 10 sellos</p>

        <button
          onClick={() => setSellos(s => Math.min(s + 1, 10))}
        >
          Agregar sello (prueba)
        </button>

        <button
          onClick={() => setSellos(0)}
          style={{ margin: 10 }}
        >
          Reiniciar prueba
        </button>

        <h2>🎂 Regalo de cumpleaños</h2>
        <p>¡Disfruta 7 boneless de regalo!</p>
        <p>Promoción sujeta a validación.</p>

        <p>🌿 Gracias por visitar La Botanería</p>
      </section>
    </main>
  );
}
