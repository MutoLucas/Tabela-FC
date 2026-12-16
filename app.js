/* =========================================================
   Tabela FC — CRUD de times, jogos, classificação e mata-mata
   Dados salvos no localStorage do navegador.
   ========================================================= */

const CHAVE_STORAGE = 'tabela-fc-v2';
const CHAVE_ANTIGA = 'campeonato-futsal-v1'; // versão sem categorias
const CATEGORIAS = [
  { id: 'sub13', nome: 'Sub-13' },
  { id: 'sub15', nome: 'Sub-15' },
  { id: 'sub17', nome: 'Sub-17' },
];
const PONTOS = { vitoria: 3, empate: 1, derrota: 0 };
const QTD_CLASSIFICADOS = 4; // G4
const QTD_REBAIXADOS = 2;    // Z2

// dados = tudo que é salvo; estado = times, jogos e mata-mata da categoria aberta
const dados = carregar();
let estado = dados.categorias[dados.categoriaAtual];
let rodadaAtual = 1;

/* ---------------- Persistência ---------------- */
function categoriaVazia() {
  return { times: [], jogos: [], mataMata: null };
}

function lerStorage(chave) {
  try {
    return JSON.parse(localStorage.getItem(chave));
  } catch (e) {
    return null; // ignora dados corrompidos
  }
}

function normalizarCategoria(c) {
  if (!c || !Array.isArray(c.times) || !Array.isArray(c.jogos)) return categoriaVazia();
  return { times: c.times, jogos: c.jogos, mataMata: c.mataMata || null };
}

function carregar() {
  const salvo = lerStorage(CHAVE_STORAGE);
  // Sem dados novos: aproveita o campeonato da versão antiga na primeira categoria
  const origem = (salvo && salvo.categorias) || { [CATEGORIAS[0].id]: lerStorage(CHAVE_ANTIGA) };

  const categorias = {};
  CATEGORIAS.forEach(({ id }) => { categorias[id] = normalizarCategoria(origem[id]); });

  const atual = salvo && categorias[salvo.categoriaAtual] ? salvo.categoriaAtual : CATEGORIAS[0].id;
  return { categoriaAtual: atual, categorias };
}

function salvar() {
  dados.categorias[dados.categoriaAtual] = estado;
  localStorage.setItem(CHAVE_STORAGE, JSON.stringify(dados));
}

/* ---------------- Utilidades ---------------- */
const $ = (sel) => document.querySelector(sel);
const gerarId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

function escapar(texto) {
  return String(texto)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

function buscarTime(id) {
  return estado.times.find((t) => t.id === id);
}

function escudo(time) {
  if (!time) return '';
  return `<span class="escudo" style="background:${escapar(time.cor)}">${escapar(time.sigla)}</span>`;
}

function toast(msg) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.add('visivel');
  clearTimeout(toast._t);
  toast._t = setTimeout(() => el.classList.remove('visivel'), 2200);
}

const jogoFinalizado = (j) => Number.isInteger(j.golsMandante) && Number.isInteger(j.golsVisitante);

/* ---------------- Categorias ---------------- */
const nomeCategoria = () => CATEGORIAS.find((c) => c.id === dados.categoriaAtual).nome;

function renderizarCategorias() {
  $('#categorias').innerHTML = CATEGORIAS.map(({ id, nome }) => {
    const ativa = id === dados.categoriaAtual;
    return `<button class="categoria ${ativa ? 'ativa' : ''}" data-categoria="${id}" aria-pressed="${ativa}">${nome}</button>`;
  }).join('');
  document.querySelectorAll('.nome-categoria').forEach((el) => { el.textContent = nomeCategoria(); });
}

$('#categorias').addEventListener('click', (e) => {
  const botao = e.target.closest('[data-categoria]');
  if (!botao || botao.dataset.categoria === dados.categoriaAtual) return;
  dados.categoriaAtual = botao.dataset.categoria;
  estado = dados.categorias[dados.categoriaAtual];
  rodadaAtual = primeiraRodadaPendente();
  salvar();
  limparFormulario(); // descarta edição de time da categoria anterior
  renderizarTudo();
  $(`[data-categoria="${dados.categoriaAtual}"]`).focus();
});

