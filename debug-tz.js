// debug-tz.js  →  node debug-tz.js
const BASE_URL = "http://localhost:8080"; // el mismo puerto de tu backend
const TOKEN = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpZCI6NDcsInJvbCI6IkFETUlOX1ZFTlRBUyIsImlhdCI6MTc5NDg2ODc0OCwiZXhwIjoxNzk0ODcyMzQ4fQ.0z9Z9As5U9t7QcJn-0VUJlv84_kTy1cQj0ZzYxyUce8";

async function llamar(ruta) {
  const res = await fetch(BASE_URL + ruta, {
    headers: { Authorization: `Bearer ${TOKEN}` },
  });
  const texto = await res.text();
  let data;
  try { data = JSON.parse(texto); } catch { data = texto; }
  console.log(`\n=== ${ruta} → HTTP ${res.status}`);
  console.log(data);
}

(async () => {
  await llamar("/api/compras/debug-tz");
  await llamar("/api/compras/debug-fechas");
})();