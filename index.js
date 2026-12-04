const express = require("express");
const fs = require("fs");
const path = require("path");
const cors = require("cors");

const app = express();

app.use(express.json());
app.use(cors());

app.use(express.static(path.join(__dirname, "../frontend")));

const DB_FILE = process.env.HOSPITAL_DB_FILE || path.join(__dirname, "../db.json");

function readDB() {
  if (!fs.existsSync(DB_FILE)) {
    return {
      usuarios: [],
      pacientes: [],
      triagens: [],
      consultas: [],
      altas: [],
      estoque: [],
      historico_estoque: []
    };
  }

  const db = JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
  return {
    usuarios: Array.isArray(db.usuarios) ? db.usuarios : [],
    pacientes: Array.isArray(db.pacientes) ? db.pacientes : [],
    triagens: Array.isArray(db.triagens) ? db.triagens : [],
    consultas: Array.isArray(db.consultas) ? db.consultas : [],
    altas: Array.isArray(db.altas) ? db.altas : [],
    estoque: Array.isArray(db.estoque) ? db.estoque : [],
    historico_estoque: Array.isArray(db.historico_estoque) ? db.historico_estoque : [],
    historico: Array.isArray(db.historico) ? db.historico : [],
    chamada: db.chamada || null
  };
}

function writeDB(data) {
  fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

// LOGIN
app.post("/login", (req, res) => {
  const db = readDB();

  const user = db.usuarios.find(u =>
    u.usuario === req.body.usuario &&
    u.senha === req.body.senha
  );

  if (!user) {
    return res.status(401).json({
      erro: "Login inválido"
    });
  }

  res.json(user);
});

app.get("/usuarios", (req, res) => {
  const db = readDB();
  res.json(db.usuarios.map(({ usuario, tipo }) => ({ usuario, tipo })));
});

app.post("/usuarios", (req, res) => {
  const { usuario, senha, tipo } = req.body || {};
  const tiposValidos = ["atendimento", "triagem", "medico", "almoxarifado"];

  if (
    typeof usuario !== "string" ||
    typeof senha !== "string" ||
    !usuario.trim() ||
    !senha ||
    !tiposValidos.includes(tipo)
  ) {
    return res.status(400).json({ erro: "Preencha usuário, senha e tipo válidos." });
  }

  const db = readDB();
  if (db.usuarios.some(user =>
    typeof user.usuario === "string" &&
    user.usuario.toLowerCase() === usuario.trim().toLowerCase()
  )) {
    return res.status(409).json({ erro: "Este usuário já está cadastrado." });
  }

  const novoUsuario = { usuario: usuario.trim(), senha, tipo };
  db.usuarios.push(novoUsuario);
  writeDB(db);
  res.status(201).json({ usuario: novoUsuario.usuario, tipo: novoUsuario.tipo });
});

// ATENDIMENTO
app.post("/atendimento", (req, res) => {
  const db = readDB();
  const { nome, cpf, tipo } = req.body || {};

  if (typeof nome !== "string" || !nome.trim() || typeof cpf !== "string" || !cpf || !tipo) {
    return res.status(400).json({ erro: "Informe nome, CPF e tipo de atendimento." });
  }
  if (!["Convenio", "Particular"].includes(tipo) || !/^\d{11}$/.test(cpf)) {
    return res.status(400).json({ erro: "Informe um CPF com 11 dígitos e um tipo de atendimento válido." });
  }

  const paciente = {
    id: Date.now(),
    nome: nome.trim(),
    cpf,
    tipo,
    status: "triagem",
    createdAt: new Date()
  };

  db.pacientes.push(paciente);
  writeDB(db);

  res.json(paciente);
});

// TRIAGEM
app.post("/triagem", (req, res) => {
  const db = readDB();
  const { nome, sintoma, temperatura, alergia, observacao, risco: riscoInformado } = req.body || {};

  if (typeof nome !== "string" || !nome.trim() || typeof sintoma !== "string" || !sintoma) {
    return res.status(400).json({ erro: "Informe o nome e o sintoma do paciente." });
  }
  if (
    temperatura !== null &&
    temperatura !== undefined &&
    (typeof temperatura !== "number" || !Number.isFinite(temperatura) || temperatura < 25 || temperatura > 45)
  ) {
    return res.status(400).json({ erro: "Informe uma temperatura válida entre 25 e 45 °C." });
  }

  let risco = riscoInformado;

  if (temperatura >= 39) {
    risco = "vermelho";
  } else if (temperatura >= 38) {
    risco = "amarelo";
  } else if (!risco) {
    risco = "verde";
  }
  if (!["verde", "amarelo", "vermelho"].includes(risco)) {
    risco = "verde";
  }

  const triagem = {
    id: Date.now(),
    nome: nome.trim(),
    sintoma,
    temperatura,
    alergia,
    observacao,
    risco,
    status: "aguardando_medico",
    createdAt: new Date()
  };

  db.triagens.push(triagem);
  db.chamada = {
    id: triagem.id,
    paciente: triagem.nome,
    localTipo: "Sala",
    localNumero: "02 - Médico",
    createdAt: triagem.createdAt
  };
  db.historico = Array.isArray(db.historico) ? db.historico : [];
  db.historico.unshift({
    id: triagem.id,
    paciente: triagem.nome,
    localTipo: "Sala",
    localNumero: "02 - Médico",
    createdAt: triagem.createdAt
  });
  db.historico = db.historico.slice(0, 10);
  writeDB(db);

  res.json(triagem);
});

// LISTAR TRIAGENS
app.get("/triagens", (req, res) => {
  const db = readDB();
  res.json(db.triagens);
});

// ESTOQUE DE MEDICAMENTOS
app.get("/estoque", (req, res) => {
  const db = readDB();
  res.json(db.estoque);
});

app.post("/estoque", (req, res) => {
  const { nome, quantidade, unidade, categoria } = req.body || {};
  const nomeTratado = typeof nome === "string" ? nome.trim() : "";
  const qtd = Number(quantidade);

  if (!nomeTratado || !Number.isSafeInteger(qtd) || qtd < 1) {
    return res.status(400).json({ erro: "Informe o medicamento e uma quantidade inteira maior que zero." });
  }
  if (typeof unidade !== "string" || !unidade.trim() ||
      typeof categoria !== "string" || !categoria.trim()) {
    return res.status(400).json({ erro: "Informe a unidade e a categoria do medicamento." });
  }

  const db = readDB();
  if (db.estoque.some(item =>
    typeof item.nome === "string" && item.nome.trim().toLowerCase() === nomeTratado.toLowerCase()
  )) {
    return res.status(409).json({ erro: "Este medicamento já está cadastrado. Use a opção de reposição." });
  }

  const medicamento = {
    id: Date.now().toString(),
    nome: nomeTratado,
    quantidade: qtd,
    unidade: unidade.trim(),
    categoria: categoria.trim(),
    createdAt: new Date().toISOString()
  };
  db.estoque.push(medicamento);
  db.historico_estoque.unshift({
    id: `${medicamento.id}-entrada`,
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    quantidade: qtd,
    observacao: "Cadastro inicial",
    createdAt: medicamento.createdAt
  });
  writeDB(db);
  res.status(201).json(medicamento);
});

app.post("/estoque/:id/ajustes", (req, res) => {
  const quantidade = Number(req.body?.quantidade);
  const observacao = typeof req.body?.observacao === "string"
    ? req.body.observacao.trim()
    : "";

  if (!Number.isSafeInteger(quantidade) || quantidade === 0) {
    return res.status(400).json({ erro: "Informe uma quantidade inteira diferente de zero." });
  }

  const db = readDB();
  const medicamento = db.estoque.find(item => String(item.id) === req.params.id);
  if (!medicamento) {
    return res.status(404).json({ erro: "Medicamento não encontrado." });
  }
  if (medicamento.quantidade + quantidade < 0) {
    return res.status(400).json({ erro: "A retirada não pode deixar o estoque abaixo de zero." });
  }

  medicamento.quantidade += quantidade;
  db.historico_estoque.unshift({
    id: Date.now().toString(),
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    quantidade,
    observacao,
    createdAt: new Date().toISOString()
  });
  writeDB(db);
  res.json(medicamento);
});

app.get("/estoque/historico", (req, res) => {
  const db = readDB();
  res.json(db.historico_estoque.slice(0, 30));
});

app.get("/lista-medicacoes", (req, res) => {
  const db = readDB();
  res.json(db.estoque
    .filter(item => Number.isSafeInteger(item.quantidade) && item.quantidade > 0)
    .map(({ id, nome, quantidade, unidade }) => ({ id, nome, quantidade, unidade })));
});

// CONSULTA
app.post("/consulta", (req, res) => {
  const db = readDB();
  const { paciente, diagnostico, medicamentoId, obs } = req.body || {};

  if (typeof paciente !== "string" || !paciente.trim()) {
    return res.status(400).json({ erro: "Informe o paciente." });
  }
  const medicamento = db.estoque.find(item => String(item.id) === String(medicamentoId));
  if (!medicamento || !Number.isSafeInteger(medicamento.quantidade)) {
    return res.status(400).json({ erro: "Selecione uma medicação cadastrada no estoque." });
  }
  if (medicamento.quantidade < 1) {
    return res.status(409).json({ erro: "Esta medicação está esgotada. Atualize a lista antes de continuar." });
  }

  medicamento.quantidade -= 1;
  const agora = new Date().toISOString();
  const consulta = {
    id: Date.now(),
    paciente: paciente.trim(),
    diagnostico: diagnostico || "",
    medicacao: medicamento.nome,
    medicamentoId: medicamento.id,
    quantidadeConsumida: 1,
    obs: obs || "",
    createdAt: agora
  };

  db.historico_estoque.unshift({
    id: `${consulta.id}-uso`,
    medicamentoId: medicamento.id,
    nome: medicamento.nome,
    quantidade: -1,
    observacao: `Uso em consulta - ${consulta.paciente}`,
    createdAt: agora
  });
  db.consultas.push(consulta);
  writeDB(db);

  res.json(consulta);
});

// MEDICAÇÕES
app.get("/medicacoes", (req, res) => {
  const db = readDB();
  res.json(db.consultas);
});

// ALTA E PRESCRIÇÕES PARA CASA
app.get("/altas", (req, res) => {
  const db = readDB();
  res.json(db.altas);
});

app.post("/alta", (req, res) => {
  const { consultaId, medicacoesCasa, orientacoes } = req.body || {};
  const db = readDB();

  if (consultaId === undefined || consultaId === null || String(consultaId).trim() === "") {
    return res.status(400).json({ erro: "Selecione a consulta do paciente." });
  }

  const consulta = db.consultas.find(item => String(item.id) === String(consultaId));
  if (!consulta) {
    return res.status(404).json({ erro: "A consulta selecionada não foi encontrada." });
  }

  if (db.altas.some(item => String(item.consultaId) === String(consulta.id))) {
    return res.status(409).json({ erro: "A alta desta consulta já foi registrada." });
  }

  if (medicacoesCasa !== undefined && typeof medicacoesCasa !== "string") {
    return res.status(400).json({ erro: "As medicações para casa devem ser um texto válido." });
  }
  if (orientacoes !== undefined && typeof orientacoes !== "string") {
    return res.status(400).json({ erro: "As orientações devem ser um texto válido." });
  }

  const prescricaoCasa = typeof medicacoesCasa === "string"
    ? medicacoesCasa.trim()
    : "";

  if (prescricaoCasa.length > 5000 || (orientacoes && orientacoes.length > 5000)) {
    return res.status(400).json({ erro: "O texto das prescrições e orientações deve ter até 5.000 caracteres." });
  }

  const alta = {
    id: Date.now(),
    consultaId: consulta.id,
    paciente: consulta.paciente,
    diagnostico: consulta.diagnostico || "",
    medicacaoConsultorio: consulta.medicacao,
    medicacoesCasa: prescricaoCasa || "Nenhuma medicação prescrita.",
    orientacoes: (orientacoes || "").trim(),
    createdAt: new Date()
  };

  db.altas.push(alta);
  const chamada = {
    id: alta.id,
    paciente: alta.paciente,
    localTipo: "Recepção",
    localNumero: "",
    createdAt: alta.createdAt
  };
  db.chamada = chamada;
  db.historico.unshift(chamada);
  db.historico = db.historico.slice(0, 10);
  writeDB(db);
  res.status(201).json(alta);
});

app.get("/tv/chamada", (req, res) => {
  const db = readDB();
  const chamadaSolicitada = req.query.id
    ? db.historico.find(item => String(item.id) === String(req.query.id))
    : null;
  const paraTV = chamada => chamada
    ? {
        id: chamada.id,
        paciente: chamada.paciente,
        localTipo: chamada.localTipo,
        localNumero: chamada.localNumero,
        hora: chamada.hora,
        createdAt: chamada.createdAt
      }
    : null;
  res.json({
    chamada: paraTV(chamadaSolicitada || db.chamada),
    historico: db.historico.map(paraTV)
  });
});

// START
module.exports = app;