/* ---------------- Abas ---------------- */
document.querySelectorAll('.aba').forEach((botao) => {
  botao.addEventListener('click', () => {
    document.querySelectorAll('.aba').forEach((b) => b.classList.remove('ativa'));
    document.querySelectorAll('.painel').forEach((p) => p.classList.remove('ativo'));
    botao.classList.add('ativa');
    document.getElementById(botao.dataset.aba).classList.add('ativo');
    renderizarTudo();
  });
});

/* =========================================================
   CRUD DE TIMES
   ========================================================= */
const form = $('#form-time');
const inputId = $('#time-id');
const inputNome = $('#time-nome');
const inputSigla = $('#time-sigla');
const inputCor = $('#time-cor');

inputSigla.addEventListener('input', () => {
  inputSigla.value = inputSigla.value.toUpperCase().replace(/[^A-Z0-9]/g, '');
});

inputNome.addEventListener('input', () => {
  // Sugere a sigla automaticamente ao criar um time novo
  if (!inputId.value && !inputSigla.dataset.editada) {
    inputSigla.value = inputNome.value
      .normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase();
  }
});
inputSigla.addEventListener('keydown', () => { inputSigla.dataset.editada = '1'; });

form.addEventListener('submit', (e) => {
  e.preventDefault();
  const nome = inputNome.value.trim();
  const sigla = inputSigla.value.trim().toUpperCase();
  const cor = inputCor.value;
  const id = inputId.value;

  if (!nome || !sigla) return;

  const nomeDuplicado = estado.times.some(
    (t) => t.id !== id && t.nome.toLowerCase() === nome.toLowerCase()
  );
  if (nomeDuplicado) {
    toast('Já existe um time com esse nome.');
    return;
  }

  if (id) {
    const time = buscarTime(id);
    Object.assign(time, { nome, sigla, cor });
    toast(`Time "${nome}" atualizado.`);
  } else {
    if (estado.jogos.length && !confirm(
      'A tabela de jogos já foi gerada. O novo time só entrará nos jogos se você gerar a tabela novamente. Continuar?'
    )) return;
    estado.times.push({ id: gerarId(), nome, sigla, cor });
    toast(`Time "${nome}" adicionado.`);
  }

  salvar();
  limparFormulario();
  renderizarTudo();
});

$('#btn-cancelar-edicao').addEventListener('click', limparFormulario);

function limparFormulario() {
  form.reset();
  inputId.value = '';
  inputCor.value = corAleatoria();
  delete inputSigla.dataset.editada;
  $('#titulo-form').textContent = 'Novo time';
  $('#btn-salvar-time').textContent = 'Adicionar';
  $('#btn-cancelar-edicao').classList.add('oculto');
}

function editarTime(id) {
  const time = buscarTime(id);
  if (!time) return;
  inputId.value = time.id;
  inputNome.value = time.nome;
  inputSigla.value = time.sigla;
  inputCor.value = time.cor;
  $('#titulo-form').textContent = 'Editar time';
  $('#btn-salvar-time').textContent = 'Salvar alterações';
  $('#btn-cancelar-edicao').classList.remove('oculto');
  inputNome.focus();
}

function excluirTime(id) {
  const time = buscarTime(id);
  if (!time) return;
  const temJogos = estado.jogos.some((j) => j.mandanteId === id || j.visitanteId === id);
  const msg = temJogos
    ? `Excluir "${time.nome}"? Todos os jogos desse time também serão removidos.`
    : `Excluir "${time.nome}"?`;
  if (!confirm(msg)) return;

  estado.times = estado.times.filter((t) => t.id !== id);
  estado.jogos = estado.jogos.filter((j) => j.mandanteId !== id && j.visitanteId !== id);
  if (estado.mataMata && estado.mataMata.seeds[id]) estado.mataMata = null;
  if (inputId.value === id) limparFormulario();
  salvar();
  renderizarTudo();
  toast(`Time "${time.nome}" excluído.`);
}

function corAleatoria() {
  const cores = ['#1e88e5', '#e53935', '#43a047', '#fb8c00', '#8e24aa', '#00897b',
    '#3949ab', '#d81b60', '#6d4c41', '#546e7a', '#c0ca33', '#f4511e'];
  return cores[Math.floor(Math.random() * cores.length)];
}

$('#lista-times').addEventListener('click', (e) => {
  const botao = e.target.closest('button[data-acao]');
  if (!botao) return;
  if (botao.dataset.acao === 'editar') editarTime(botao.dataset.id);
  if (botao.dataset.acao === 'excluir') excluirTime(botao.dataset.id);
});

