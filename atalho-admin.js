document.addEventListener("keydown", event => {
  if (!event.ctrlKey || event.altKey || event.metaKey || event.key.toLowerCase() !== "a") {
    return;
  }

  const origem = event.target instanceof Element ? event.target : null;
  if (
    (origem && (origem.isContentEditable || origem.closest("input, textarea, select, [contenteditable='true']"))) ||
    window.location.pathname.toLowerCase().endsWith("/admin.html")
  ) {
    return;
  }

  const usuario = JSON.parse(localStorage.getItem("hospital_user") || "null");
  const destino = usuario && usuario.tipo === "almoxarifado"
    ? "almoxarifado.html"
    : "admin.html";

  if (window.location.pathname.toLowerCase().endsWith(`/${destino}`)) {
    return;
  }

  event.preventDefault();
  window.location.href = destino;
});
