// O que já aconteceu hoje, por hora, para conferir a previsão do dia em andamento.
const { chave } = require("./analise");

const PARTES = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Sao_Paulo", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23",
});

function noParana(data) {
    const p = Object.fromEntries(PARTES.formatToParts(data).map((x) => [x.type, x.value]));
    return { dia: `${p.year}-${p.month}-${p.day}`, hora: Number(p.hour), minuto: Number(p.minute) };
}

// `carregar(dia)` devolve [{ hora, municipio }] das ocorrências do dia (horário do Paraná).
function criarHoje({ carregar, agora = () => new Date() }) {
    return async (municipio = "") => {
        const { dia, hora, minuto } = noParana(agora());
        const alvo = municipio && chave(municipio);
        const horas = Array(24).fill(0);
        for (const l of await carregar(dia)) if (!alvo || chave(l.municipio) === alvo) horas[l.hora]++;
        return { dia, hora, minuto, horas, total: horas.reduce((soma, n) => soma + n, 0) };
    };
}

module.exports = { criarHoje };
