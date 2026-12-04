const fs = require("node:fs");
const path = require("node:path");

const requiredFiles = [
  "backend/server.js",
  "frontend/index.html",
  "frontend/admin.html",
  "frontend/almoxarifado.html",
  "frontend/atendimento.html",
  "frontend/medicacoes.html",
  "frontend/medico.html",
  "frontend/triagem.html",
  "frontend/tv.html",
  "frontend/css/style.css",
  "frontend/js/atalho-admin.js",
  "frontend/js/botao-voltar.js"
];

const missingFiles = requiredFiles.filter(file =>
  !fs.existsSync(path.join(__dirname, "..", file))
);

if (missingFiles.length > 0) {
  console.error("Estrutura para deploy incompleta. Arquivos ausentes:");
  missingFiles.forEach(file => console.error(`- ${file}`));
  process.exitCode = 1;
} else {
  console.log("Estrutura do projeto para Render conferida.");
}
