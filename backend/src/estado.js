const fs = require("fs");

const MAXIMO = 5000;

// Registros já enviados. Sem arquivo (modo simulação), fica só em memória.
function abrirEstado(arquivo) {
    const existe = Boolean(arquivo) && fs.existsSync(arquivo);
    const vistos = new Set(existe ? JSON.parse(fs.readFileSync(arquivo, "utf8")).vistos : []);
    let novo = !existe;

    return {
        get primeiraExecucao() {
            return novo;
        },
        // Ao religar o envio, trata como primeira execução: só as mais recentes vão ao canal.
        recomecar() {
            novo = true;
        },
        jaViu: (registro) => vistos.has(registro),
        marcar(registros) {
            for (const registro of registros) vistos.add(registro);
            for (const antigo of vistos) {
                if (vistos.size <= MAXIMO) break;
                vistos.delete(antigo);
            }
            novo = false;
            if (!arquivo) return;
            // Grava em um temporário e renomeia, para não corromper se o processo cair.
            fs.writeFileSync(`${arquivo}.tmp`, JSON.stringify({ vistos: [...vistos] }));
            fs.renameSync(`${arquivo}.tmp`, arquivo);
        },
    };
}

module.exports = { abrirEstado };
