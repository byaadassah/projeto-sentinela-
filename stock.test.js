const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const diretorioTemporario = fs.mkdtempSync(path.join(os.tmpdir(), "hospital-stock-test-"));
process.env.HOSPITAL_DB_FILE = path.join(diretorioTemporario, "db.json");

const { app } = require("./server");

test("consulta baixa estoque e triagem atualiza as informações da TV", async t => {
  const servidor = app.listen(0);
  t.after(async () => {
    await new Promise((resolve, reject) => {
      servidor.close(erro => erro ? reject(erro) : resolve());
    });
    fs.rmSync(diretorioTemporario, { recursive: true, force: true });
  });
  await new Promise(resolve => servidor.once("listening", resolve));

  const baseUrl = `http://127.0.0.1:${servidor.address().port}`;
  const requisitar = async (rota, opcoes) => {
    const resposta = await fetch(`${baseUrl}${rota}`, opcoes);
    return { resposta, dados: await resposta.json() };
  };
  const corpoJSON = dados => ({
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(dados)
  });

  const cadastro = await requisitar("/estoque", corpoJSON({
    nome: "Medicamento de teste",
    quantidade: 1,
    unidade: "comprimidos",
    categoria: "Geral"
  }));
  assert.equal(cadastro.resposta.status, 201);

  const disponiveis = await requisitar("/lista-medicacoes");
  assert.equal(disponiveis.dados[0].quantidade, 1);
  assert.equal(disponiveis.dados[0].id, cadastro.dados.id);

  const consulta = await requisitar("/consulta", corpoJSON({
    paciente: "Paciente de teste",
    medicamentoId: cadastro.dados.id
  }));
  assert.equal(consulta.resposta.status, 201);
  assert.equal(consulta.dados.medicacao, "Medicamento de teste");

  const estoque = await requisitar("/estoque");
  assert.equal(estoque.dados[0].quantidade, 0);

  const indisponiveis = await requisitar("/lista-medicacoes");
  assert.deepEqual(indisponiveis.dados, []);

  const segundaConsulta = await requisitar("/consulta", corpoJSON({
    paciente: "Outro paciente",
    medicamentoId: cadastro.dados.id
  }));
  assert.equal(segundaConsulta.resposta.status, 409);

  const historico = await requisitar("/estoque/historico");
  assert.equal(historico.dados[0].quantidade, -1);

  const triagem = await requisitar("/triagem", corpoJSON({
    nome: "Paciente da TV",
    sintoma: "febre",
    temperatura: 38.5,
    alergia: "Nenhuma",
    observacao: "Acompanhar temperatura"
  }));
  assert.equal(triagem.resposta.status, 201);

  const chamada = await requisitar("/tv/chamada");
  assert.equal(chamada.dados.chamada.paciente, "Paciente da TV");
  assert.equal(chamada.dados.chamada.localTipo, "Sala");
  assert.equal(chamada.dados.chamada.localNumero, "02 - Médico");
  assert.equal("sintoma" in chamada.dados.chamada, false);

  const segundaTriagem = await requisitar("/triagem", corpoJSON({
    nome: "Paciente mais recente",
    sintoma: "tosse",
    temperatura: null
  }));
  assert.equal(segundaTriagem.resposta.status, 201);

  const chamadaMaisRecente = await requisitar("/tv/chamada");
  assert.equal(chamadaMaisRecente.dados.chamada.paciente, "Paciente mais recente");
});