function renderizarTimes() {
  const lista = $('#lista-times');
  const ordenados = [...estado.times].sort((a, b) => a.nome.localeCompare(b.nome));
  lista.innerHTML = ordenados.map((t) => `
    <li>
      <div class="time-cel">${escudo(t)} ${escapar(t.nome)}</div>
      <div class="acoes">
        <button class="btn btn-secundario btn-mini" data-acao="editar" data-id="${t.id}">Editar</button>
        <button class="btn btn-perigo btn-mini" data-acao="excluir" data-id="${t.id}">Excluir</button>
      </div>
    </li>`).join('');
  $('#contador-times').textContent = estado.times.length;
  $('#times-vazio').classList.toggle('oculto', estado.times.length > 0);
}

$('#btn-exemplo').addEventListener('click', () => {
  if (estado.times.length && !confirm(`Isso vai substituir todos os times e jogos do ${nomeCategoria()}. Continuar?`)) return;
  const exemplos = [
    ['Leões do Bairro', 'LEO', '#f9a825'], ['Unidos da Vila', 'UNV', '#1e88e5'],
    ['Real Quadra', 'RQD', '#8e24aa'], ['Atlético Centro', 'ATC', '#e53935'],
    ['Furacão FC', 'FUR', '#d84315'], ['Esporte Clube Norte', 'ECN', '#2e7d32'],
    ['Juventude Sul', 'JUV', '#00897b'], ['Galáticos', 'GAL', '#37474f'],
  ];
  estado = { times: exemplos.map(([nome, sigla, cor]) => ({ id: gerarId(), nome, sigla, cor })), jogos: [], mataMata: null };
  salvar();
  renderizarTudo();
  toast('Times de exemplo carregados.');
});

$('#btn-resetar').addEventListener('click', () => {
  if (!confirm(`Apagar TODOS os times, jogos e resultados do ${nomeCategoria()}? As outras categorias não mudam. Essa ação não pode ser desfeita.`)) return;
  estado = categoriaVazia();
  rodadaAtual = 1;
  salvar();
  limparFormulario();
  renderizarTudo();
  toast(`Dados do ${nomeCategoria()} apagados.`);
});

/* =========================================================
   GERAÇÃO DE JOGOS (todos contra todos — método do círculo)
   ========================================================= */
function gerarRodadas(ids, comReturno) {
  const lista = [...ids];
  if (lista.length % 2 !== 0) lista.push(null); // null = folga
  const n = lista.length;
  const rodadas = [];

  for (let r = 0; r < n - 1; r++) {
    const jogosRodada = [];
    for (let i = 0; i < n / 2; i++) {
      const a = lista[i];
      const b = lista[n - 1 - i];
      if (a === null || b === null) continue;
      // alterna mando para equilibrar jogos em casa/fora
      const inverter = (i === 0 && r % 2 === 1) || (i > 0 && (r + i) % 2 === 1);
      jogosRodada.push(inverter ? [b, a] : [a, b]);
    }
    rodadas.push(jogosRodada);
    // rotaciona mantendo o primeiro fixo
    lista.splice(1, 0, lista.pop());
  }

  if (comReturno) {
    const returno = rodadas.map((rod) => rod.map(([m, v]) => [v, m]));
    rodadas.push(...returno);
  }
  return rodadas;
}

