const fs = require("fs");

const LIMITE_MS = 2 * 3600 * 1000; // pausa maior que isso conta como monitor parado

// Hora da última coleta que deu certo, guardada em arquivo para sobreviver ao reinício.
function abrirBatimento(arquivo) {
    let ultimo = null;
    try {
        const lido = JSON.parse(fs.readFileSync(arquivo, "utf8")).ultimo;
        if (Number.isFinite(lido)) ultimo = lido;
    } catch {
        // sem arquivo ou ilegível: vale como primeira execução
    }
    return {
        ultimo: () => ultimo,
        marcar(instante) {
            ultimo = instante;
            try {
                fs.writeFileSync(arquivo, JSON.stringify({ ultimo }));
            } catch (erro) {
                console.error(`Não foi possível guardar a hora da coleta: ${erro.message}`);
            }
        },
    };
}

// Período em que o monitor ficou sem coletar, ou null se foi curto (ou se é a primeira execução).
function lacuna(anterior, agora, limite = LIMITE_MS) {
    if (!Number.isFinite(anterior) || agora - anterior < limite) return null;
    return { de: anterior, ate: agora, horas: Math.round((agora - anterior) / 3600000) };
}

module.exports = { abrirBatimento, lacuna };
