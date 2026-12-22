// Dados fictícios para a demonstração em vídeo: nada aqui vem do site dos Bombeiros.
let semente = 20260221;
const aleatorio = () => ((semente = (semente * 1664525 + 1013904223) % 4294967296) / 4294967296);
const sorteio = (lista) => lista[Math.floor(aleatorio() * lista.length)];

const MUNICIPIOS = [["CURITIBA", 30], ["LONDRINA", 9], ["MARINGA", 8], ["CASCAVEL", 7], ["PONTA GROSSA", 6], ["FOZ DO IGUACU", 5], ["SAO JOSE DOS PINHAIS", 5],
    ["COLOMBO", 3], ["GUARAPUAVA", 3], ["PARANAGUA", 3], ["ARAUCARIA", 2], ["TOLEDO", 2], ["APUCARANA", 2], ["PINHAIS", 2], ["CAMPO LARGO", 2],
    ["UMUARAMA", 2], ["CIANORTE", 1], ["FRANCISCO BELTRAO", 1], ["PATO BRANCO", 1], ["PARANAVAI", 1]];
const NATUREZAS = [["APH - Problema clínico", 38], ["Acidente de Transito - Colisão", 16], ["Acidente de Transito - Queda de veículo", 6], ["APH - Agressão", 6],
    ["Incêndio - Vegetação", 8], ["Incêndio - Edificação", 4], ["Busca e Salvamento - Animal", 6], ["Atendimento Comunitario - Árvore", 5], ["APH - Queda", 11]];
const ponderado = (lista) => {
    const total = lista.reduce((s, [, p]) => s + p, 0);
    let r = aleatorio() * total;
    for (const [nome, p] of lista) if ((r -= p) <= 0) return nome;
    return lista[0][0];
};
const GRAVIDADE = [["", 62], ["Leve", 22], ["Moderada", 9], ["Grave", 5], ["Óbito", 2]];
// A hora do dia mais movimentada é a do fim da tarde.
const horaComum = () => Math.min(23, Math.max(0, Math.round(14 + (aleatorio() + aleatorio() + aleatorio() - 1.5) * 9)));

function historico(diasAtras, hoje) {
    const linhas = [];
    for (let i = diasAtras; i >= 1; i--) {
        const data = new Date(hoje.getTime() - i * 86400000);
        const dia = data.toISOString().slice(0, 10);
        const fimDeSemana = [0, 6].includes(data.getUTCDay());
        const n = Math.round(70 + (fimDeSemana ? 14 : 0) + (data.getUTCMonth() === 11 ? 8 : 0) + aleatorio() * 14);
        for (let k = 0; k < n; k++) {
            const natureza = ponderado(NATUREZAS);
            const gravidade = ponderado(GRAVIDADE);
            linhas.push({
                dia, hora: horaComum(), municipio: ponderado(MUNICIPIOS), natureza, vitimas_total: gravidade ? 1 : 0, gravidade,
                endereco: "RUA EXEMPLO, nº 100", veiculos: natureza.startsWith("Acidente") ? "Automóvel - MARCA - MODELO" : "",
            });
        }
    }
    return linhas;
}

// As ocorrências "das últimas 24 horas", espalhadas até agora.
function ocorrencias(agora, quantidade = 84) {
    const dois = (n) => String(n).padStart(2, "0");
    const formatar = (d) => `${dois(d.getDate())}/${dois(d.getMonth() + 1)}/${d.getFullYear()} ${dois(d.getHours())}:${dois(d.getMinutes())}`;
    const ruas = ["RUA DAS FLORES", "AVENIDA BRASIL", "RUA XV DE NOVEMBRO", "RODOVIA BR-277", "RUA SÃO PAULO", "AVENIDA PARANÁ", "RUA DAS ACÁCIAS", "ALAMEDA DOS IPÊS"];
    const lista = [];
    for (let i = 0; i < quantidade; i++) {
        const quando = new Date(agora.getTime() - (i * 16 + Math.floor(aleatorio() * 10)) * 60000);
        const natureza = ponderado(NATUREZAS);
        // Algumas graves e um óbito, para o destaque ter o que mostrar.
        const gravidade = i === 4 ? "Óbito" : i % 13 === 3 ? "Grave" : ponderado(GRAVIDADE);
        const vitimas = gravidade ? `Pessoa ${i + 1}, ${aleatorio() > 0.5 ? "Masculino" : "Feminino"}, ${20 + Math.floor(aleatorio() * 50)} anos ${gravidade === "Óbito" ? "Óbito" : `Ferimentos ${gravidade === "Leve" ? "Leves" : gravidade === "Moderada" ? "Moderados" : "Graves"}`}` : "";
        lista.push({
            registro: `DEMO${String(1000 + i)}`, municipio: ponderado(MUNICIPIOS), natureza, obm: sorteio(["1º BBM", "2º BBM", "3º BBM", "1º CRBM"]),
            endereco: `${sorteio(ruas)}, nº ${10 + Math.floor(aleatorio() * 900)}`, dataHora: formatar(quando),
            veiculos: natureza.startsWith("Acidente") ? "Automóvel - MARCA - MODELO, Cor: Prata" : "", vitimas,
        });
    }
    return lista;
}

const tempoDia = (i, chuva) => ({ dia: null, descricao: chuva >= 30 ? "Tempestade" : chuva >= 3 ? "Pancadas de chuva" : "Parcialmente nublado", icone: chuva >= 30 ? "⛈️" : chuva >= 3 ? "🌧️" : "⛅", max: 30 + (i % 3), min: 19 + (i % 2), chuva, prob: chuva >= 3 ? 80 : 20, rajada: 28 + i * 3 });
const PONTOS = { CURITIBA: [-25.43, -49.27, 22], LONDRINA: [-23.31, -51.16, 30], MARINGA: [-23.42, -51.94, 29], CASCAVEL: [-24.96, -53.46, 26],
    "PONTA GROSSA": [-25.09, -50.16, 23], "FOZ DO IGUACU": [-25.55, -54.58, 31], GUARAPUAVA: [-25.39, -51.46, 21], PARANAGUA: [-25.52, -48.51, 27] };
const climaDe = (hoje) => (municipio) => {
    const dias = [0.3, 4.7, 36, 0.5, 0, 12.5, 2].map((chuva, i) => ({ ...tempoDia(i, chuva), dia: new Date(hoje.getTime() + i * 86400000).toISOString().slice(0, 10) }));
    const cidade = (nome, temp) => {
        const [lat, lon] = PONTOS[nome] || [-24.5, -52];
        return { municipio: nome, lat, lon, temperatura: temp, sensacao: temp + 2, umidade: 62, chuva: 0, vento: 11, rajada: 24, descricao: "Parcialmente nublado", icone: "⛅", hora: "15:00",
            max: temp + 3, min: temp - 8, chuvaDia: nome === "CURITIBA" ? 6.4 : nome === "CASCAVEL" ? 31 : nome === "FOZ DO IGUACU" ? 2 : 0, probChuva: 60, dias,
            aviso: nome === "CASCAVEL" ? "Chuva forte prevista hoje (30 mm ou mais): o modelo de previsão usa a chuva como um dos fatores." : null };
    };
    if (municipio) return cidade(municipio.toUpperCase(), (PONTOS[municipio.toUpperCase()] || [0, 0, 26])[2]);
    return { estado: Object.entries(PONTOS).map(([nome, [, , t]]) => cidade(nome, t)), dias };
};

module.exports = { historico, ocorrencias, climaDe };