function embaralhar(arr) {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

$('#btn-gerar').addEventListener('click', () => {
  if (estado.times.length < 2) {
    toast('Cadastre pelo menos 2 times.');
    return;
  }
  const temResultados = estado.jogos.some(jogoFinalizado) || !!estado.mataMata;
  if (estado.jogos.length && !confirm(
    temResultados
      ? 'Gerar uma nova tabela vai APAGAR todos os resultados já lançados. Continuar?'
      : 'Gerar uma nova tabela de jogos?'
  )) return;

  const comReturno = $('#chk-returno').checked;
  const rodadas = gerarRodadas(embaralhar(estado.times.map((t) => t.id)), comReturno);

  estado.jogos = [];
  estado.mataMata = null;
  rodadas.forEach((jogos, idx) => {
    jogos.forEach(([mandanteId, visitanteId]) => {
      estado.jogos.push({
        id: gerarId(),
        rodada: idx + 1,
        mandanteId,
        visitanteId,
        golsMandante: null,
        golsVisitante: null,
        data: '',
      });
    });
  });

  rodadaAtual = 1;
  salvar();
  renderizarTudo();
  toast(`Tabela gerada com ${rodadas.length} rodadas e ${estado.jogos.length} jogos.`);
});

/* =========================================================
   JOGOS — exibição e lançamento de resultados
   ========================================================= */
function totalRodadas() {
  return estado.jogos.reduce((max, j) => Math.max(max, j.rodada), 0);
}

function primeiraRodadaPendente() {
  const pendente = estado.jogos
    .filter((j) => !jogoFinalizado(j))
    .sort((a, b) => a.rodada - b.rodada)[0];
  return pendente ? pendente.rodada : totalRodadas() || 1;
}

function renderizarJogos() {
  const total = totalRodadas();
  $('#jogos-vazio').classList.toggle('oculto', total > 0);
  $('#area-jogos').classList.toggle('oculto', total === 0);
  if (!total) return;

  rodadaAtual = Math.min(Math.max(rodadaAtual, 1), total);

  const select = $('#select-rodada');
  select.innerHTML = Array.from({ length: total }, (_, i) => {
    const r = i + 1;
    const jogosR = estado.jogos.filter((j) => j.rodada === r);
    const completa = jogosR.length && jogosR.every(jogoFinalizado);
    return `<option value="${r}" ${r === rodadaAtual ? 'selected' : ''}>${r}ª Rodada${completa ? ' ✓' : ''}</option>`;
  }).join('');

  $('#rodada-anterior').disabled = rodadaAtual <= 1;
  $('#rodada-proxima').disabled = rodadaAtual >= total;

  const jogos = estado.jogos.filter((j) => j.rodada === rodadaAtual);
  const idsJogando = new Set(jogos.flatMap((j) => [j.mandanteId, j.visitanteId]));
  const deFolga = estado.times.filter((t) => !idsJogando.has(t.id));

  let html = jogos.map((j) => {
    const m = buscarTime(j.mandanteId);
    const v = buscarTime(j.visitanteId);
    const fim = jogoFinalizado(j);
    const valM = fim ? j.golsMandante : '';
    const valV = fim ? j.golsVisitante : '';
    return `
      <li class="jogo ${fim ? 'finalizado' : ''}" data-id="${j.id}">
        <div class="jogo-info">
          <input type="datetime-local" data-campo="data" value="${escapar(j.data || '')}" title="Data e hora do jogo">
          <span class="status ${fim ? 'encerrado' : ''}">${fim ? 'Encerrado' : 'A realizar'}</span>
        </div>
        <div class="placar-linha">
          <div class="lado mandante">
            <span class="nome-completo">${escapar(m.nome)}</span>
            <span class="sigla-curta">${escapar(m.sigla)}</span>
            ${escudo(m)}
          </div>
          <div class="placar">
            <input type="number" min="0" max="99" inputmode="numeric" data-campo="golsMandante" value="${valM}" aria-label="Gols ${escapar(m.nome)}">
            <span class="x">×</span>
            <input type="number" min="0" max="99" inputmode="numeric" data-campo="golsVisitante" value="${valV}" aria-label="Gols ${escapar(v.nome)}">
          </div>
          <div class="lado visitante">
            ${escudo(v)}
            <span class="nome-completo">${escapar(v.nome)}</span>
            <span class="sigla-curta">${escapar(v.sigla)}</span>
          </div>
        </div>
        ${fim ? `<div class="jogo-acoes">
          <button class="btn btn-secundario btn-mini" data-acao="limpar">Limpar resultado</button>
        </div>` : ''}
      </li>`;
  }).join('');

  if (deFolga.length) {
    html += `<li class="folga">De folga: ${deFolga.map((t) => escapar(t.nome)).join(', ')}</li>`;
  }
  $('#lista-jogos').innerHTML = html;
}

$('#select-rodada').addEventListener('change', (e) => {
  rodadaAtual = Number(e.target.value);
  renderizarJogos();
});
$('#rodada-anterior').addEventListener('click', () => { rodadaAtual--; renderizarJogos(); });
$('#rodada-proxima').addEventListener('click', () => { rodadaAtual++; renderizarJogos(); });

// Salva o placar quando os dois campos estiverem preenchidos
$('#lista-jogos').addEventListener('change', (e) => {
  const li = e.target.closest('.jogo');
  if (!li) return;
  const jogo = estado.jogos.find((j) => j.id === li.dataset.id);
  if (!jogo) return;

  if (e.target.dataset.campo === 'data') {
    jogo.data = e.target.value;
    salvar();
    return;
  }

  const inM = li.querySelector('[data-campo="golsMandante"]');
  const inV = li.querySelector('[data-campo="golsVisitante"]');
  const gm = inM.value === '' ? null : parseInt(inM.value, 10);
  const gv = inV.value === '' ? null : parseInt(inV.value, 10);

  const valido = (g) => Number.isInteger(g) && g >= 0 && g <= 99;
  if (gm !== null && gv !== null) {
    if (!valido(gm) || !valido(gv)) {
      toast('Placar inválido.');
      return;
    }
    jogo.golsMandante = gm;
    jogo.golsVisitante = gv;
    salvar();
    renderizarJogos();
    toast(`Resultado salvo: ${buscarTime(jogo.mandanteId).sigla} ${gm} × ${gv} ${buscarTime(jogo.visitanteId).sigla}`);
  } else if (jogoFinalizado(jogo)) {
    // apagou um dos campos -> volta a "a realizar"
    jogo.golsMandante = null;
    jogo.golsVisitante = null;
    salvar();
    renderizarJogos();
  }
});

$('#lista-jogos').addEventListener('click', (e) => {
  const botao = e.target.closest('button[data-acao="limpar"]');
  if (!botao) return;
  const jogo = estado.jogos.find((j) => j.id === botao.closest('.jogo').dataset.id);
  jogo.golsMandante = null;
  jogo.golsVisitante = null;
  salvar();
  renderizarJogos();
  toast('Resultado removido.');
});

/* =========================================================
   CLASSIFICAÇÃO (estilo Brasileirão)
   ========================================================= */
function calcularClassificacao() {
  const tabela = new Map();
  estado.times.forEach((t) => tabela.set(t.id, {
    time: t, P: 0, J: 0, V: 0, E: 0, D: 0, GP: 0, GC: 0, SG: 0, aprov: 0, ultimos: [],
  }));

  const finalizados = estado.jogos
    .filter(jogoFinalizado)
    .sort((a, b) => a.rodada - b.rodada);

  finalizados.forEach((j) => {
    const m = tabela.get(j.mandanteId);
    const v = tabela.get(j.visitanteId);
    if (!m || !v) return;

    m.J++; v.J++;
    m.GP += j.golsMandante; m.GC += j.golsVisitante;
    v.GP += j.golsVisitante; v.GC += j.golsMandante;

    if (j.golsMandante > j.golsVisitante) {
      m.V++; v.D++;
      m.ultimos.push('v'); v.ultimos.push('d');
    } else if (j.golsMandante < j.golsVisitante) {
      v.V++; m.D++;
      v.ultimos.push('v'); m.ultimos.push('d');
    } else {
      m.E++; v.E++;
      m.ultimos.push('e'); v.ultimos.push('e');
    }
  });

  const linhas = [...tabela.values()];
  linhas.forEach((l) => {
    l.P = l.V * PONTOS.vitoria + l.E * PONTOS.empate + l.D * PONTOS.derrota;
    l.SG = l.GP - l.GC;
    l.aprov = l.J ? Math.round((l.P / (l.J * PONTOS.vitoria)) * 100) : 0;
    l.ultimos = l.ultimos.slice(-5);
  });

  linhas.sort((a, b) =>
    b.P - a.P ||
    b.V - a.V ||
    b.SG - a.SG ||
    b.GP - a.GP ||
    confrontoDireto(b.time.id, a.time.id, finalizados) ||
    a.time.nome.localeCompare(b.time.nome)
  );
  return linhas;
}

// Retorna > 0 se o time A levou vantagem no confronto direto contra B
function confrontoDireto(idA, idB, jogos) {
  let ptsA = 0, ptsB = 0, golsA = 0, golsB = 0;
  jogos.forEach((j) => {
    let ga, gb;
    if (j.mandanteId === idA && j.visitanteId === idB) { ga = j.golsMandante; gb = j.golsVisitante; }
    else if (j.mandanteId === idB && j.visitanteId === idA) { ga = j.golsVisitante; gb = j.golsMandante; }
    else return;
    golsA += ga; golsB += gb;
    if (ga > gb) ptsA += 3; else if (ga < gb) ptsB += 3; else { ptsA++; ptsB++; }
  });
  return (ptsA - ptsB) || (golsA - golsB);
}

function renderizarClassificacao() {
  const corpo = $('#corpo-classificacao');
  const linhas = calcularClassificacao();
  const total = linhas.length;

  if (!total) {
    corpo.innerHTML = `<tr><td colspan="12" class="vazio">Nenhum time cadastrado. Vá na aba <b>Times</b> para começar.</td></tr>`;
    return;
  }

  // Só mostra zona de rebaixamento se houver times suficientes
  const mostrarZ = total >= QTD_CLASSIFICADOS + QTD_REBAIXADOS + 1;

  corpo.innerHTML = linhas.map((l, i) => {
    const pos = i + 1;
    let zona = '';
    if (pos <= Math.min(QTD_CLASSIFICADOS, total)) zona = 'zona-classificado';
    else if (mostrarZ && pos > total - QTD_REBAIXADOS) zona = 'zona-rebaixado';

    const bolinhas = [...l.ultimos];
    while (bolinhas.length < 5) bolinhas.unshift('n');
    const rotulo = { v: 'V', e: 'E', d: 'D', n: '' };

    return `
      <tr class="${zona}">
        <td class="td-pos">${pos}</td>
        <td class="col-time"><div class="time-cel">${escudo(l.time)} ${escapar(l.time.nome)}${l.time.id === idCampeao() ? '<span class="tag-campeao">🏆 Campeão</span>' : ''}</div></td>
        <td class="td-pontos">${l.P}</td>
        <td>${l.J}</td>
        <td>${l.V}</td>
        <td>${l.E}</td>
        <td>${l.D}</td>
        <td>${l.GP}</td>
        <td>${l.GC}</td>
        <td>${l.SG > 0 ? '+' : ''}${l.SG}</td>
        <td>${l.aprov}</td>
        <td><div class="ultimos">${bolinhas.map((r) => `<span class="bolinha ${r}">${rotulo[r]}</span>`).join('')}</div></td>
      </tr>`;
  }).join('');
}

/* =========================================================
   MATA-MATA — Semifinais (1º×4º, 2º×3º), Final e 3º lugar
   Jogo único; empate é decidido nos pênaltis.
   O time de melhor campanha joga como mandante.
   ========================================================= */
function novoConfronto(idA, idB, seeds) {
  // melhor campanha (menor posição) como mandante
  const [m, v] = seeds[idA] <= seeds[idB] ? [idA, idB] : [idB, idA];
  return {
    id: gerarId(), mandanteId: m, visitanteId: v,
    golsMandante: null, golsVisitante: null,
    penMandante: null, penVisitante: null, data: '',
  };
}

function vencedorConfronto(j) {
  if (!j || !jogoFinalizado(j)) return null;
  if (j.golsMandante > j.golsVisitante) return j.mandanteId;
  if (j.golsMandante < j.golsVisitante) return j.visitanteId;
  if (Number.isInteger(j.penMandante) && Number.isInteger(j.penVisitante) && j.penMandante !== j.penVisitante) {
    return j.penMandante > j.penVisitante ? j.mandanteId : j.visitanteId;
  }
  return null; // empatado e sem pênaltis definidos
}

function perdedorConfronto(j) {
  const v = vencedorConfronto(j);
  if (!v) return null;
  return v === j.mandanteId ? j.visitanteId : j.mandanteId;
}

function idCampeao() {
  return estado.mataMata ? vencedorConfronto(estado.mataMata.final) : null;
}

// Mantém final e 3º lugar coerentes com os resultados das semifinais
function atualizarChaveamento() {
  const mm = estado.mataMata;
  if (!mm) return;
  const [s1, s2] = mm.semis;

  const sincronizar = (chave, a, b) => {
    if (!a || !b) { mm[chave] = null; return; }
    const atual = mm[chave];
    const mesmos = atual && new Set([atual.mandanteId, atual.visitanteId, a, b]).size === 2;
    if (!mesmos) mm[chave] = novoConfronto(a, b, mm.seeds);
  };

  sincronizar('final', vencedorConfronto(s1), vencedorConfronto(s2));
  sincronizar('terceiro', perdedorConfronto(s1), perdedorConfronto(s2));
}

function obterConfronto(fase) {
  const mm = estado.mataMata;
  if (!mm) return null;
  if (fase === 'semi0') return mm.semis[0];
  if (fase === 'semi1') return mm.semis[1];
  return mm[fase];
}

$('#btn-gerar-matamata').addEventListener('click', () => {
  if (estado.times.length < 4) {
    toast('São necessários pelo menos 4 times para o mata-mata.');
    return;
  }
  const pendentes = estado.jogos.filter((j) => !jogoFinalizado(j)).length;
  if (!estado.jogos.length) {
    if (!confirm('A fase de pontos ainda não foi gerada. Gerar as semifinais com a classificação atual mesmo assim?')) return;
  } else if (pendentes && !confirm(
    `Ainda faltam ${pendentes} jogo(s) da fase de pontos. Gerar as semifinais com a classificação atual mesmo assim?`
  )) return;

  const g4 = calcularClassificacao().slice(0, 4).map((l) => l.time.id);
  const seeds = {};
  g4.forEach((id, i) => { seeds[id] = i + 1; });

  estado.mataMata = {
    seeds,
    semis: [novoConfronto(g4[0], g4[3], seeds), novoConfronto(g4[1], g4[2], seeds)],
    final: null,
    terceiro: null,
  };
  salvar();
  renderizarTudo();
  toast('Semifinais geradas!');
});

$('#btn-cancelar-matamata').addEventListener('click', () => {
  if (!confirm('Desfazer o mata-mata? Todos os resultados de semifinal e final serão apagados.')) return;
  estado.mataMata = null;
  salvar();
  renderizarTudo();
  toast('Mata-mata desfeito.');
});

function htmlConfronto(fase, titulo, placeholders) {
  const j = obterConfronto(fase);
  const mm = estado.mataMata;
  const ehFinal = fase === 'final';

  if (!j) {
    const linhaVazia = (txt) => `
      <div class="linha-time">
        <div class="time-cel"><span class="escudo vazio-escudo"></span><span class="indefinido">${txt}</span></div>
        <span></span><span></span>
      </div>`;
    return `
      <div class="confronto ${ehFinal ? 'destaque-final' : ''}">
        <div class="confronto-topo"><span>${titulo}</span><span class="status">Aguardando</span></div>
        ${linhaVazia(placeholders[0])}${linhaVazia(placeholders[1])}
      </div>`;
  }

  const fim = jogoFinalizado(j);
  const empate = fim && j.golsMandante === j.golsVisitante;
  const venc = vencedorConfronto(j);

  // Bloqueia mudar a semi se a final já tem resultado (evita inconsistência)
  const travado = fase.startsWith('semi') && mm.final && jogoFinalizado(mm.final);

  const linha = (lado) => {
    const id = lado === 'm' ? j.mandanteId : j.visitanteId;
    const t = buscarTime(id);
    const gols = lado === 'm' ? j.golsMandante : j.golsVisitante;
    const pen = lado === 'm' ? j.penMandante : j.penVisitante;
    const campoG = lado === 'm' ? 'golsMandante' : 'golsVisitante';
    const campoP = lado === 'm' ? 'penMandante' : 'penVisitante';
    const classe = venc ? (venc === id ? 'vencedor' : 'perdedor') : '';
    return `
      <div class="linha-time ${classe}">
        <div class="time-cel">
          <span class="seed">${mm.seeds[id]}º</span>
          ${escudo(t)} <span class="nome">${escapar(t.nome)}</span>
        </div>
        <input type="number" min="0" max="99" inputmode="numeric" data-campo="${campoG}"
          value="${Number.isInteger(gols) ? gols : ''}" ${travado ? 'disabled' : ''} aria-label="Gols ${escapar(t.nome)}">
        ${empate
          ? `<input type="number" min="0" max="99" inputmode="numeric" class="penalti" data-campo="${campoP}"
              value="${Number.isInteger(pen) ? pen : ''}" ${travado ? 'disabled' : ''} title="Pênaltis" aria-label="Pênaltis ${escapar(t.nome)}">`
          : '<span class="pen-vazio"></span>'}
      </div>`;
  };

  let status = 'A realizar';
  if (venc) status = 'Encerrado';
  else if (empate) status = 'Pênaltis';

  return `
    <div class="confronto ${venc ? 'decidido' : ''} ${ehFinal ? 'destaque-final' : ''}" data-fase="${fase}">
      <div class="confronto-topo">
        <span>${titulo}</span>
        <input type="datetime-local" data-campo="data" value="${escapar(j.data || '')}" title="Data e hora do jogo">
        <span class="status ${venc ? 'encerrado' : ''}">${status}</span>
      </div>
      ${linha('m')}${linha('v')}
      ${empate && !venc ? '<div class="aviso-penaltis">Empate no tempo normal: informe o placar dos pênaltis.</div>' : ''}
      ${travado ? '<div class="aviso-penaltis">Limpe o resultado da final para alterar esta semifinal.</div>' : ''}
    </div>`;
}

function renderizarMataMata() {
  const mm = estado.mataMata;
  $('#matamata-vazio').classList.toggle('oculto', !!mm);
  $('#area-matamata').classList.toggle('oculto', !mm);
  $('#btn-gerar-matamata').classList.toggle('oculto', !!mm);
  $('#btn-cancelar-matamata').classList.toggle('oculto', !mm);
  if (!mm) return;

  $('#slot-semi0').innerHTML = htmlConfronto('semi0', 'Semifinal 1 · 1º × 4º');
  $('#slot-semi1').innerHTML = htmlConfronto('semi1', 'Semifinal 2 · 2º × 3º');
  $('#slot-final').innerHTML = htmlConfronto('final', 'Grande final', ['Vencedor SF1', 'Vencedor SF2']);
  $('#slot-terceiro').innerHTML = htmlConfronto('terceiro', '3º lugar', ['Perdedor SF1', 'Perdedor SF2']);

  const campeao = buscarTime(idCampeao());
  const boxCampeao = $('#campeao');
  boxCampeao.classList.toggle('oculto', !campeao);
  if (campeao) {
    const vice = buscarTime(perdedorConfronto(mm.final));
    const terceiro = buscarTime(vencedorConfronto(mm.terceiro));
    boxCampeao.innerHTML = `
      <div class="trofeu">🏆</div>
      <div class="rotulo">Campeão</div>
      <div class="nome-campeao">${escudo(campeao)} ${escapar(campeao.nome)}</div>
      <div class="podio">
        🥈 Vice: <b>${escapar(vice.nome)}</b>
        ${terceiro ? ` · 🥉 3º lugar: <b>${escapar(terceiro.nome)}</b>` : ''}
      </div>`;
  }
}

$('#chave').addEventListener('change', (e) => {
  const card = e.target.closest('.confronto[data-fase]');
  if (!card) return;
  const j = obterConfronto(card.dataset.fase);
  if (!j) return;

  if (e.target.dataset.campo === 'data') {
    j.data = e.target.value;
    salvar();
    return;
  }

  const ler = (campo) => {
    const el = card.querySelector(`[data-campo="${campo}"]`);
    if (!el || el.value === '') return null;
    const n = parseInt(el.value, 10);
    return Number.isInteger(n) && n >= 0 && n <= 99 ? n : NaN;
  };

  const antes = JSON.stringify(estado.mataMata);
  const gm = ler('golsMandante');
  const gv = ler('golsVisitante');
  if (Number.isNaN(gm) || Number.isNaN(gv)) { toast('Placar inválido.'); return; }

  j.golsMandante = gm !== null && gv !== null ? gm : null;
  j.golsVisitante = gm !== null && gv !== null ? gv : null;

  if (jogoFinalizado(j) && j.golsMandante === j.golsVisitante) {
    const pm = ler('penMandante');
    const pv = ler('penVisitante');
    if (Number.isNaN(pm) || Number.isNaN(pv)) { toast('Placar de pênaltis inválido.'); return; }
    if (pm !== null && pv !== null && pm === pv) {
      toast('Os pênaltis não podem terminar empatados.');
      j.penMandante = null; j.penVisitante = null;
    } else if (pm !== null && pv !== null) {
      j.penMandante = pm; j.penVisitante = pv;
    } else {
      j.penMandante = null; j.penVisitante = null;
    }
  } else {
    j.penMandante = null; j.penVisitante = null;
  }

  atualizarChaveamento();
  // só um dos campos preenchido: nada mudou, mantém o foco do usuário
  if (JSON.stringify(estado.mataMata) === antes) return;
  salvar();
  renderizarTudo();

  const venc = buscarTime(vencedorConfronto(j));
  if (venc) {
    toast(card.dataset.fase === 'final' ? `🏆 ${venc.nome} é o campeão!` : `${venc.nome} venceu o confronto.`);
  }
});

/* ---------------- Render geral ---------------- */
function renderizarTudo() {
  renderizarCategorias();
  renderizarTimes();
  renderizarJogos();
  renderizarClassificacao();
  renderizarMataMata();
}

inputCor.value = corAleatoria();
rodadaAtual = primeiraRodadaPendente();
renderizarTudo();
