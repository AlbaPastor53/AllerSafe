// Inicializa el replica set local `rs0`. Ejecutar una sola vez:
//   mongosh --quiet --file backend/scripts/init-replica-set.js
// Si ya estaba inicializado, muestra el estado actual en lugar de fallar.
const config = {
  _id: "rs0",
  members: [{ _id: 0, host: "127.0.0.1:27017" }]
};

try {
  printjson(rs.initiate(config));
} catch (error) {
  print("No se pudo iniciar; estado actual del replica set:");
  printjson(rs.status());
}
