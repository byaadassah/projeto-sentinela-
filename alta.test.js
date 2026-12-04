const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const diretorioTemporario = fs.mkdtempSync(path.join(os.tmpdir(), "hospital-alta-test-"));
process.env.HOSPITAL_DB_FILE = path.join(diretorioTemporario, "db.json");

const { app } = require("./server");
const apiApp = require("./api/index");

test("registra alta sem prescrição para casa e mantém a confirmação disponível", async t => {
  const servidor = app.listen(0);
  const servidorApi = apiApp.listen(0);
  const inicializacoes = [servidor, servidorApi].map(instancia =>
    new Promise(resolve => instancia.once("listening", resolve))
  );
  t.after(async () => {
    await Promise.all([servidor, servidorApi].map(instancia =>
      new Promise((resolve, reject) => {
        instancia.close(erro => erro ? reject(erro) : resolve());
      })
    ));
    fs.rmSync(diretorioTemporario, { recursive: true, force: true });
  });
  await Promise.all(inicializacoes);

  const baseUrl = `http://127.0.0.1:${servidor.address().port}`;
  const baseUrlApi = `http://127.0.0.1:${servidorApi.address().port}`;
  const requisitar = async (rota, opcoes) => {
    const resposta = await fetch(`${baseUrl}${rota}`, opcoes);
    return { resposta, dados: await resposta.json() };
  };
  const requisitarApi = async (rota, opcoes) => {
    const resposta = await fetch(`${baseUrlApi}${rota}`, opcoes);
    return { resposta, dados: await resposta.json() };
  };
  const corpoJSON = dados => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados)
  });

  const cadastro = await requisitar("/estoque", corpoJSON({
    nome: "Medicamento de teste para alta",
    quantidade: 1,
    unidade: "comprimidos",
    categoria: "Geral"
  }));
  assert.equal(cadastro.resposta.status, 201);

  const consulta = await requisitar("/consulta", corpoJSON({
    paciente: "Paciente de teste",
    medicamentoId: cadastro.dados.id
  }));
  assert.equal(consulta.resposta.status, 201);

  const registro = await requisitarApi("/alta", corpoJSON({
    consultaId: consulta.dados.id,
    medicacoesCasa: "",
    orientacoes: ""
  }));
  assert.equal(registro.resposta.status, 201);
  assert.equal(registro.dados.paciente, "Paciente de teste");
  assert.equal(registro.dados.medicacoesCasa, "Nenhuma medicação prescrita.");

  const altas = await requisitar("/altas");
  assert.equal(altas.dados.length, 1);
  assert.equal(altas.dados[0].consultaId, consulta.dados.id);

  const altasApi = await requisitarApi("/altas");
  assert.equal(altasApi.dados.length, 1);
});
