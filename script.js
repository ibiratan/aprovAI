<<<<<<< HEAD
/* ============================================================
   aprovAI — Atividades EAD
   v6 — Colar + Importar + Salvar em pasta local + Filtro busca + Botão Limpar
   ============================================================ */

/* ============================================================
   FolderSync — Persistência em pasta local (File System Access API)
   ============================================================ */
const FolderSync = {
    handle: null,
    nomePasta: '',
    disponivel: typeof window.showDirectoryPicker === 'function',

    _idbAbrir() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open('aprovai_fs', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('k');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    },
    async _idbGet(chave) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readonly');
            const get = tx.objectStore('k').get(chave);
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
        });
    },
    async _idbSet(chave, valor) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readwrite');
            const put = tx.objectStore('k').put(valor, chave);
            put.onsuccess = () => resolve();
            put.onerror = () => reject(put.error);
        });
    },
    async _idbDel(chave) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readwrite');
            const del = tx.objectStore('k').delete(chave);
            del.onsuccess = () => resolve();
            del.onerror = () => reject(del.error);
        });
    },

    async escolherPasta() {
        if (!this.disponivel) {
            alert('❌ Seu navegador não suporta salvar em pasta.\nUse Chrome, Edge ou Opera no PC.');
            return false;
        }
        try {
            const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
            const perm = await handle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                alert('⚠️ Permissão negada.');
                return false;
            }
            this.handle = handle;
            this.nomePasta = handle.name;
            await this._idbSet('pasta', handle);

            const dadosPasta = await this._lerArquivo();
            if (dadosPasta && Array.isArray(dadosPasta) && dadosPasta.length > 0) {
                const atual = DB.disciplinas.length;
                if (atual === 0 || confirm(`A pasta já tem ${dadosPasta.length} disciplina(s).\n\nCarregar os dados da pasta? (OK = sim / Cancelar = mantém o que está aberto e sobrescreve a pasta)`)) {
                    DB.disciplinas = dadosPasta;
                    DB.salvarLocal();
                }
            }
            await this._escreverArquivo(DB.disciplinas);
            render();
            return true;
        } catch (e) {
            if (e.name === 'AbortError') return false;
            console.error(e);
            alert('❌ Erro ao escolher pasta: ' + e.message);
            return false;
        }
    },

    async restaurar() {
        if (!this.disponivel) return false;
        try {
            const handle = await this._idbGet('pasta');
            if (!handle) return false;

            const perm = await handle.queryPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                const pedido = await handle.requestPermission({ mode: 'readwrite' });
                if (pedido !== 'granted') return false;
            }

            this.handle = handle;
            this.nomePasta = handle.name;

            const dadosPasta = await this._lerArquivo();
            if (dadosPasta && Array.isArray(dadosPasta) && dadosPasta.length > 0) {
                DB.disciplinas = dadosPasta;
                DB.salvarLocal();
            } else {
                await this._escreverArquivo(DB.disciplinas);
            }
            return true;
        } catch (e) {
            console.warn('Não foi possível restaurar pasta:', e);
            return false;
        }
    },

    async desconectar() {
        if (!confirm('Desconectar da pasta?\n\nOs dados continuam salvos no navegador (localStorage), mas param de ser gravados na pasta.')) return;
        this.handle = null;
        this.nomePasta = '';
        await this._idbDel('pasta');
        render();
    },

    async _escreverArquivo(dados) {
        if (!this.handle) return;
        try {
            const fh = await this.handle.getFileHandle('aprovai_dados.json', { create: true });
            const w = await fh.createWritable();
            await w.write(JSON.stringify(dados, null, 2));
            await w.close();
        } catch (e) {
            console.error('Erro ao escrever na pasta:', e);
        }
    },

    async _lerArquivo() {
        if (!this.handle) return null;
        try {
            const fh = await this.handle.getFileHandle('aprovai_dados.json');
            const file = await fh.getFile();
            const texto = await file.text();
            return JSON.parse(texto);
        } catch (e) {
            if (e.name === 'NotFoundError') return null;
            console.error('Erro ao ler da pasta:', e);
            return null;
        }
    },

    async sincronizar(dados) {
        if (!this.handle) return;
        await this._escreverArquivo(dados);
    }
};

/* ============================================================
   Helpers gerais
   ============================================================ */
function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}
function gerarId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function letra(i) { return String.fromCharCode(65 + i); }
const NUM_ALTS = 5;

/* ============================================================
   DB
   ============================================================ */
const DB = {
    disciplinas: (() => {
        try {
            const raw = localStorage.getItem('aprovai_disciplinas');
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch { return []; }
    })(),

    salvarLocal() {
        try { localStorage.setItem('aprovai_disciplinas', JSON.stringify(this.disciplinas)); }
        catch (e) { console.error('localStorage cheio?', e); }
    },

    salvar() {
        this.salvarLocal();
        FolderSync.sincronizar(this.disciplinas);
    },

    addDisciplina(nome) {
        const d = { id: gerarId(), nome, atividades: [], dataCriacao: new Date().toISOString() };
        this.disciplinas.push(d); this.salvar(); return d;
    },
    getDisciplina(id) { return this.disciplinas.find(d => d.id === id); },
    excluirDisciplina(id) { this.disciplinas = this.disciplinas.filter(d => d.id !== id); this.salvar(); },
    addAtividade(discId, nome) {
        const d = this.getDisciplina(discId); if (!d) return null;
        const a = { id: gerarId(), nome, questoes: [], dataCriacao: new Date().toISOString() };
        d.atividades.push(a); this.salvar(); return a;
    },
    getAtividade(discId, ativId) {
        const d = this.getDisciplina(discId); if (!d) return null;
        return d.atividades.find(a => a.id === ativId);
    },
    excluirAtividade(discId, ativId) {
        const d = this.getDisciplina(discId); if (!d) return;
        d.atividades = d.atividades.filter(a => a.id !== ativId); this.salvar();
    },
    addQuestao(discId, ativId, q) {
        const a = this.getAtividade(discId, ativId); if (!a) return null;
        q.id = gerarId(); if (q.respostaAluno === undefined) q.respostaAluno = null;
        a.questoes.push(q); this.salvar(); return q;
    },
    addQuestoesEmLote(discId, ativId, qs) {
        const a = this.getAtividade(discId, ativId); if (!a) return 0;
        let n = 0;
        for (const q of qs) {
            q.id = gerarId(); if (q.respostaAluno === undefined) q.respostaAluno = null;
            a.questoes.push(q); n++;
        }
        this.salvar(); return n;
    },
    getQuestao(discId, ativId, qId) {
        const a = this.getAtividade(discId, ativId); if (!a) return null;
        return a.questoes.find(q => q.id === qId);
    },
    excluirQuestao(discId, ativId, qId) {
        const a = this.getAtividade(discId, ativId); if (!a) return;
        a.questoes = a.questoes.filter(q => q.id !== qId); this.salvar();
    }
};

/* ============================================================
   Estado da view
   ============================================================ */
let view = { tipo: 'home' };
let editandoQuestaoId = null;
let importPreview = [];
let editandoPreviewIdx = null;

function irPara(novaView) {
    view = novaView; editandoQuestaoId = null; importPreview = []; editandoPreviewIdx = null;
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
function render() {
    const app = document.getElementById('app');
    if (view.tipo === 'home') app.innerHTML = htmlHome();
    else if (view.tipo === 'disciplina') app.innerHTML = htmlDisciplina();
    else if (view.tipo === 'atividade') app.innerHTML = htmlAtividade();
}
function calcStats(ativ) {
    const total = ativ.questoes.length;
    const respondidas = ativ.questoes.filter(q => q.respostaAluno !== null && q.respostaAluno !== undefined).length;
    const acertos = ativ.questoes.filter(q => q.respostaAluno !== null && q.respostaAluno !== undefined && q.respostaAluno === q.respostaCorreta).length;
    const erros = respondidas - acertos;
    const emBranco = total - respondidas;
    const pctAcerto = total > 0 ? Math.round((acertos / total) * 100) : 0;
    return { total, respondidas, acertos, erros, emBranco, pctAcerto };
}

/* ============================================================
   ⭐ PARSER UNIVERSAL ⭐
   ============================================================ */
function limparTexto(texto) {
    let t = String(texto || '');
    t = t.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    t = t.replace(/^=+\s*Page\s+\d+\s*=+[ \t]*$/gmi, '\n');
    t = t.replace(/\{\.[a-z]+\}/gi, '');
    t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    t = t.replace(/\*\*/g, '');
    t = t.replace(/__/g, '');
    t = t.replace(/~~([^~]+)~~/g, '$1');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2');
    t = t.replace(/^[ \t]*#+[ \t]*/gm, '');
    t = t.replace(/\\([.,()\[\]{}*_+\-=!<>|/\\])/g, '$1');
    t = t.replace(/\\[ \t]*\n/g, '\n');
    t = t.replace(/\\[ \t]*$/gm, '');
    t = t.replace(/\\/g, '');
    return t;
}

function ehLixoFonte(linha) {
    const l = linha.trim();
    if (l.length < 40) return false;
    const palavras = l.split(/\s+/).filter(p => p.length > 0);
    if (palavras.length < 15) return false;
    let curtas = 0;
    for (const p of palavras) if (p.length <= 2 && !/[a-zA-Z]{2}/.test(p)) curtas++;
    return (curtas / palavras.length) > 0.7;
}
function removerLixoFonte(texto) {
    return texto.split('\n').filter(l => !ehLixoFonte(l)).join('\n');
}

const RE_MARCADOR_QUESTAO = /(?:^|\n)[ \t]*(?:#+[ \t]*)?(?:\*\*)?[ \t]*(?:📝[ \t]*)?(?:QUEST[ÃA]O|Quest[ãa]o|Quesito|Q)[ \t]*[:.\-–—]?[ \t]*(\d{1,4})(?:\*\*)?/gi;

function encontrarBlocos(texto) {
    const marcas = [];
    let m;
    RE_MARCADOR_QUESTAO.lastIndex = 0;
    while ((m = RE_MARCADOR_QUESTAO.exec(texto)) !== null) {
        const inicio = texto[m.index] === '\n' ? m.index + 1 : m.index;
        const num = parseInt(m[1]);
        if (num >= 1 && num <= 1000) marcas.push({ pos: inicio, num });
    }
    if (marcas.length === 0) return [];

    const filtradas = [];
    for (const marca of marcas) {
        if (filtradas.length === 0 || marca.pos - filtradas[filtradas.length - 1].pos > 5) {
            filtradas.push(marca);
        }
    }

    const blocos = [];
    for (let i = 0; i < filtradas.length; i++) {
        const ini = filtradas[i].pos;
        const fim = i + 1 < filtradas.length ? filtradas[i + 1].pos : texto.length;
        const b = texto.slice(ini, fim).trim();
        if (b) blocos.push(b);
    }
    return blocos;
}

const RE_ALT_ESTRITA = /^[ \t]*(?:[-–—•*]\s+|\bo\s+)?(?:\(?\s*([a-e])\s*[.)\]]\s*)(.*)$/;
const RE_ROTULO_OPCOES = /^[ \t]*(?:Op[çc][õo]es|Alternativas|Escolha\s+uma\s+op[çc][ãa]o|Assinale\s+a\s+alternativa)[ \t]*:?[ \t]*$/i;

function processarBloco(bloco) {
    let respostaCorreta = null;
    let respostaAluno = null;
    let temStatusCorreto = false;
    let m;

    const padroesGabarito = [
        /Resposta\s+correta\s*\(gabarito\)\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+correta\s*:\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Gabarito\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
    ];
    for (const re of padroesGabarito) {
        if (respostaCorreta === null && (m = bloco.match(re))) {
            respostaCorreta = m[1].toLowerCase().charCodeAt(0) - 97;
        }
    }
    const padroesAluno = [
        /Resposta\s+correta\s*\(marcada\s+pelo\s+aluno\)\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+marcada\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+do\s+aluno\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Sua\s+resposta\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
    ];
    for (const re of padroesAluno) {
        if (respostaAluno === null && (m = bloco.match(re))) {
            respostaAluno = m[1].toLowerCase().charCodeAt(0) - 97;
        }
    }
    if (/(?:^|\n)[ \t]*(?:\*\*)?Correto(?:\*\*)?[ \t]*$/im.test(bloco)) temStatusCorreto = true;
    if (/Status\s*:\s*Correto/i.test(bloco)) temStatusCorreto = true;
    if (/\(Correto\s*[-–—]/i.test(bloco) || /Correto\s*[-–—]\s*Atingiu/i.test(bloco)) temStatusCorreto = true;

    const linhasFiltradas = bloco.split('\n').filter(linha => {
        const l = linha.trim();
        if (!l) return true;
        if (/^\s*(?:Resposta\s+(?:correta|marcada|do\s+aluno)|Gabarito|Sua\s+resposta)(?:\s*\([^)]*\))?\s*:/i.test(l)) return false;
        if (/^\s*\*?\*?Status\s*:/i.test(l)) return false;
        if (/^\s*\*?\*?Item\s+(?:Inv[áa]lida|V[áa]lida)/i.test(l)) return false;
        if (/^\s*\*?\*?Atingiu\s+[\d.,]+\s+de\s+[\d.,]+/i.test(l)) return false;
        if (/^\s*\*?\*?Observa[çc][ãa]o/i.test(l)) return false;
        if (/^\s*\*?\*?Correto\s*\*?\*?\s*$/i.test(l)) return false;
        if (/^\s*\*?\*?Incorreto\s*\*?\*?\s*$/i.test(l)) return false;
        if (/^=+\s*Page\s+\d+\s*=+[ \t]*$/i.test(l)) return false;
        return true;
    });
    bloco = linhasFiltradas.join('\n');

    bloco = bloco.replace(/^[ \t]*(?:#+[ \t]*)?(?:\*\*)?[ \t]*(?:📝[ \t]*)?(?:QUEST[ÃA]O|Quest[ãa]o|Quesito|Q)[ \t]*[:.\-–—]?[ \t]*\d{1,4}[^\n]*\n*/i, '');
    bloco = bloco.replace(/^[ \t]*(?:\*\*)?[ \t]*Enunciado[ \t]*(?:\*\*)?[ \t]*:?[ \t]*\\?[ \t]*/i, '');

    const linhas = bloco.split('\n');
    let idxRotulo = -1;
    for (let i = 0; i < linhas.length; i++) {
        if (RE_ROTULO_OPCOES.test(linhas[i])) { idxRotulo = i; break; }
    }

    let idxPrimeiraAlt = -1;

    if (idxRotulo !== -1) {
        for (let i = idxRotulo + 1; i < linhas.length; i++) {
            if (RE_ALT_ESTRITA.test(linhas[i])) { idxPrimeiraAlt = i; break; }
        }
    }

    if (idxPrimeiraAlt === -1) {
        for (let i = 0; i < linhas.length; i++) {
            if (!RE_ALT_ESTRITA.test(linhas[i])) continue;
            const letraIni = linhas[i].match(RE_ALT_ESTRITA)[1];
            if (letraIni !== 'a') continue;
            let consecutivas = 1;
            let ultimaLetra = 'a';
            for (let k = i + 1; k < linhas.length && k < i + 40; k++) {
                const mk = linhas[k].match(RE_ALT_ESTRITA);
                if (mk) {
                    const letraK = mk[1];
                    if (letraK.charCodeAt(0) === ultimaLetra.charCodeAt(0) + 1) {
                        consecutivas++; ultimaLetra = letraK;
                    }
                }
            }
            if (consecutivas >= 4) { idxPrimeiraAlt = i; break; }
        }
    }

    if (idxPrimeiraAlt === -1) return null;

    let fimEnunciado = idxRotulo !== -1 && idxRotulo < idxPrimeiraAlt ? idxRotulo : idxPrimeiraAlt;
    let enunciado = linhas.slice(0, fimEnunciado).join('\n').trim();
    enunciado = enunciado.replace(/^[ \t]*(?:\*\*)?[ \t]*Enunciado[ \t]*(?:\*\*)?[ \t]*:?[ \t]*\\?[ \t]*/i, '');
    enunciado = enunciado.replace(/\n{3,}/g, '\n\n').trim();

    const alternativas = [];
    let altAtual = null;

    for (let i = idxPrimeiraAlt; i < linhas.length; i++) {
        const linha = linhas[i];
        const mAlt = linha.match(RE_ALT_ESTRITA);
        if (mAlt) {
            if (altAtual !== null) alternativas.push(altAtual);
            altAtual = mAlt[2].trim();
        } else if (altAtual !== null) {
            const t = linha.trim();
            if (!t) continue;
            if (/^\s*\*?\*?(?:Resposta|Gabarito|Status|Item\s+Inv|Atingiu|Observa|QUEST[ÃA]O|Quest[ãa]o|Escolha\s+uma)/i.test(t)) break;
            altAtual += ' ' + t;
        }
    }
    if (altAtual !== null) alternativas.push(altAtual);

    const altsLimpos = [];
    for (const alt of alternativas) {
        const temCorreta = /✅|✔|✓|\(CORRETA\)|\(Correta\)|\(Resposta\s+correta[^)]*\)|\[CORRETA\]|\(Gabarito\)|\bCORRETA\b/i.test(alt);
        const temAluno = /\(Resposta\s+marcada[^)]*\)|\(Marcada[^)]*\)|\(marcada\s+pelo\s+aluno\)|\(Sua\s+resposta[^)]*\)|\(Resposta\s+do\s+aluno[^)]*\)/i.test(alt);
        const temX = /[ \t]+X[ \t]*$/.test(alt);

        let textoLimpo = alt
            .replace(/\s*✅\s*/g, ' ').replace(/\s*✔\s*/g, ' ').replace(/\s*✓\s*/g, ' ')
            .replace(/\s*\(CORRETA\)\s*/gi, ' ').replace(/\s*\(Correta\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+correta[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+marcada[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Marcada[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(marcada\s+pelo\s+aluno\)\s*/gi, ' ')
            .replace(/\s*\(Sua\s+resposta[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+do\s+aluno[^)]*\)\s*/gi, ' ')
            .replace(/\s*\[CORRETA\]\s*/gi, ' ').replace(/\s*\(Gabarito\)\s*/gi, ' ')
            .replace(/[ \t]+X[ \t]*$/, '')
            .replace(/[✅❌✓✗☑️📌⚠️📝✔]/g, '')
            .replace(/\s+/g, ' ').trim();

        if (textoLimpo) {
            altsLimpos.push(textoLimpo);
            const iAlt = altsLimpos.length - 1;
            if (temCorreta && respostaCorreta === null) respostaCorreta = iAlt;
            if (temAluno && respostaAluno === null) respostaAluno = iAlt;
            if (temX && respostaAluno === null) respostaAluno = iAlt;
        }
    }

    if (respostaCorreta === null && respostaAluno !== null && temStatusCorreto) {
        respostaCorreta = respostaAluno;
    }

    if (respostaCorreta === null) {
        const mencoes = [...bloco.matchAll(/Alternativa\s+\(?([a-eA-E])\)?/gi)].map(x => x[1].toLowerCase().charCodeAt(0) - 97);
        const unicas = [...new Set(mencoes)].filter(x => x >= 0 && x < 5);
        if (unicas.length === 1) respostaCorreta = unicas[0];
        else if (unicas.length > 1 && respostaAluno !== null) {
            const outra = unicas.find(u => u !== respostaAluno);
            if (outra !== undefined) respostaCorreta = outra;
        }
    }

    if (!enunciado || altsLimpos.length < 2) return null;
    if (respostaCorreta === null || respostaCorreta >= altsLimpos.length) return null;

    return {
        enunciado,
        alternativas: altsLimpos,
        respostaCorreta,
        respostaAluno: (respostaAluno !== null && respostaAluno < altsLimpos.length) ? respostaAluno : null
    };
}

function parseQuestoes(textoOriginal) {
    let texto = String(textoOriginal || '');
    if (!texto.trim()) return [];
    texto = limparTexto(texto);
    texto = removerLixoFonte(texto);
    texto = texto.replace(/\n{3,}/g, '\n\n').trim();

    let blocos = encontrarBlocos(texto);
    if (blocos.length === 0) blocos = [texto];

    const questoes = [];
    for (const bloco of blocos) {
        const q = processarBloco(bloco);
        if (q) questoes.push(q);
    }
    return questoes;
}

/* ============================================================
   COLAR TEXTO
   ============================================================ */
function toggleFormColar() {
    const form = document.getElementById('formColar');
    const imp = document.getElementById('formImport');
    const man = document.getElementById('formQuestao');
    if (imp) imp.style.display = 'none';
    if (man) man.style.display = 'none';
    editandoQuestaoId = null; editandoPreviewIdx = null;

    if (form.style.display === 'block') {
        form.style.display = 'none';
        document.getElementById('previewColar').innerHTML = '';
        document.getElementById('textoColar').value = '';
        importPreview = [];
    } else {
        form.style.display = 'block';
        document.getElementById('previewColar').innerHTML = '';
        importPreview = [];
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => document.getElementById('textoColar').focus(), 100);
    }
}

function processarTextoColado() {
    const ta = document.getElementById('textoColar');
    const preview = document.getElementById('previewColar');
    const texto = ta.value;
    if (!texto || !texto.trim()) {
        preview.innerHTML = '<div class="alert-box alert-error">⚠️ Cole algum texto antes de processar.</div>';
        return;
    }
    const questoes = parseQuestoes(texto);
    if (questoes.length === 0) {
        preview.innerHTML = '<div class="alert-box alert-error">⚠️ Não consegui reconhecer nenhuma questão nesse texto.<br><br>Dica: o texto precisa ter as alternativas marcadas com <b>a.</b>, <b>b.</b>, <b>c.</b>... e (de preferência) um gabarito tipo <b>Resposta correta: d</b> ou <b>✅</b> na alternativa certa.</div>';
        return;
    }
    importPreview = questoes;
    editandoPreviewIdx = null;
    renderPreviewColar();
}

function renderPreviewColar() {
    const box = document.getElementById('previewColar');
    if (importPreview.length === 0) { box.innerHTML = ''; return; }
    box.innerHTML = `
        <div class="alert-box alert-success">✅ ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''} reconhecida${importPreview.length > 1 ? 's' : ''}! Confira abaixo antes de salvar.</div>
        <div class="preview-lista">${importPreview.map((q, i) => htmlPreviewItem(q, i)).join('')}</div>
        <div class="form-actions">
            <button class="btn btn-success" onclick="confirmarImport()">💾 Salvar ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''}</button>
            <button class="btn btn-cinza" onclick="cancelarColar()">Cancelar</button>
        </div>
    `;
}

function cancelarColar() {
    importPreview = []; editandoPreviewIdx = null;
    const prev = document.getElementById('previewColar');
    const form = document.getElementById('formColar');
    const ta = document.getElementById('textoColar');
    if (prev) prev.innerHTML = '';
    if (form) form.style.display = 'none';
    if (ta) ta.value = '';
}

/* ============================================================
   LEITURA DE ARQUIVOS
   ============================================================ */
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

async function lerArquivoImport(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;
    const preview = document.getElementById('previewImport');
    preview.innerHTML = `<div class="alert-box alert-success">⏳ Lendo ${files.length} arquivo${files.length > 1 ? 's' : ''}...</div>`;
    let todasQuestoes = [];
    const erros = [];
    for (const file of files) {
        const ext = file.name.split('.').pop().toLowerCase();
        try {
            let texto = '';
            if (ext === 'txt') texto = await lerTxt(file);
            else if (ext === 'docx') texto = await lerDocx(file);
            else if (ext === 'pdf') texto = await lerPdf(file);
            else if (ext === 'xls' || ext === 'xlsx') texto = await lerXls(file);
            else if (ext === 'doc') throw new Error('Formato .doc não suportado. Salve como .docx.');
            else if (ext === 'csv') texto = await lerTxt(file);
            else throw new Error(`Formato ".${ext}" não suportado.`);
            if (!texto.trim()) throw new Error('Nenhum texto encontrado.');
            const questoes = parseQuestoes(texto);
            todasQuestoes = todasQuestoes.concat(questoes);
        } catch (err) {
            console.error(file.name, err);
            erros.push(`${file.name}: ${err.message}`);
        }
    }
    if (erros.length > 0) alert('⚠️ Alguns arquivos falharam:\n\n' + erros.join('\n'));
    if (todasQuestoes.length === 0) {
        preview.innerHTML = `<div class="alert-box alert-error">⚠️ Nenhuma questão reconhecida nos arquivos selecionados.</div>`;
        event.target.value = '';
        return;
    }
    importPreview = todasQuestoes;
    editandoPreviewIdx = null;
    renderPreviewImport();
    event.target.value = '';
}

function lerTxt(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = () => reject(new Error('Falha ao ler .txt'));
        reader.readAsText(file, 'UTF-8');
    });
}
function lerDocx(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                if (!window.mammoth) throw new Error('mammoth.js não carregou.');
                const r = await mammoth.extractRawText({ arrayBuffer: e.target.result });
                resolve(r.value);
            } catch (err) { reject(new Error('Erro ao ler .docx: ' + err.message)); }
        };
        reader.onerror = () => reject(new Error('Falha ao ler .docx'));
        reader.readAsArrayBuffer(file);
    });
}
async function lerPdf(file) {
    if (!window.pdfjsLib) throw new Error('pdf.js não carregou.');
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let textoFinal = '';
    for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const linhas = {};
        content.items.forEach(item => {
            const y = Math.round(item.transform[5]);
            if (!linhas[y]) linhas[y] = [];
            linhas[y].push({ x: item.transform[4], str: item.str });
        });
        const ys = Object.keys(linhas).map(Number).sort((a, b) => b - a);
        for (const y of ys) {
            const itens = linhas[y].sort((a, b) => a.x - b.x);
            const linha = itens.map(i => i.str).join(' ').trim();
            if (linha) textoFinal += linha + '\n';
        }
        textoFinal += '\n';
    }
    return textoFinal;
}
async function lerXls(file) {
    if (!window.XLSX) throw new Error('SheetJS não carregou.');
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    let textoFinal = '';
    for (const nomeAba of workbook.SheetNames) {
        const sheet = workbook.Sheets[nomeAba];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (rows.length === 0) continue;
        let headerIdx = -1;
        for (let i = 0; i < Math.min(5, rows.length); i++) {
            const r = rows[i].map(c => String(c).toLowerCase());
            if (r.some(c => c.includes('enunciado') || c.includes('questão') || c.includes('questao'))) { headerIdx = i; break; }
        }
        if (headerIdx >= 0) {
            const col = {};
            rows[headerIdx].forEach((c, i) => {
                const h = String(c).toLowerCase().trim();
                if (h.includes('enunciado') || h === 'pergunta') col.enunciado = i;
                else if (h === 'a' || h.includes('alternativa a')) col.a = i;
                else if (h === 'b' || h.includes('alternativa b')) col.b = i;
                else if (h === 'c' || h.includes('alternativa c')) col.c = i;
                else if (h === 'd' || h.includes('alternativa d')) col.d = i;
                else if (h === 'e' || h.includes('alternativa e')) col.e = i;
                else if (h.includes('gabarito') || h.includes('resposta')) col.gabarito = i;
            });
            if (col.enunciado !== undefined && col.a !== undefined) {
                let n = 1;
                for (let i = headerIdx + 1; i < rows.length; i++) {
                    const row = rows[i];
                    const enunciado = String(row[col.enunciado] || '').trim();
                    if (!enunciado) continue;
                    const alts = ['a', 'b', 'c', 'd', 'e'].map(k => String(row[col[k]] ?? '').trim()).filter(x => x);
                    const gab = String(row[col.gabarito] ?? '').trim().toLowerCase().charAt(0);
                    textoFinal += `Questão ${n}\nEnunciado:\n${enunciado}\nOpções:\n`;
                    alts.forEach((a, j) => { textoFinal += `${String.fromCharCode(97 + j)}. ${a}\n`; });
                    if (gab) textoFinal += `Resposta correta: ${gab}\n`;
                    textoFinal += '\n';
                    n++;
                }
                continue;
            }
        }
        for (const row of rows) {
            const celulas = row.map(c => String(c).trim()).filter(c => c);
            if (celulas.length === 0) continue;
            textoFinal += celulas.join(' | ') + '\n';
        }
        textoFinal += '\n';
    }
    return textoFinal;
}

/* ============================================================
   IMPORTAÇÃO — Preview
   ============================================================ */
function toggleFormImport() {
    const form = document.getElementById('formImport');
    const man = document.getElementById('formQuestao');
    const col = document.getElementById('formColar');
    if (man) man.style.display = 'none';
    if (col) { col.style.display = 'none'; const pc = document.getElementById('previewColar'); if (pc) pc.innerHTML = ''; }
    editandoQuestaoId = null; editandoPreviewIdx = null;
    if (form.style.display === 'block') {
        form.style.display = 'none'; importPreview = [];
        document.getElementById('previewImport').innerHTML = '';
    } else {
        importPreview = []; document.getElementById('previewImport').innerHTML = '';
        form.style.display = 'block';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
function renderPreviewImport() {
    const box = document.getElementById('previewImport');
    if (importPreview.length === 0) {
        box.innerHTML = `<div class="alert-box alert-error">⚠️ Nenhuma questão reconhecida.</div><div class="form-actions"><button class="btn" onclick="adicionarPreviewItem(0)">➕ Adicionar questão manualmente</button></div>`;
        return;
    }
    box.innerHTML = `
        <div class="alert-box alert-success">✅ ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''} reconhecida${importPreview.length > 1 ? 's' : ''}! Clique em ✏️ para editar o que precisar.</div>
        <div class="preview-lista">${importPreview.map((q, i) => htmlPreviewItem(q, i)).join('')}</div>
        <div class="form-actions">
            <button class="btn btn-success" onclick="confirmarImport()">💾 Salvar ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''}</button>
            <button class="btn btn-cinza" onclick="cancelarImport()">Cancelar</button>
        </div>
    `;
}
function htmlPreviewItem(q, idx) {
    const emEdicao = editandoPreviewIdx === idx;
    if (!emEdicao) {
        return `
            <div class="preview-item">
                <div class="preview-header">
                    <strong>Questão ${idx + 1}</strong>
                    <div class="preview-botoes">
                        <button class="btn btn-sm btn-outline" onclick="editarPreviewItem(${idx})">✏️ Editar</button>
                        <button class="btn btn-sm btn-danger" onclick="removerPreviewItem(${idx})">🗑️</button>
                    </div>
                </div>
                <p class="preview-enun">${esc(q.enunciado)}</p>
                <ul class="preview-alts">
                    ${q.alternativas.map((a, j) => `
                        <li>
                            <strong>${letra(j)})</strong> ${esc(a)}
                            ${j === q.respostaCorreta ? '<span class="alt-tag-ok-inline">✓ Gabarito</span>' : ''}
                            ${q.respostaAluno !== null && q.respostaAluno !== undefined && j === q.respostaAluno && j !== q.respostaCorreta ? '<span class="alt-tag-ok-inline" style="color:#e74c3c">✗ Sua resposta</span>' : ''}
                        </li>
                    `).join('')}
                </ul>
                <button class="btn-add-inline" onclick="adicionarPreviewItem(${idx + 1})">➕ Adicionar questão aqui</button>
            </div>
        `;
    }
    return `
        <div class="preview-item preview-item-edicao">
            <div class="preview-header">
                <strong>✏️ Editando Questão ${idx + 1}</strong>
                <div class="preview-botoes"><button class="btn btn-sm btn-success" onclick="fecharEdicaoPreview()">💾 Concluir</button></div>
            </div>
            <label class="preview-label">Enunciado:</label>
            <textarea class="preview-input preview-textarea" onchange="atualizarPreview(${idx}, 'enunciado', this.value)">${esc(q.enunciado)}</textarea>
            <label class="preview-label">Alternativas:</label>
            ${q.alternativas.map((a, j) => {
                const isCorreta = j === q.respostaCorreta;
                return `<div class="preview-alt-row"><span class="preview-alt-letra">${letra(j)})</span><input type="text" class="preview-input" value="${esc(a)}" onchange="atualizarPreview(${idx}, 'alt${j}', this.value)">${isCorreta ? '<span class="alt-tag-ok-inline">✓ Gabarito</span>' : ''}</div>`;
            }).join('')}
            <label class="preview-label">Gabarito (resposta correta):</label>
            <div class="radio-row">
                ${q.alternativas.map((_, j) => {
                    const isCorreta = j === q.respostaCorreta;
                    return `<label><input type="radio" name="gab_${idx}" value="${j}" ${isCorreta ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaCorreta', ${j})"> ${letra(j)}</label>`;
                }).join('')}
            </div>
            <label class="preview-label">Sua resposta (opcional):</label>
            <div class="radio-row">
                <label><input type="radio" name="aluno_${idx}" value="" ${q.respostaAluno === null || q.respostaAluno === undefined ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaAluno', '')"> —</label>
                ${q.alternativas.map((_, j) => {
                    const isAluno = q.respostaAluno === j;
                    return `<label><input type="radio" name="aluno_${idx}" value="${j}" ${isAluno ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaAluno', ${j})"> ${letra(j)}</label>`;
                }).join('')}
            </div>
            <button class="btn-add-inline" onclick="adicionarPreviewItem(${idx + 1})">➕ Adicionar questão aqui</button>
        </div>
    `;
}
function atualizarPreview(idx, campo, valor) {
    const q = importPreview[idx]; if (!q) return;
    if (campo === 'enunciado') { q.enunciado = valor; }
    else if (campo === 'respostaCorreta') {
        q.respostaCorreta = parseInt(valor);
        const y = window.scrollY;
        if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
        else renderPreviewImport();
        window.scrollTo(0, y); return;
    }
    else if (campo === 'respostaAluno') { q.respostaAluno = (valor === '' || valor === null || valor === undefined) ? null : parseInt(valor); }
    else if (campo.startsWith('alt')) { const j = parseInt(campo.slice(3)); q.alternativas[j] = valor; }
}
function editarPreviewItem(idx) {
    editandoPreviewIdx = idx;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
    setTimeout(() => { const item = document.querySelector('.preview-item-edicao'); if (item) item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
function fecharEdicaoPreview() {
    editandoPreviewIdx = null;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
}
function removerPreviewItem(idx) {
    if (!confirm(`Remover a Questão ${idx + 1} do preview?`)) return;
    importPreview.splice(idx, 1);
    if (editandoPreviewIdx === idx) editandoPreviewIdx = null;
    else if (editandoPreviewIdx !== null && editandoPreviewIdx > idx) editandoPreviewIdx--;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
}
function adicionarPreviewItem(pos) {
    const questaoVazia = { enunciado: '', alternativas: ['', '', '', '', ''], respostaCorreta: 0, respostaAluno: null };
    importPreview.splice(pos, 0, questaoVazia);
    editandoPreviewIdx = pos;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
    setTimeout(() => { const item = document.querySelector('.preview-item-edicao'); if (item) item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
function confirmarImport() {
    if (importPreview.length === 0) return;
    for (let i = 0; i < importPreview.length; i++) {
        const q = importPreview[i];
        if (!q.enunciado || !q.enunciado.trim()) { alert(`Questão ${i + 1}: enunciado vazio.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
        if (!q.alternativas.every(a => a && a.trim())) { alert(`Questão ${i + 1}: tem alternativa vazia.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
        if (q.respostaCorreta === null || q.respostaCorreta === undefined || q.respostaCorreta >= q.alternativas.length) { alert(`Questão ${i + 1}: marque o gabarito.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
    }
    const n = DB.addQuestoesEmLote(view.discId, view.ativId, importPreview);
    importPreview = []; editandoPreviewIdx = null;
    alert(`✅ ${n} questão${n > 1 ? 'ões' : ''} importada${n > 1 ? 's' : ''}!`);
    render();
}
function cancelarImport() {
    importPreview = []; editandoPreviewIdx = null;
    const prev = document.getElementById('previewImport');
    const form = document.getElementById('formImport');
    if (prev) prev.innerHTML = '';
    if (form) form.style.display = 'none';
}

/* ---------- Ações: Disciplina ---------- */
function adicionarDisciplina() {
    const input = document.getElementById('novaDisciplina');
    const nome = input.value.trim();
    if (!nome) return alert('Digite o nome da disciplina.');
    DB.addDisciplina(nome); render();
}
function abrirDisciplina(id) { irPara({ tipo: 'disciplina', discId: id }); }
function excluirDisciplina(id) {
    const d = DB.getDisciplina(id);
    if (!confirm(`Excluir a disciplina "${d.nome}" e todas as suas atividades?`)) return;
    DB.excluirDisciplina(id); render();
}

/* ---------- Ações: Atividade ---------- */
function adicionarAtividade() {
    const input = document.getElementById('novaAtividade');
    const nome = input.value.trim();
    if (!nome) return alert('Digite o nome da atividade.');
    DB.addAtividade(view.discId, nome); render();
}
function abrirAtividade(ativId) { irPara({ tipo: 'atividade', discId: view.discId, ativId }); }
function excluirAtividade(ativId) {
    const a = DB.getAtividade(view.discId, ativId);
    if (!confirm(`Excluir a atividade "${a.nome}" e todas as suas questões?`)) return;
    DB.excluirAtividade(view.discId, ativId); render();
}

/* ---------- Ações: Questão ---------- */
function fecharFormQuestao() {
    const form = document.getElementById('formQuestao');
    if (form) form.style.display = 'none';
    editandoQuestaoId = null; limparFormQuestao();
}
function toggleFormQuestao(questaoId = null) {
    const form = document.getElementById('formQuestao');
    const formImp = document.getElementById('formImport');
    const formCol = document.getElementById('formColar');
    if (formImp) { formImp.style.display = 'none'; const pi = document.getElementById('previewImport'); if (pi) pi.innerHTML = ''; }
    if (formCol) { formCol.style.display = 'none'; const pc = document.getElementById('previewColar'); if (pc) pc.innerHTML = ''; }
    importPreview = []; editandoPreviewIdx = null;
    const titulo = form.querySelector('h3');
    if (questaoId) {
        const q = DB.getQuestao(view.discId, view.ativId, questaoId);
        if (!q) return;
        editandoQuestaoId = questaoId;
        titulo.textContent = '✏️ Editar Questão';
        document.getElementById('qEnunciado').value = q.enunciado;
        for (let i = 0; i < NUM_ALTS; i++) document.getElementById('alt' + i).value = q.alternativas[i] || '';
        document.querySelectorAll('input[name="correta"], input[name="aluno"]').forEach(r => r.checked = false);
        const rc = document.querySelector(`input[name="correta"][value="${q.respostaCorreta}"]`);
        if (rc) rc.checked = true;
        if (q.respostaAluno !== null && q.respostaAluno !== undefined) {
            const ra = document.querySelector(`input[name="aluno"][value="${q.respostaAluno}"]`);
            if (ra) ra.checked = true;
        }
        form.style.display = 'block'; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
        if (form.style.display === 'block') { fecharFormQuestao(); }
        else {
            editandoQuestaoId = null;
            titulo.textContent = '➕ Nova Questão (manual)';
            limparFormQuestao();
            form.style.display = 'block'; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}
function limparFormQuestao() {
    document.getElementById('qEnunciado').value = '';
    for (let i = 0; i < NUM_ALTS; i++) document.getElementById('alt' + i).value = '';
    document.querySelectorAll('input[name="correta"], input[name="aluno"]').forEach(r => r.checked = false);
}
function salvarQuestao() {
    const enunciado = document.getElementById('qEnunciado').value.trim();
    const alternativas = [];
    for (let i = 0; i < NUM_ALTS; i++) alternativas.push(document.getElementById('alt' + i).value.trim());
    while (alternativas.length > 2 && !alternativas[alternativas.length - 1]) alternativas.pop();
    const radioCorreta = document.querySelector('input[name="correta"]:checked');
    const radioAluno = document.querySelector('input[name="aluno"]:checked');
    if (!enunciado) return alert('Preencha o enunciado da questão.');
    if (alternativas.length < 2) return alert('Preencha pelo menos 2 alternativas.');
    if (alternativas.some(a => !a)) return alert('Preencha todas as alternativas usadas (sem buracos no meio).');
    if (!radioCorreta) return alert('Marque a resposta CORRETA.');
    if (parseInt(radioCorreta.value) >= alternativas.length) return alert('O gabarito aponta para uma alternativa vazia.');
    if (radioAluno && parseInt(radioAluno.value) >= alternativas.length) return alert('Sua resposta aponta para uma alternativa vazia.');
    const dados = { enunciado, alternativas, respostaCorreta: parseInt(radioCorreta.value), respostaAluno: radioAluno ? parseInt(radioAluno.value) : null };
    if (editandoQuestaoId) {
        const q = DB.getQuestao(view.discId, view.ativId, editandoQuestaoId);
        Object.assign(q, dados); DB.salvar(); editandoQuestaoId = null;
    } else { DB.addQuestao(view.discId, view.ativId, dados); }
    render();
}
function excluirQuestao(qId) {
    if (!confirm('Excluir esta questão?')) return;
    DB.excluirQuestao(view.discId, view.ativId, qId); render();
}
function marcarResposta(qId, altIdx) {
    const q = DB.getQuestao(view.discId, view.ativId, qId); if (!q) return;
    if (q.respostaAluno !== null && q.respostaAluno !== undefined) return;
    q.respostaAluno = altIdx; DB.salvar(); render();
}
function limparResposta(qId) {
    const q = DB.getQuestao(view.discId, view.ativId, qId); if (!q) return;
    q.respostaAluno = null; DB.salvar(); render();
}

/* ============================================================
   BUSCA
   ============================================================ */
function normalizarTexto(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const STOPWORDS_BUSCA = new Set(['de','da','do','das','dos','a','o','as','os','e','em','um','uma','para','com','por','no','na','nos','nas','que','se','ao','aos','the','of','and','to','in','is','it','on','for','with']);
function tokenizar(texto) {
    const t = normalizarTexto(texto);
    return new Set(t.split(' ').filter(p => p.length > 2 && !STOPWORDS_BUSCA.has(p) && !/^\d+$/.test(p)));
}
function similaridadeDice(setA, setB) {
    if (setA.size === 0 || setB.size === 0) return 0;
    let inter = 0;
    for (const t of setA) if (setB.has(t)) inter++;
    return (2 * inter) / (setA.size + setB.size);
}

// NOVA FUNÇÃO: Limpar busca
function limparBusca() {
    const input = document.getElementById('textoBusca');
    const box = document.getElementById('resultadoBusca');
    if (input) {
        input.value = '';
        input.focus();
    }
    if (box) box.innerHTML = '';
}

function buscarQuestao() {
    const input = document.getElementById('textoBusca');
    const box = document.getElementById('resultadoBusca');
    const filtroEl = document.getElementById('filtroDisciplina');
    const filtroDiscId = filtroEl ? filtroEl.value : '';
    const texto = input.value;
    if (!texto || !texto.trim()) { box.innerHTML = '<div class="alert-box alert-error">⚠️ Cole o texto de uma questão para buscar.</div>'; return; }
    const tokensAlvo = tokenizar(texto);
    if (tokensAlvo.size === 0) { box.innerHTML = '<div class="alert-box alert-error">⚠️ Texto muito curto ou sem palavras relevantes.</div>'; return; }
    const matches = [];
    let totalQuestoes = 0;
    for (const d of DB.disciplinas) {
        if (filtroDiscId && d.id !== filtroDiscId) continue;
        for (const a of d.atividades) {
            for (const q of a.questoes) {
                totalQuestoes++;
                const tokensEnun = tokenizar(q.enunciado);
                const tokensFull = tokenizar(q.enunciado + ' ' + q.alternativas.join(' '));
                const score = Math.max(similaridadeDice(tokensAlvo, tokensEnun), similaridadeDice(tokensAlvo, tokensFull));
                if (score >= 0.25) matches.push({ disc: d, ativ: a, q, score });
            }
        }
    }
    if (totalQuestoes === 0) {
        if (filtroDiscId) box.innerHTML = '<div class="alert-box alert-error">📭 Essa disciplina ainda não tem questões.</div>';
        else box.innerHTML = '<div class="alert-box alert-error">📭 Você ainda não tem questões salvas.</div>';
        return;
    }
    matches.sort((x, y) => y.score - x.score);
    const top = matches.slice(0, 5);
    if (top.length === 0) { box.innerHTML = `<div class="alert-box alert-error">❌ Nenhuma questão parecida (busquei entre ${totalQuestoes} questões).</div>`; return; }
    box.innerHTML = `<div class="alert-box alert-success">✅ ${top.length} resultado${top.length > 1 ? 's' : ''} entre ${totalQuestoes} questões:</div>${top.map(m => htmlResultadoBusca(m)).join('')}`;
}
function htmlResultadoBusca(m) {
    const q = m.q;
    const pct = Math.round(m.score * 100);
    const pctCls = pct >= 70 ? 'badge-ok' : (pct >= 45 ? 'badge-neutral' : 'badge-bad');
    const correta = q.alternativas[q.respostaCorreta] || '';
    return `
        <div class="resultado-busca">
            <div class="resultado-header">
                <span class="badge ${pctCls}">${pct}% similar</span>
                <span class="resultado-local">${esc(m.disc.nome)} › ${esc(m.ativ.nome)}</span>
                <button class="btn btn-sm btn-outline" onclick="irParaQuestao('${m.disc.id}', '${m.ativ.id}', '${q.id}')">Abrir questão</button>
            </div>
            <p class="resultado-enun">${esc(q.enunciado)}</p>
            <div class="resultado-resposta"><strong>✅ Resposta correta:</strong> <span class="letra-gabarito">${letra(q.respostaCorreta)})</span> ${esc(correta)}</div>
        </div>
    `;
}
function irParaQuestao(discId, ativId, qId) {
    irPara({ tipo: 'atividade', discId, ativId });
    setTimeout(() => {
        const el = document.getElementById('q-' + qId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.transition = 'box-shadow 0.3s';
            el.style.boxShadow = '0 0 0 3px #2196f3';
            setTimeout(() => { el.style.boxShadow = ''; }, 2200);
        }
    }, 120);
}

/* ============================================================
   RENDER: Home
   ============================================================ */
function htmlHome() {
    const temDisc = DB.disciplinas.length > 0;
    const fsOk = FolderSync.disponivel;
    const fsAtivo = !!FolderSync.handle;

    if (typeof htmlHome._discFiltro === 'undefined') htmlHome._discFiltro = '';

    let faixaPasta = '';
    if (!fsOk) {
        faixaPasta = `<div class="alert-box alert-error">⚠️ Seu navegador não suporta salvar em pasta. Use <b>Chrome, Edge ou Opera no PC</b>. Os dados continuam salvos no navegador.</div>`;
    } else if (fsAtivo) {
        faixaPasta = `
            <div class="alert-box alert-success" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span>📁 Salvando na pasta: <b>${esc(FolderSync.nomePasta)}</b> <span style="color:#888;font-size:0.85em;">(arquivo <code>aprovai_dados.json</code>)</span></span>
                <button class="btn btn-sm btn-cinza" onclick="FolderSync.desconectar()">Desconectar</button>
            </div>`;
    } else {
        faixaPasta = `
            <div class="alert-box" style="background:#fff3cd;color:#856404;border:1px solid #ffeaa7;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span>💾 <b>Recomendado:</b> salve numa pasta do seu PC pra não perder se limpar o navegador.</span>
                <button class="btn btn-sm" onclick="FolderSync.escolherPasta()">📁 Escolher pasta</button>
            </div>`;
    }

    return `
        ${faixaPasta}
        <div class="busca-box">
            <textarea id="textoBusca" placeholder="Cole aqui o texto da questão para buscar..." onkeydown="if(event.ctrlKey && event.key==='Enter') buscarQuestao(); if(event.key==='Escape') limparBusca()"></textarea>
            <div class="busca-rodape">
                <select id="filtroDisciplina" class="busca-select" onchange="htmlHome._discFiltro = this.value">
                    <option value="">Todas as disciplinas</option>
                    ${DB.disciplinas.map(d => `
                        <option value="${d.id}" ${htmlHome._discFiltro === d.id ? 'selected' : ''}>${esc(d.nome)}</option>
                    `).join('')}
                </select>
                <div class="busca-acoes">
                    <button class="btn btn-cinza" onclick="limparBusca()" title="Limpar o texto e o resultado da busca">🧹 Limpar</button>
                    <button class="btn" onclick="buscarQuestao()">🔍 Buscar Resposta</button>
                </div>
            </div>
        </div>
        <div id="resultadoBusca"></div>
        <div class="inline-form">
            <input type="text" id="novaDisciplina" placeholder="Nome da disciplina" onkeydown="if(event.key==='Enter') adicionarDisciplina()">
            <button class="btn" onclick="adicionarDisciplina()">➕ Adicionar</button>
        </div>
        ${!temDisc ? emptyState('📚', 'Nenhuma disciplina cadastrada', 'Adicione uma disciplina acima para começar.') : `
            <div class="lista">
                ${DB.disciplinas.map(d => {
                    const totalAtiv = d.atividades.length;
                    const totalQdisc = d.atividades.reduce((s, a) => s + a.questoes.length, 0);
                    return `
                        <div class="card card-disciplina" onclick="abrirDisciplina('${d.id}')">
                            <div class="card-info">
                                <h3>📘 ${esc(d.nome)}</h3>
                                <p>${totalAtiv} atividade${totalAtiv !== 1 ? 's' : ''} · ${totalQdisc} questão${totalQdisc !== 1 ? 'ões' : ''}</p>
                            </div>
                            <div class="card-actions">
                                <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); excluirDisciplina('${d.id}')">🗑️</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `}
    `;
}

/* ============================================================
   RENDER: Disciplina
   ============================================================ */
function htmlDisciplina() {
    const d = DB.getDisciplina(view.discId);
    if (!d) { setTimeout(() => irPara({ tipo: 'home' }), 0); return ''; }
    return `
        <div class="disciplina-card-unico">
            <div class="disciplina-topo">
                <h2>📘 ${esc(d.nome)}</h2>
                <button class="btn btn-outline btn-sm" onclick="irPara({tipo:'home'})">← Voltar</button>
            </div>
            <div class="disciplina-form-linha">
                <input type="text" id="novaAtividade" placeholder="Nome da atividade (ex: atividade 1 e 2)"
                       onkeydown="if(event.key==='Enter') adicionarAtividade()">
                <button class="btn" onclick="adicionarAtividade()">➕ Adicionar</button>
            </div>
            <div class="disciplina-lista-atividades">
                ${d.atividades.length === 0
                    ? '<p class="sem-atividade-texto">Nenhuma atividade cadastrada ainda.</p>'
                    : d.atividades.map(a => {
                        const s = calcStats(a);
                        const badgeCls = s.pctAcerto >= 60 ? 'badge-ok' : 'badge-bad';
                        return `
                            <div class="atividade-linha-interna" onclick="abrirAtividade('${a.id}')">
                                <div class="card-info">
                                    <h3>📝 ${esc(a.nome)}</h3>
                                    <p>${s.total} questões · ${s.acertos} acertos · ${s.erros} erros · ${s.emBranco} em branco</p>
                                </div>
                                <div class="card-actions">
                                    ${s.respondidas > 0 ? `<span class="badge ${badgeCls}">${s.acertos}/${s.total} (${s.pctAcerto}%)</span>` : ''}
                                    <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); excluirAtividade('${a.id}')">🗑️</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
            </div>
        </div>
    `;
}

/* ============================================================
   RENDER: Atividade
   ============================================================ */
function htmlAtividade() {
    const d = DB.getDisciplina(view.discId);
    const a = DB.getAtividade(view.discId, view.ativId);
    if (!d || !a) { setTimeout(() => irPara({ tipo: 'home' }), 0); return ''; }
    const s = calcStats(a);
    return `
        <div class="breadcrumb">
            <span class="link" onclick="irPara({tipo:'home'})">📚 Disciplinas</span>
            <span class="sep">›</span>
            <span class="link" onclick="abrirDisciplina('${d.id}')">${esc(d.nome)}</span>
            <span class="sep">›</span>
            <span class="atual">${esc(a.nome)}</span>
        </div>
        <div class="page-header">
            <h2>📝 ${esc(a.nome)}</h2>
            <p class="page-sub">${esc(d.nome)}</p>
        </div>
        ${s.total > 0 ? `
            <div class="stats-grid">
                <div class="stat-card"><h3>${s.total}</h3><p>Questões</p></div>
                <div class="stat-card verde"><h3>${s.acertos}</h3><p>Acertos</p></div>
                <div class="stat-card vermelho"><h3>${s.erros}</h3><p>Erros</p></div>
                <div class="stat-card azul"><h3>${s.pctAcerto}%</h3><p>Aproveitamento</p></div>
            </div>
        ` : ''}
        <div class="btns-row">
            <button class="btn" onclick="toggleFormColar()">📋 Colar Questões</button>
            <button class="btn btn-outline" onclick="toggleFormImport()">📥 Importar Arquivo</button>
            <button class="btn btn-outline" onclick="toggleFormQuestao()">➕ Adicionar Manual</button>
        </div>
        <div id="formColar" class="form-questao" style="display:none;">
            <h3>📋 Colar Questões</h3>
            <div class="form-group">
                <label>Cole aqui o texto da(s) questão(ões) — uma ou várias de uma vez:</label>
                <textarea id="textoColar" class="preview-textarea" style="min-height:200px;" placeholder="Cole aqui o texto copiado do Moodle, Word, PDF, etc.&#10;&#10;Exemplo:&#10;Questão 1&#10;Enunciado: ...&#10;Opções:&#10;a. ...&#10;b. ...&#10;c. ...&#10;d. ...&#10;e. ...&#10;Resposta correta: d"></textarea>
                <p class="hint">Funciona com 1 questão ou com várias de uma vez. O gabarito pode vir como <b>Resposta correta: d</b>, <b>✅</b> ou <b>(CORRETA)</b>.</p>
            </div>
            <div class="form-actions">
                <button class="btn btn-success" onclick="processarTextoColado()">🔍 Processar</button>
                <button class="btn btn-cinza" onclick="cancelarColar()">Cancelar</button>
            </div>
            <div id="previewColar" style="margin-top:20px;"></div>
        </div>
        <div id="formImport" class="form-questao" style="display:none;">
            <h3>📥 Importar Arquivo</h3>
            <div class="form-group">
                <label>Selecione um ou mais arquivos (.txt, .docx, .pdf, .xls, .xlsx, .csv):</label>
                <input type="file" id="arquivoImport" accept=".txt,.docx,.pdf,.xls,.xlsx,.csv" multiple onchange="lerArquivoImport(event)">
                <p class="hint">PDFs escaneados não funcionam. Segure Ctrl para vários.</p>
            </div>
            <div id="previewImport"></div>
        </div>
        <div id="formQuestao" class="form-questao" style="display:none;">
            <h3>➕ Nova Questão (manual)</h3>
            <div class="form-group">
                <label>Enunciado:</label>
                <textarea id="qEnunciado" placeholder="Digite o enunciado..."></textarea>
            </div>
            <div class="form-group">
                <label>Alternativas:</label>
                ${[0, 1, 2, 3, 4].map(i => `<div class="alt-input"><span class="alt-letra">${letra(i)})</span><input type="text" id="alt${i}" placeholder="Alternativa ${letra(i)}"></div>`).join('')}
            </div>
            <div class="form-group">
                <label>✅ Resposta CORRETA:</label>
                <div class="radio-row">${[0, 1, 2, 3, 4].map(i => `<label><input type="radio" name="correta" value="${i}"> ${letra(i)}</label>`).join('')}</div>
            </div>
            <div class="form-group">
                <label>✍️ Sua resposta (opcional):</label>
                <div class="radio-row">${[0, 1, 2, 3, 4].map(i => `<label><input type="radio" name="aluno" value="${i}"> ${letra(i)}</label>`).join('')}</div>
            </div>
            <div class="form-actions">
                <button class="btn btn-success" onclick="salvarQuestao()">💾 Salvar</button>
                <button class="btn btn-cinza" onclick="fecharFormQuestao()">Cancelar</button>
            </div>
        </div>
        ${s.total === 0
            ? emptyState('❓', 'Nenhuma questão cadastrada', 'Use "Colar Questões" para adicionar de uma vez.')
            : `<div class="lista">${a.questoes.map((q, idx) => htmlQuestaoCard(q, idx)).join('')}</div>`
        }
    `;
}

/* ============================================================
   RENDER: Card de Questão
   ============================================================ */
function htmlQuestaoCard(q, idx) {
    const respondida = q.respostaAluno !== null && q.respostaAluno !== undefined;
    const acertou = respondida && q.respostaAluno === q.respostaCorreta;
    let classe = 'nao-respondida';
    if (respondida) classe = acertou ? 'correta' : 'errada';
    const badge = !respondida
        ? '<span class="badge badge-neutral">⏳ Não respondida</span>'
        : (acertou ? '<span class="badge badge-ok">✅ Correta</span>' : '<span class="badge badge-bad">❌ Errada</span>');
    return `
        <div class="questao-card ${classe}" id="q-${q.id}">
            <div class="questao-header">
                <h4>Questão ${idx + 1}</h4>
                ${badge}
                <div class="questao-actions">
                    ${respondida ? `<button class="btn btn-sm btn-outline" onclick="limparResposta('${q.id}')" title="Desmarcar resposta para refazer">🔄</button>` : ''}
                    <button class="btn btn-sm btn-outline" onclick="toggleFormQuestao('${q.id}')" title="Editar questão">✏️</button>
                    <button class="btn btn-danger btn-sm" onclick="excluirQuestao('${q.id}')" title="Excluir questão">🗑️</button>
                </div>
            </div>
            <p class="enunciado">${esc(q.enunciado)}</p>
            <div class="alternativas">
                ${q.alternativas.map((alt, i) => {
                    const isCorreta = i === q.respostaCorreta;
                    const isAluno = respondida && i === q.respostaAluno;
                    let cls = '';
                    if (isCorreta) cls += ' alt-correta';
                    if (isAluno && !isCorreta) cls += ' alt-errada';
                    if (!respondida) cls += ' clickable';
                    let tag = '';
                    if (isCorreta && isAluno) tag = '<span class="alt-tag alt-tag-ok">✓ Correta · Sua resposta</span>';
                    else if (isCorreta) tag = '<span class="alt-tag alt-tag-ok">✓ Resposta correta</span>';
                    else if (isAluno) tag = '<span class="alt-tag alt-tag-bad">✗ Sua resposta</span>';
                    const click = !respondida ? `onclick="marcarResposta('${q.id}', ${i})"` : '';
                    return `<div class="alternativa${cls}" ${click}><span class="alt-letra">${letra(i)})</span><span class="alt-texto">${esc(alt)}</span>${tag}</div>`;
                }).join('')}
            </div>
            ${!respondida ? '<p class="hint">💡 Clique na alternativa que você respondeu.</p>' : ''}
        </div>
    `;
}

function emptyState(icone, titulo, sub) {
    return `<div class="empty-state"><div class="empty-icon">${icone}</div><h3>${esc(titulo)}</h3><p>${esc(sub)}</p></div>`;
}

/* ============================================================
   INICIALIZAÇÃO
   ============================================================ */
(async () => {
    try {
        await FolderSync.restaurar();
    } catch (e) {
        console.warn('Erro ao restaurar pasta:', e);
    }
    render();
=======
/* ============================================================
   aprovAI — Atividades EAD
   v6 — Colar + Importar + Salvar em pasta local + Filtro busca + Botão Limpar
   ============================================================ */

/* ============================================================
   FolderSync — Persistência em pasta local (File System Access API)
   ============================================================ */
const FolderSync = {
    handle: null,
    nomePasta: '',
    disponivel: typeof window.showDirectoryPicker === 'function',

    _idbAbrir() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open('aprovai_fs', 1);
            req.onupgradeneeded = () => req.result.createObjectStore('k');
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => reject(req.error);
        });
    },
    async _idbGet(chave) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readonly');
            const get = tx.objectStore('k').get(chave);
            get.onsuccess = () => resolve(get.result);
            get.onerror = () => reject(get.error);
        });
    },
    async _idbSet(chave, valor) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readwrite');
            const put = tx.objectStore('k').put(valor, chave);
            put.onsuccess = () => resolve();
            put.onerror = () => reject(put.error);
        });
    },
    async _idbDel(chave) {
        const db = await this._idbAbrir();
        return new Promise((resolve, reject) => {
            const tx = db.transaction('k', 'readwrite');
            const del = tx.objectStore('k').delete(chave);
            del.onsuccess = () => resolve();
            del.onerror = () => reject(del.error);
        });
    },

    async escolherPasta() {
        if (!this.disponivel) {
            alert('❌ Seu navegador não suporta salvar em pasta.\nUse Chrome, Edge ou Opera no PC.');
            return false;
        }
        try {
            const handle = await window.showDirectoryPicker({ mode: 'readwrite' });
            const perm = await handle.requestPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                alert('⚠️ Permissão negada.');
                return false;
            }
            this.handle = handle;
            this.nomePasta = handle.name;
            await this._idbSet('pasta', handle);

            const dadosPasta = await this._lerArquivo();
            if (dadosPasta && Array.isArray(dadosPasta) && dadosPasta.length > 0) {
                const atual = DB.disciplinas.length;
                if (atual === 0 || confirm(`A pasta já tem ${dadosPasta.length} disciplina(s).\n\nCarregar os dados da pasta? (OK = sim / Cancelar = mantém o que está aberto e sobrescreve a pasta)`)) {
                    DB.disciplinas = dadosPasta;
                    DB.salvarLocal();
                }
            }
            await this._escreverArquivo(DB.disciplinas);
            render();
            return true;
        } catch (e) {
            if (e.name === 'AbortError') return false;
            console.error(e);
            alert('❌ Erro ao escolher pasta: ' + e.message);
            return false;
        }
    },

    async restaurar() {
        if (!this.disponivel) return false;
        try {
            const handle = await this._idbGet('pasta');
            if (!handle) return false;

            const perm = await handle.queryPermission({ mode: 'readwrite' });
            if (perm !== 'granted') {
                const pedido = await handle.requestPermission({ mode: 'readwrite' });
                if (pedido !== 'granted') return false;
            }

            this.handle = handle;
            this.nomePasta = handle.name;

            const dadosPasta = await this._lerArquivo();
            if (dadosPasta && Array.isArray(dadosPasta) && dadosPasta.length > 0) {
                DB.disciplinas = dadosPasta;
                DB.salvarLocal();
            } else {
                await this._escreverArquivo(DB.disciplinas);
            }
            return true;
        } catch (e) {
            console.warn('Não foi possível restaurar pasta:', e);
            return false;
        }
    },

    async desconectar() {
        if (!confirm('Desconectar da pasta?\n\nOs dados continuam salvos no navegador (localStorage), mas param de ser gravados na pasta.')) return;
        this.handle = null;
        this.nomePasta = '';
        await this._idbDel('pasta');
        render();
    },

    async _escreverArquivo(dados) {
        if (!this.handle) return;
        try {
            const fh = await this.handle.getFileHandle('aprovai_dados.json', { create: true });
            const w = await fh.createWritable();
            await w.write(JSON.stringify(dados, null, 2));
            await w.close();
        } catch (e) {
            console.error('Erro ao escrever na pasta:', e);
        }
    },

    async _lerArquivo() {
        if (!this.handle) return null;
        try {
            const fh = await this.handle.getFileHandle('aprovai_dados.json');
            const file = await fh.getFile();
            const texto = await file.text();
            return JSON.parse(texto);
        } catch (e) {
            if (e.name === 'NotFoundError') return null;
            console.error('Erro ao ler da pasta:', e);
            return null;
        }
    },

    async sincronizar(dados) {
        if (!this.handle) return;
        await this._escreverArquivo(dados);
    }
};

/* ============================================================
   Helpers gerais
   ============================================================ */
function esc(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => (
        { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
    ));
}
function gerarId() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
function letra(i) { return String.fromCharCode(65 + i); }
const NUM_ALTS = 5;

/* ============================================================
   DB
   ============================================================ */
const DB = {
    disciplinas: (() => {
        try {
            const raw = localStorage.getItem('aprovai_disciplinas');
            const arr = raw ? JSON.parse(raw) : [];
            return Array.isArray(arr) ? arr : [];
        } catch { return []; }
    })(),

    salvarLocal() {
        try { localStorage.setItem('aprovai_disciplinas', JSON.stringify(this.disciplinas)); }
        catch (e) { console.error('localStorage cheio?', e); }
    },

    salvar() {
        this.salvarLocal();
        FolderSync.sincronizar(this.disciplinas);
    },

    addDisciplina(nome) {
        const d = { id: gerarId(), nome, atividades: [], dataCriacao: new Date().toISOString() };
        this.disciplinas.push(d); this.salvar(); return d;
    },
    getDisciplina(id) { return this.disciplinas.find(d => d.id === id); },
    excluirDisciplina(id) { this.disciplinas = this.disciplinas.filter(d => d.id !== id); this.salvar(); },
    addAtividade(discId, nome) {
        const d = this.getDisciplina(discId); if (!d) return null;
        const a = { id: gerarId(), nome, questoes: [], dataCriacao: new Date().toISOString() };
        d.atividades.push(a); this.salvar(); return a;
    },
    getAtividade(discId, ativId) {
        const d = this.getDisciplina(discId); if (!d) return null;
        return d.atividades.find(a => a.id === ativId);
    },
    excluirAtividade(discId, ativId) {
        const d = this.getDisciplina(discId); if (!d) return;
        d.atividades = d.atividades.filter(a => a.id !== ativId); this.salvar();
    },
    addQuestao(discId, ativId, q) {
        const a = this.getAtividade(discId, ativId); if (!a) return null;
        q.id = gerarId(); if (q.respostaAluno === undefined) q.respostaAluno = null;
        a.questoes.push(q); this.salvar(); return q;
    },
    addQuestoesEmLote(discId, ativId, qs) {
        const a = this.getAtividade(discId, ativId); if (!a) return 0;
        let n = 0;
        for (const q of qs) {
            q.id = gerarId(); if (q.respostaAluno === undefined) q.respostaAluno = null;
            a.questoes.push(q); n++;
        }
        this.salvar(); return n;
    },
    getQuestao(discId, ativId, qId) {
        const a = this.getAtividade(discId, ativId); if (!a) return null;
        return a.questoes.find(q => q.id === qId);
    },
    excluirQuestao(discId, ativId, qId) {
        const a = this.getAtividade(discId, ativId); if (!a) return;
        a.questoes = a.questoes.filter(q => q.id !== qId); this.salvar();
    }
};

/* ============================================================
   Estado da view
   ============================================================ */
let view = { tipo: 'home' };
let editandoQuestaoId = null;
let importPreview = [];
let editandoPreviewIdx = null;

function irPara(novaView) {
    view = novaView; editandoQuestaoId = null; importPreview = []; editandoPreviewIdx = null;
    render(); window.scrollTo({ top: 0, behavior: 'smooth' });
}
function render() {
    const app = document.getElementById('app');
    if (view.tipo === 'home') app.innerHTML = htmlHome();
    else if (view.tipo === 'disciplina') app.innerHTML = htmlDisciplina();
    else if (view.tipo === 'atividade') app.innerHTML = htmlAtividade();
}
function calcStats(ativ) {
    const total = ativ.questoes.length;
    const respondidas = ativ.questoes.filter(q => q.respostaAluno !== null && q.respostaAluno !== undefined).length;
    const acertos = ativ.questoes.filter(q => q.respostaAluno !== null && q.respostaAluno !== undefined && q.respostaAluno === q.respostaCorreta).length;
    const erros = respondidas - acertos;
    const emBranco = total - respondidas;
    const pctAcerto = total > 0 ? Math.round((acertos / total) * 100) : 0;
    return { total, respondidas, acertos, erros, emBranco, pctAcerto };
}

/* ============================================================
   ⭐ PARSER UNIVERSAL ⭐
   ============================================================ */
function limparTexto(texto) {
    let t = String(texto || '');
    t = t.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
    t = t.replace(/^=+\s*Page\s+\d+\s*=+[ \t]*$/gmi, '\n');
    t = t.replace(/\{\.[a-z]+\}/gi, '');
    t = t.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1');
    t = t.replace(/\*\*/g, '');
    t = t.replace(/__/g, '');
    t = t.replace(/~~([^~]+)~~/g, '$1');
    t = t.replace(/(^|[^*])\*([^*\n]+)\*/g, '$1$2');
    t = t.replace(/^[ \t]*#+[ \t]*/gm, '');
    t = t.replace(/\\([.,()\[\]{}*_+\-=!<>|/\\])/g, '$1');
    t = t.replace(/\\[ \t]*\n/g, '\n');
    t = t.replace(/\\[ \t]*$/gm, '');
    t = t.replace(/\\/g, '');
    return t;
}

function ehLixoFonte(linha) {
    const l = linha.trim();
    if (l.length < 40) return false;
    const palavras = l.split(/\s+/).filter(p => p.length > 0);
    if (palavras.length < 15) return false;
    let curtas = 0;
    for (const p of palavras) if (p.length <= 2 && !/[a-zA-Z]{2}/.test(p)) curtas++;
    return (curtas / palavras.length) > 0.7;
}
function removerLixoFonte(texto) {
    return texto.split('\n').filter(l => !ehLixoFonte(l)).join('\n');
}

const RE_MARCADOR_QUESTAO = /(?:^|\n)[ \t]*(?:#+[ \t]*)?(?:\*\*)?[ \t]*(?:📝[ \t]*)?(?:QUEST[ÃA]O|Quest[ãa]o|Quesito|Q)[ \t]*[:.\-–—]?[ \t]*(\d{1,4})(?:\*\*)?/gi;

function encontrarBlocos(texto) {
    const marcas = [];
    let m;
    RE_MARCADOR_QUESTAO.lastIndex = 0;
    while ((m = RE_MARCADOR_QUESTAO.exec(texto)) !== null) {
        const inicio = texto[m.index] === '\n' ? m.index + 1 : m.index;
        const num = parseInt(m[1]);
        if (num >= 1 && num <= 1000) marcas.push({ pos: inicio, num });
    }
    if (marcas.length === 0) return [];

    const filtradas = [];
    for (const marca of marcas) {
        if (filtradas.length === 0 || marca.pos - filtradas[filtradas.length - 1].pos > 5) {
            filtradas.push(marca);
        }
    }

    const blocos = [];
    for (let i = 0; i < filtradas.length; i++) {
        const ini = filtradas[i].pos;
        const fim = i + 1 < filtradas.length ? filtradas[i + 1].pos : texto.length;
        const b = texto.slice(ini, fim).trim();
        if (b) blocos.push(b);
    }
    return blocos;
}

const RE_ALT_ESTRITA = /^[ \t]*(?:[-–—•*]\s+|\bo\s+)?(?:\(?\s*([a-e])\s*[.)\]]\s*)(.*)$/;
const RE_ROTULO_OPCOES = /^[ \t]*(?:Op[çc][õo]es|Alternativas|Escolha\s+uma\s+op[çc][ãa]o|Assinale\s+a\s+alternativa)[ \t]*:?[ \t]*$/i;

function processarBloco(bloco) {
    let respostaCorreta = null;
    let respostaAluno = null;
    let temStatusCorreto = false;
    let m;

    const padroesGabarito = [
        /Resposta\s+correta\s*\(gabarito\)\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+correta\s*:\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Gabarito\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
    ];
    for (const re of padroesGabarito) {
        if (respostaCorreta === null && (m = bloco.match(re))) {
            respostaCorreta = m[1].toLowerCase().charCodeAt(0) - 97;
        }
    }
    const padroesAluno = [
        /Resposta\s+correta\s*\(marcada\s+pelo\s+aluno\)\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+marcada\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Resposta\s+do\s+aluno\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
        /Sua\s+resposta\s*:?\s*(?:Alternativa\s+)?\(?([a-eA-E])\)?/i,
    ];
    for (const re of padroesAluno) {
        if (respostaAluno === null && (m = bloco.match(re))) {
            respostaAluno = m[1].toLowerCase().charCodeAt(0) - 97;
        }
    }
    if (/(?:^|\n)[ \t]*(?:\*\*)?Correto(?:\*\*)?[ \t]*$/im.test(bloco)) temStatusCorreto = true;
    if (/Status\s*:\s*Correto/i.test(bloco)) temStatusCorreto = true;
    if (/\(Correto\s*[-–—]/i.test(bloco) || /Correto\s*[-–—]\s*Atingiu/i.test(bloco)) temStatusCorreto = true;

    const linhasFiltradas = bloco.split('\n').filter(linha => {
        const l = linha.trim();
        if (!l) return true;
        if (/^\s*(?:Resposta\s+(?:correta|marcada|do\s+aluno)|Gabarito|Sua\s+resposta)(?:\s*\([^)]*\))?\s*:/i.test(l)) return false;
        if (/^\s*\*?\*?Status\s*:/i.test(l)) return false;
        if (/^\s*\*?\*?Item\s+(?:Inv[áa]lida|V[áa]lida)/i.test(l)) return false;
        if (/^\s*\*?\*?Atingiu\s+[\d.,]+\s+de\s+[\d.,]+/i.test(l)) return false;
        if (/^\s*\*?\*?Observa[çc][ãa]o/i.test(l)) return false;
        if (/^\s*\*?\*?Correto\s*\*?\*?\s*$/i.test(l)) return false;
        if (/^\s*\*?\*?Incorreto\s*\*?\*?\s*$/i.test(l)) return false;
        if (/^=+\s*Page\s+\d+\s*=+[ \t]*$/i.test(l)) return false;
        return true;
    });
    bloco = linhasFiltradas.join('\n');

    bloco = bloco.replace(/^[ \t]*(?:#+[ \t]*)?(?:\*\*)?[ \t]*(?:📝[ \t]*)?(?:QUEST[ÃA]O|Quest[ãa]o|Quesito|Q)[ \t]*[:.\-–—]?[ \t]*\d{1,4}[^\n]*\n*/i, '');
    bloco = bloco.replace(/^[ \t]*(?:\*\*)?[ \t]*Enunciado[ \t]*(?:\*\*)?[ \t]*:?[ \t]*\\?[ \t]*/i, '');

    const linhas = bloco.split('\n');
    let idxRotulo = -1;
    for (let i = 0; i < linhas.length; i++) {
        if (RE_ROTULO_OPCOES.test(linhas[i])) { idxRotulo = i; break; }
    }

    let idxPrimeiraAlt = -1;

    if (idxRotulo !== -1) {
        for (let i = idxRotulo + 1; i < linhas.length; i++) {
            if (RE_ALT_ESTRITA.test(linhas[i])) { idxPrimeiraAlt = i; break; }
        }
    }

    if (idxPrimeiraAlt === -1) {
        for (let i = 0; i < linhas.length; i++) {
            if (!RE_ALT_ESTRITA.test(linhas[i])) continue;
            const letraIni = linhas[i].match(RE_ALT_ESTRITA)[1];
            if (letraIni !== 'a') continue;
            let consecutivas = 1;
            let ultimaLetra = 'a';
            for (let k = i + 1; k < linhas.length && k < i + 40; k++) {
                const mk = linhas[k].match(RE_ALT_ESTRITA);
                if (mk) {
                    const letraK = mk[1];
                    if (letraK.charCodeAt(0) === ultimaLetra.charCodeAt(0) + 1) {
                        consecutivas++; ultimaLetra = letraK;
                    }
                }
            }
            if (consecutivas >= 4) { idxPrimeiraAlt = i; break; }
        }
    }

    if (idxPrimeiraAlt === -1) return null;

    let fimEnunciado = idxRotulo !== -1 && idxRotulo < idxPrimeiraAlt ? idxRotulo : idxPrimeiraAlt;
    let enunciado = linhas.slice(0, fimEnunciado).join('\n').trim();
    enunciado = enunciado.replace(/^[ \t]*(?:\*\*)?[ \t]*Enunciado[ \t]*(?:\*\*)?[ \t]*:?[ \t]*\\?[ \t]*/i, '');
    enunciado = enunciado.replace(/\n{3,}/g, '\n\n').trim();

    const alternativas = [];
    let altAtual = null;

    for (let i = idxPrimeiraAlt; i < linhas.length; i++) {
        const linha = linhas[i];
        const mAlt = linha.match(RE_ALT_ESTRITA);
        if (mAlt) {
            if (altAtual !== null) alternativas.push(altAtual);
            altAtual = mAlt[2].trim();
        } else if (altAtual !== null) {
            const t = linha.trim();
            if (!t) continue;
            if (/^\s*\*?\*?(?:Resposta|Gabarito|Status|Item\s+Inv|Atingiu|Observa|QUEST[ÃA]O|Quest[ãa]o|Escolha\s+uma)/i.test(t)) break;
            altAtual += ' ' + t;
        }
    }
    if (altAtual !== null) alternativas.push(altAtual);

    const altsLimpos = [];
    for (const alt of alternativas) {
        const temCorreta = /✅|✔|✓|\(CORRETA\)|\(Correta\)|\(Resposta\s+correta[^)]*\)|\[CORRETA\]|\(Gabarito\)|\bCORRETA\b/i.test(alt);
        const temAluno = /\(Resposta\s+marcada[^)]*\)|\(Marcada[^)]*\)|\(marcada\s+pelo\s+aluno\)|\(Sua\s+resposta[^)]*\)|\(Resposta\s+do\s+aluno[^)]*\)/i.test(alt);
        const temX = /[ \t]+X[ \t]*$/.test(alt);

        let textoLimpo = alt
            .replace(/\s*✅\s*/g, ' ').replace(/\s*✔\s*/g, ' ').replace(/\s*✓\s*/g, ' ')
            .replace(/\s*\(CORRETA\)\s*/gi, ' ').replace(/\s*\(Correta\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+correta[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+marcada[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Marcada[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(marcada\s+pelo\s+aluno\)\s*/gi, ' ')
            .replace(/\s*\(Sua\s+resposta[^)]*\)\s*/gi, ' ')
            .replace(/\s*\(Resposta\s+do\s+aluno[^)]*\)\s*/gi, ' ')
            .replace(/\s*\[CORRETA\]\s*/gi, ' ').replace(/\s*\(Gabarito\)\s*/gi, ' ')
            .replace(/[ \t]+X[ \t]*$/, '')
            .replace(/[✅❌✓✗☑️📌⚠️📝✔]/g, '')
            .replace(/\s+/g, ' ').trim();

        if (textoLimpo) {
            altsLimpos.push(textoLimpo);
            const iAlt = altsLimpos.length - 1;
            if (temCorreta && respostaCorreta === null) respostaCorreta = iAlt;
            if (temAluno && respostaAluno === null) respostaAluno = iAlt;
            if (temX && respostaAluno === null) respostaAluno = iAlt;
        }
    }

    if (respostaCorreta === null && respostaAluno !== null && temStatusCorreto) {
        respostaCorreta = respostaAluno;
    }

    if (respostaCorreta === null) {
        const mencoes = [...bloco.matchAll(/Alternativa\s+\(?([a-eA-E])\)?/gi)].map(x => x[1].toLowerCase().charCodeAt(0) - 97);
        const unicas = [...new Set(mencoes)].filter(x => x >= 0 && x < 5);
        if (unicas.length === 1) respostaCorreta = unicas[0];
        else if (unicas.length > 1 && respostaAluno !== null) {
            const outra = unicas.find(u => u !== respostaAluno);
            if (outra !== undefined) respostaCorreta = outra;
        }
    }

    if (!enunciado || altsLimpos.length < 2) return null;
    if (respostaCorreta === null || respostaCorreta >= altsLimpos.length) return null;

    return {
        enunciado,
        alternativas: altsLimpos,
        respostaCorreta,
        respostaAluno: (respostaAluno !== null && respostaAluno < altsLimpos.length) ? respostaAluno : null
    };
}

function parseQuestoes(textoOriginal) {
    let texto = String(textoOriginal || '');
    if (!texto.trim()) return [];
    texto = limparTexto(texto);
    texto = removerLixoFonte(texto);
    texto = texto.replace(/\n{3,}/g, '\n\n').trim();

    let blocos = encontrarBlocos(texto);
    if (blocos.length === 0) blocos = [texto];

    const questoes = [];
    for (const bloco of blocos) {
        const q = processarBloco(bloco);
        if (q) questoes.push(q);
    }
    return questoes;
}

/* ============================================================
   COLAR TEXTO
   ============================================================ */
function toggleFormColar() {
    const form = document.getElementById('formColar');
    const imp = document.getElementById('formImport');
    const man = document.getElementById('formQuestao');
    if (imp) imp.style.display = 'none';
    if (man) man.style.display = 'none';
    editandoQuestaoId = null; editandoPreviewIdx = null;

    if (form.style.display === 'block') {
        form.style.display = 'none';
        document.getElementById('previewColar').innerHTML = '';
        document.getElementById('textoColar').value = '';
        importPreview = [];
    } else {
        form.style.display = 'block';
        document.getElementById('previewColar').innerHTML = '';
        importPreview = [];
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        setTimeout(() => document.getElementById('textoColar').focus(), 100);
    }
}

function processarTextoColado() {
    const ta = document.getElementById('textoColar');
    const preview = document.getElementById('previewColar');
    const texto = ta.value;
    if (!texto || !texto.trim()) {
        preview.innerHTML = '<div class="alert-box alert-error">⚠️ Cole algum texto antes de processar.</div>';
        return;
    }
    const questoes = parseQuestoes(texto);
    if (questoes.length === 0) {
        preview.innerHTML = '<div class="alert-box alert-error">⚠️ Não consegui reconhecer nenhuma questão nesse texto.<br><br>Dica: o texto precisa ter as alternativas marcadas com <b>a.</b>, <b>b.</b>, <b>c.</b>... e (de preferência) um gabarito tipo <b>Resposta correta: d</b> ou <b>✅</b> na alternativa certa.</div>';
        return;
    }
    importPreview = questoes;
    editandoPreviewIdx = null;
    renderPreviewColar();
}

function renderPreviewColar() {
    const box = document.getElementById('previewColar');
    if (importPreview.length === 0) { box.innerHTML = ''; return; }
    box.innerHTML = `
        <div class="alert-box alert-success">✅ ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''} reconhecida${importPreview.length > 1 ? 's' : ''}! Confira abaixo antes de salvar.</div>
        <div class="preview-lista">${importPreview.map((q, i) => htmlPreviewItem(q, i)).join('')}</div>
        <div class="form-actions">
            <button class="btn btn-success" onclick="confirmarImport()">💾 Salvar ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''}</button>
            <button class="btn btn-cinza" onclick="cancelarColar()">Cancelar</button>
        </div>
    `;
}

function cancelarColar() {
    importPreview = []; editandoPreviewIdx = null;
    const prev = document.getElementById('previewColar');
    const form = document.getElementById('formColar');
    const ta = document.getElementById('textoColar');
    if (prev) prev.innerHTML = '';
    if (form) form.style.display = 'none';
    if (ta) ta.value = '';
}

/* ============================================================
   LEITURA DE ARQUIVOS
   ============================================================ */
if (window.pdfjsLib) {
    pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
}

async function lerArquivoImport(event) {
    const files = Array.from(event.target.files);
    if (files.length === 0) return;
    const preview = document.getElementById('previewImport');
    preview.innerHTML = `<div class="alert-box alert-success">⏳ Lendo ${files.length} arquivo${files.length > 1 ? 's' : ''}...</div>`;
    let todasQuestoes = [];
    const erros = [];
    for (const file of files) {
        const ext = file.name.split('.').pop().toLowerCase();
        try {
            let texto = '';
            if (ext === 'txt') texto = await lerTxt(file);
            else if (ext === 'docx') texto = await lerDocx(file);
            else if (ext === 'pdf') texto = await lerPdf(file);
            else if (ext === 'xls' || ext === 'xlsx') texto = await lerXls(file);
            else if (ext === 'doc') throw new Error('Formato .doc não suportado. Salve como .docx.');
            else if (ext === 'csv') texto = await lerTxt(file);
            else throw new Error(`Formato ".${ext}" não suportado.`);
            if (!texto.trim()) throw new Error('Nenhum texto encontrado.');
            const questoes = parseQuestoes(texto);
            todasQuestoes = todasQuestoes.concat(questoes);
        } catch (err) {
            console.error(file.name, err);
            erros.push(`${file.name}: ${err.message}`);
        }
    }
    if (erros.length > 0) alert('⚠️ Alguns arquivos falharam:\n\n' + erros.join('\n'));
    if (todasQuestoes.length === 0) {
        preview.innerHTML = `<div class="alert-box alert-error">⚠️ Nenhuma questão reconhecida nos arquivos selecionados.</div>`;
        event.target.value = '';
        return;
    }
    importPreview = todasQuestoes;
    editandoPreviewIdx = null;
    renderPreviewImport();
    event.target.value = '';
}

function lerTxt(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = e => resolve(e.target.result);
        reader.onerror = () => reject(new Error('Falha ao ler .txt'));
        reader.readAsText(file, 'UTF-8');
    });
}
function lerDocx(file) {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                if (!window.mammoth) throw new Error('mammoth.js não carregou.');
                const r = await mammoth.extractRawText({ arrayBuffer: e.target.result });
                resolve(r.value);
            } catch (err) { reject(new Error('Erro ao ler .docx: ' + err.message)); }
        };
        reader.onerror = () => reject(new Error('Falha ao ler .docx'));
        reader.readAsArrayBuffer(file);
    });
}
async function lerPdf(file) {
    if (!window.pdfjsLib) throw new Error('pdf.js não carregou.');
    const arrayBuffer = await file.arrayBuffer();
    const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
    let textoFinal = '';
    for (let p = 1; p <= pdf.numPages; p++) {
        const page = await pdf.getPage(p);
        const content = await page.getTextContent();
        const linhas = {};
        content.items.forEach(item => {
            const y = Math.round(item.transform[5]);
            if (!linhas[y]) linhas[y] = [];
            linhas[y].push({ x: item.transform[4], str: item.str });
        });
        const ys = Object.keys(linhas).map(Number).sort((a, b) => b - a);
        for (const y of ys) {
            const itens = linhas[y].sort((a, b) => a.x - b.x);
            const linha = itens.map(i => i.str).join(' ').trim();
            if (linha) textoFinal += linha + '\n';
        }
        textoFinal += '\n';
    }
    return textoFinal;
}
async function lerXls(file) {
    if (!window.XLSX) throw new Error('SheetJS não carregou.');
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    let textoFinal = '';
    for (const nomeAba of workbook.SheetNames) {
        const sheet = workbook.Sheets[nomeAba];
        const rows = XLSX.utils.sheet_to_json(sheet, { header: 1, defval: '' });
        if (rows.length === 0) continue;
        let headerIdx = -1;
        for (let i = 0; i < Math.min(5, rows.length); i++) {
            const r = rows[i].map(c => String(c).toLowerCase());
            if (r.some(c => c.includes('enunciado') || c.includes('questão') || c.includes('questao'))) { headerIdx = i; break; }
        }
        if (headerIdx >= 0) {
            const col = {};
            rows[headerIdx].forEach((c, i) => {
                const h = String(c).toLowerCase().trim();
                if (h.includes('enunciado') || h === 'pergunta') col.enunciado = i;
                else if (h === 'a' || h.includes('alternativa a')) col.a = i;
                else if (h === 'b' || h.includes('alternativa b')) col.b = i;
                else if (h === 'c' || h.includes('alternativa c')) col.c = i;
                else if (h === 'd' || h.includes('alternativa d')) col.d = i;
                else if (h === 'e' || h.includes('alternativa e')) col.e = i;
                else if (h.includes('gabarito') || h.includes('resposta')) col.gabarito = i;
            });
            if (col.enunciado !== undefined && col.a !== undefined) {
                let n = 1;
                for (let i = headerIdx + 1; i < rows.length; i++) {
                    const row = rows[i];
                    const enunciado = String(row[col.enunciado] || '').trim();
                    if (!enunciado) continue;
                    const alts = ['a', 'b', 'c', 'd', 'e'].map(k => String(row[col[k]] ?? '').trim()).filter(x => x);
                    const gab = String(row[col.gabarito] ?? '').trim().toLowerCase().charAt(0);
                    textoFinal += `Questão ${n}\nEnunciado:\n${enunciado}\nOpções:\n`;
                    alts.forEach((a, j) => { textoFinal += `${String.fromCharCode(97 + j)}. ${a}\n`; });
                    if (gab) textoFinal += `Resposta correta: ${gab}\n`;
                    textoFinal += '\n';
                    n++;
                }
                continue;
            }
        }
        for (const row of rows) {
            const celulas = row.map(c => String(c).trim()).filter(c => c);
            if (celulas.length === 0) continue;
            textoFinal += celulas.join(' | ') + '\n';
        }
        textoFinal += '\n';
    }
    return textoFinal;
}

/* ============================================================
   IMPORTAÇÃO — Preview
   ============================================================ */
function toggleFormImport() {
    const form = document.getElementById('formImport');
    const man = document.getElementById('formQuestao');
    const col = document.getElementById('formColar');
    if (man) man.style.display = 'none';
    if (col) { col.style.display = 'none'; const pc = document.getElementById('previewColar'); if (pc) pc.innerHTML = ''; }
    editandoQuestaoId = null; editandoPreviewIdx = null;
    if (form.style.display === 'block') {
        form.style.display = 'none'; importPreview = [];
        document.getElementById('previewImport').innerHTML = '';
    } else {
        importPreview = []; document.getElementById('previewImport').innerHTML = '';
        form.style.display = 'block';
        form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
}
function renderPreviewImport() {
    const box = document.getElementById('previewImport');
    if (importPreview.length === 0) {
        box.innerHTML = `<div class="alert-box alert-error">⚠️ Nenhuma questão reconhecida.</div><div class="form-actions"><button class="btn" onclick="adicionarPreviewItem(0)">➕ Adicionar questão manualmente</button></div>`;
        return;
    }
    box.innerHTML = `
        <div class="alert-box alert-success">✅ ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''} reconhecida${importPreview.length > 1 ? 's' : ''}! Clique em ✏️ para editar o que precisar.</div>
        <div class="preview-lista">${importPreview.map((q, i) => htmlPreviewItem(q, i)).join('')}</div>
        <div class="form-actions">
            <button class="btn btn-success" onclick="confirmarImport()">💾 Salvar ${importPreview.length} questão${importPreview.length > 1 ? 'ões' : ''}</button>
            <button class="btn btn-cinza" onclick="cancelarImport()">Cancelar</button>
        </div>
    `;
}
function htmlPreviewItem(q, idx) {
    const emEdicao = editandoPreviewIdx === idx;
    if (!emEdicao) {
        return `
            <div class="preview-item">
                <div class="preview-header">
                    <strong>Questão ${idx + 1}</strong>
                    <div class="preview-botoes">
                        <button class="btn btn-sm btn-outline" onclick="editarPreviewItem(${idx})">✏️ Editar</button>
                        <button class="btn btn-sm btn-danger" onclick="removerPreviewItem(${idx})">🗑️</button>
                    </div>
                </div>
                <p class="preview-enun">${esc(q.enunciado)}</p>
                <ul class="preview-alts">
                    ${q.alternativas.map((a, j) => `
                        <li>
                            <strong>${letra(j)})</strong> ${esc(a)}
                            ${j === q.respostaCorreta ? '<span class="alt-tag-ok-inline">✓ Gabarito</span>' : ''}
                            ${q.respostaAluno !== null && q.respostaAluno !== undefined && j === q.respostaAluno && j !== q.respostaCorreta ? '<span class="alt-tag-ok-inline" style="color:#e74c3c">✗ Sua resposta</span>' : ''}
                        </li>
                    `).join('')}
                </ul>
                <button class="btn-add-inline" onclick="adicionarPreviewItem(${idx + 1})">➕ Adicionar questão aqui</button>
            </div>
        `;
    }
    return `
        <div class="preview-item preview-item-edicao">
            <div class="preview-header">
                <strong>✏️ Editando Questão ${idx + 1}</strong>
                <div class="preview-botoes"><button class="btn btn-sm btn-success" onclick="fecharEdicaoPreview()">💾 Concluir</button></div>
            </div>
            <label class="preview-label">Enunciado:</label>
            <textarea class="preview-input preview-textarea" onchange="atualizarPreview(${idx}, 'enunciado', this.value)">${esc(q.enunciado)}</textarea>
            <label class="preview-label">Alternativas:</label>
            ${q.alternativas.map((a, j) => {
                const isCorreta = j === q.respostaCorreta;
                return `<div class="preview-alt-row"><span class="preview-alt-letra">${letra(j)})</span><input type="text" class="preview-input" value="${esc(a)}" onchange="atualizarPreview(${idx}, 'alt${j}', this.value)">${isCorreta ? '<span class="alt-tag-ok-inline">✓ Gabarito</span>' : ''}</div>`;
            }).join('')}
            <label class="preview-label">Gabarito (resposta correta):</label>
            <div class="radio-row">
                ${q.alternativas.map((_, j) => {
                    const isCorreta = j === q.respostaCorreta;
                    return `<label><input type="radio" name="gab_${idx}" value="${j}" ${isCorreta ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaCorreta', ${j})"> ${letra(j)}</label>`;
                }).join('')}
            </div>
            <label class="preview-label">Sua resposta (opcional):</label>
            <div class="radio-row">
                <label><input type="radio" name="aluno_${idx}" value="" ${q.respostaAluno === null || q.respostaAluno === undefined ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaAluno', '')"> —</label>
                ${q.alternativas.map((_, j) => {
                    const isAluno = q.respostaAluno === j;
                    return `<label><input type="radio" name="aluno_${idx}" value="${j}" ${isAluno ? 'checked' : ''} onchange="atualizarPreview(${idx}, 'respostaAluno', ${j})"> ${letra(j)}</label>`;
                }).join('')}
            </div>
            <button class="btn-add-inline" onclick="adicionarPreviewItem(${idx + 1})">➕ Adicionar questão aqui</button>
        </div>
    `;
}
function atualizarPreview(idx, campo, valor) {
    const q = importPreview[idx]; if (!q) return;
    if (campo === 'enunciado') { q.enunciado = valor; }
    else if (campo === 'respostaCorreta') {
        q.respostaCorreta = parseInt(valor);
        const y = window.scrollY;
        if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
        else renderPreviewImport();
        window.scrollTo(0, y); return;
    }
    else if (campo === 'respostaAluno') { q.respostaAluno = (valor === '' || valor === null || valor === undefined) ? null : parseInt(valor); }
    else if (campo.startsWith('alt')) { const j = parseInt(campo.slice(3)); q.alternativas[j] = valor; }
}
function editarPreviewItem(idx) {
    editandoPreviewIdx = idx;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
    setTimeout(() => { const item = document.querySelector('.preview-item-edicao'); if (item) item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
function fecharEdicaoPreview() {
    editandoPreviewIdx = null;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
}
function removerPreviewItem(idx) {
    if (!confirm(`Remover a Questão ${idx + 1} do preview?`)) return;
    importPreview.splice(idx, 1);
    if (editandoPreviewIdx === idx) editandoPreviewIdx = null;
    else if (editandoPreviewIdx !== null && editandoPreviewIdx > idx) editandoPreviewIdx--;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
}
function adicionarPreviewItem(pos) {
    const questaoVazia = { enunciado: '', alternativas: ['', '', '', '', ''], respostaCorreta: 0, respostaAluno: null };
    importPreview.splice(pos, 0, questaoVazia);
    editandoPreviewIdx = pos;
    if (document.getElementById('previewColar') && document.getElementById('previewColar').innerHTML) renderPreviewColar();
    else renderPreviewImport();
    setTimeout(() => { const item = document.querySelector('.preview-item-edicao'); if (item) item.scrollIntoView({ behavior: 'smooth', block: 'center' }); }, 50);
}
function confirmarImport() {
    if (importPreview.length === 0) return;
    for (let i = 0; i < importPreview.length; i++) {
        const q = importPreview[i];
        if (!q.enunciado || !q.enunciado.trim()) { alert(`Questão ${i + 1}: enunciado vazio.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
        if (!q.alternativas.every(a => a && a.trim())) { alert(`Questão ${i + 1}: tem alternativa vazia.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
        if (q.respostaCorreta === null || q.respostaCorreta === undefined || q.respostaCorreta >= q.alternativas.length) { alert(`Questão ${i + 1}: marque o gabarito.`); editandoPreviewIdx = i; renderPreviewImport(); return; }
    }
    const n = DB.addQuestoesEmLote(view.discId, view.ativId, importPreview);
    importPreview = []; editandoPreviewIdx = null;
    alert(`✅ ${n} questão${n > 1 ? 'ões' : ''} importada${n > 1 ? 's' : ''}!`);
    render();
}
function cancelarImport() {
    importPreview = []; editandoPreviewIdx = null;
    const prev = document.getElementById('previewImport');
    const form = document.getElementById('formImport');
    if (prev) prev.innerHTML = '';
    if (form) form.style.display = 'none';
}

/* ---------- Ações: Disciplina ---------- */
function adicionarDisciplina() {
    const input = document.getElementById('novaDisciplina');
    const nome = input.value.trim();
    if (!nome) return alert('Digite o nome da disciplina.');
    DB.addDisciplina(nome); render();
}
function abrirDisciplina(id) { irPara({ tipo: 'disciplina', discId: id }); }
function excluirDisciplina(id) {
    const d = DB.getDisciplina(id);
    if (!confirm(`Excluir a disciplina "${d.nome}" e todas as suas atividades?`)) return;
    DB.excluirDisciplina(id); render();
}

/* ---------- Ações: Atividade ---------- */
function adicionarAtividade() {
    const input = document.getElementById('novaAtividade');
    const nome = input.value.trim();
    if (!nome) return alert('Digite o nome da atividade.');
    DB.addAtividade(view.discId, nome); render();
}
function abrirAtividade(ativId) { irPara({ tipo: 'atividade', discId: view.discId, ativId }); }
function excluirAtividade(ativId) {
    const a = DB.getAtividade(view.discId, ativId);
    if (!confirm(`Excluir a atividade "${a.nome}" e todas as suas questões?`)) return;
    DB.excluirAtividade(view.discId, ativId); render();
}

/* ---------- Ações: Questão ---------- */
function fecharFormQuestao() {
    const form = document.getElementById('formQuestao');
    if (form) form.style.display = 'none';
    editandoQuestaoId = null; limparFormQuestao();
}
function toggleFormQuestao(questaoId = null) {
    const form = document.getElementById('formQuestao');
    const formImp = document.getElementById('formImport');
    const formCol = document.getElementById('formColar');
    if (formImp) { formImp.style.display = 'none'; const pi = document.getElementById('previewImport'); if (pi) pi.innerHTML = ''; }
    if (formCol) { formCol.style.display = 'none'; const pc = document.getElementById('previewColar'); if (pc) pc.innerHTML = ''; }
    importPreview = []; editandoPreviewIdx = null;
    const titulo = form.querySelector('h3');
    if (questaoId) {
        const q = DB.getQuestao(view.discId, view.ativId, questaoId);
        if (!q) return;
        editandoQuestaoId = questaoId;
        titulo.textContent = '✏️ Editar Questão';
        document.getElementById('qEnunciado').value = q.enunciado;
        for (let i = 0; i < NUM_ALTS; i++) document.getElementById('alt' + i).value = q.alternativas[i] || '';
        document.querySelectorAll('input[name="correta"], input[name="aluno"]').forEach(r => r.checked = false);
        const rc = document.querySelector(`input[name="correta"][value="${q.respostaCorreta}"]`);
        if (rc) rc.checked = true;
        if (q.respostaAluno !== null && q.respostaAluno !== undefined) {
            const ra = document.querySelector(`input[name="aluno"][value="${q.respostaAluno}"]`);
            if (ra) ra.checked = true;
        }
        form.style.display = 'block'; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
        if (form.style.display === 'block') { fecharFormQuestao(); }
        else {
            editandoQuestaoId = null;
            titulo.textContent = '➕ Nova Questão (manual)';
            limparFormQuestao();
            form.style.display = 'block'; form.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }
}
function limparFormQuestao() {
    document.getElementById('qEnunciado').value = '';
    for (let i = 0; i < NUM_ALTS; i++) document.getElementById('alt' + i).value = '';
    document.querySelectorAll('input[name="correta"], input[name="aluno"]').forEach(r => r.checked = false);
}
function salvarQuestao() {
    const enunciado = document.getElementById('qEnunciado').value.trim();
    const alternativas = [];
    for (let i = 0; i < NUM_ALTS; i++) alternativas.push(document.getElementById('alt' + i).value.trim());
    while (alternativas.length > 2 && !alternativas[alternativas.length - 1]) alternativas.pop();
    const radioCorreta = document.querySelector('input[name="correta"]:checked');
    const radioAluno = document.querySelector('input[name="aluno"]:checked');
    if (!enunciado) return alert('Preencha o enunciado da questão.');
    if (alternativas.length < 2) return alert('Preencha pelo menos 2 alternativas.');
    if (alternativas.some(a => !a)) return alert('Preencha todas as alternativas usadas (sem buracos no meio).');
    if (!radioCorreta) return alert('Marque a resposta CORRETA.');
    if (parseInt(radioCorreta.value) >= alternativas.length) return alert('O gabarito aponta para uma alternativa vazia.');
    if (radioAluno && parseInt(radioAluno.value) >= alternativas.length) return alert('Sua resposta aponta para uma alternativa vazia.');
    const dados = { enunciado, alternativas, respostaCorreta: parseInt(radioCorreta.value), respostaAluno: radioAluno ? parseInt(radioAluno.value) : null };
    if (editandoQuestaoId) {
        const q = DB.getQuestao(view.discId, view.ativId, editandoQuestaoId);
        Object.assign(q, dados); DB.salvar(); editandoQuestaoId = null;
    } else { DB.addQuestao(view.discId, view.ativId, dados); }
    render();
}
function excluirQuestao(qId) {
    if (!confirm('Excluir esta questão?')) return;
    DB.excluirQuestao(view.discId, view.ativId, qId); render();
}
function marcarResposta(qId, altIdx) {
    const q = DB.getQuestao(view.discId, view.ativId, qId); if (!q) return;
    if (q.respostaAluno !== null && q.respostaAluno !== undefined) return;
    q.respostaAluno = altIdx; DB.salvar(); render();
}
function limparResposta(qId) {
    const q = DB.getQuestao(view.discId, view.ativId, qId); if (!q) return;
    q.respostaAluno = null; DB.salvar(); render();
}

/* ============================================================
   BUSCA
   ============================================================ */
function normalizarTexto(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^\w\s]/g, ' ').replace(/\s+/g, ' ').trim();
}
const STOPWORDS_BUSCA = new Set(['de','da','do','das','dos','a','o','as','os','e','em','um','uma','para','com','por','no','na','nos','nas','que','se','ao','aos','the','of','and','to','in','is','it','on','for','with']);
function tokenizar(texto) {
    const t = normalizarTexto(texto);
    return new Set(t.split(' ').filter(p => p.length > 2 && !STOPWORDS_BUSCA.has(p) && !/^\d+$/.test(p)));
}
function similaridadeDice(setA, setB) {
    if (setA.size === 0 || setB.size === 0) return 0;
    let inter = 0;
    for (const t of setA) if (setB.has(t)) inter++;
    return (2 * inter) / (setA.size + setB.size);
}

// NOVA FUNÇÃO: Limpar busca
function limparBusca() {
    const input = document.getElementById('textoBusca');
    const box = document.getElementById('resultadoBusca');
    if (input) {
        input.value = '';
        input.focus();
    }
    if (box) box.innerHTML = '';
}

function buscarQuestao() {
    const input = document.getElementById('textoBusca');
    const box = document.getElementById('resultadoBusca');
    const filtroEl = document.getElementById('filtroDisciplina');
    const filtroDiscId = filtroEl ? filtroEl.value : '';
    const texto = input.value;
    if (!texto || !texto.trim()) { box.innerHTML = '<div class="alert-box alert-error">⚠️ Cole o texto de uma questão para buscar.</div>'; return; }
    const tokensAlvo = tokenizar(texto);
    if (tokensAlvo.size === 0) { box.innerHTML = '<div class="alert-box alert-error">⚠️ Texto muito curto ou sem palavras relevantes.</div>'; return; }
    const matches = [];
    let totalQuestoes = 0;
    for (const d of DB.disciplinas) {
        if (filtroDiscId && d.id !== filtroDiscId) continue;
        for (const a of d.atividades) {
            for (const q of a.questoes) {
                totalQuestoes++;
                const tokensEnun = tokenizar(q.enunciado);
                const tokensFull = tokenizar(q.enunciado + ' ' + q.alternativas.join(' '));
                const score = Math.max(similaridadeDice(tokensAlvo, tokensEnun), similaridadeDice(tokensAlvo, tokensFull));
                if (score >= 0.25) matches.push({ disc: d, ativ: a, q, score });
            }
        }
    }
    if (totalQuestoes === 0) {
        if (filtroDiscId) box.innerHTML = '<div class="alert-box alert-error">📭 Essa disciplina ainda não tem questões.</div>';
        else box.innerHTML = '<div class="alert-box alert-error">📭 Você ainda não tem questões salvas.</div>';
        return;
    }
    matches.sort((x, y) => y.score - x.score);
    const top = matches.slice(0, 5);
    if (top.length === 0) { box.innerHTML = `<div class="alert-box alert-error">❌ Nenhuma questão parecida (busquei entre ${totalQuestoes} questões).</div>`; return; }
    box.innerHTML = `<div class="alert-box alert-success">✅ ${top.length} resultado${top.length > 1 ? 's' : ''} entre ${totalQuestoes} questões:</div>${top.map(m => htmlResultadoBusca(m)).join('')}`;
}
function htmlResultadoBusca(m) {
    const q = m.q;
    const pct = Math.round(m.score * 100);
    const pctCls = pct >= 70 ? 'badge-ok' : (pct >= 45 ? 'badge-neutral' : 'badge-bad');
    const correta = q.alternativas[q.respostaCorreta] || '';
    return `
        <div class="resultado-busca">
            <div class="resultado-header">
                <span class="badge ${pctCls}">${pct}% similar</span>
                <span class="resultado-local">${esc(m.disc.nome)} › ${esc(m.ativ.nome)}</span>
                <button class="btn btn-sm btn-outline" onclick="irParaQuestao('${m.disc.id}', '${m.ativ.id}', '${q.id}')">Abrir questão</button>
            </div>
            <p class="resultado-enun">${esc(q.enunciado)}</p>
            <div class="resultado-resposta"><strong>✅ Resposta correta:</strong> <span class="letra-gabarito">${letra(q.respostaCorreta)})</span> ${esc(correta)}</div>
        </div>
    `;
}
function irParaQuestao(discId, ativId, qId) {
    irPara({ tipo: 'atividade', discId, ativId });
    setTimeout(() => {
        const el = document.getElementById('q-' + qId);
        if (el) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.style.transition = 'box-shadow 0.3s';
            el.style.boxShadow = '0 0 0 3px #2196f3';
            setTimeout(() => { el.style.boxShadow = ''; }, 2200);
        }
    }, 120);
}

/* ============================================================
   RENDER: Home
   ============================================================ */
function htmlHome() {
    const temDisc = DB.disciplinas.length > 0;
    const fsOk = FolderSync.disponivel;
    const fsAtivo = !!FolderSync.handle;

    if (typeof htmlHome._discFiltro === 'undefined') htmlHome._discFiltro = '';

    let faixaPasta = '';
    if (!fsOk) {
        faixaPasta = `<div class="alert-box alert-error">⚠️ Seu navegador não suporta salvar em pasta. Use <b>Chrome, Edge ou Opera no PC</b>. Os dados continuam salvos no navegador.</div>`;
    } else if (fsAtivo) {
        faixaPasta = `
            <div class="alert-box alert-success" style="display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span>📁 Salvando na pasta: <b>${esc(FolderSync.nomePasta)}</b> <span style="color:#888;font-size:0.85em;">(arquivo <code>aprovai_dados.json</code>)</span></span>
                <button class="btn btn-sm btn-cinza" onclick="FolderSync.desconectar()">Desconectar</button>
            </div>`;
    } else {
        faixaPasta = `
            <div class="alert-box" style="background:#fff3cd;color:#856404;border:1px solid #ffeaa7;display:flex;justify-content:space-between;align-items:center;gap:10px;flex-wrap:wrap;">
                <span>💾 <b>Recomendado:</b> salve numa pasta do seu PC pra não perder se limpar o navegador.</span>
                <button class="btn btn-sm" onclick="FolderSync.escolherPasta()">📁 Escolher pasta</button>
            </div>`;
    }

    return `
        ${faixaPasta}
        <div class="busca-box">
            <textarea id="textoBusca" placeholder="Cole aqui o texto da questão para buscar..." onkeydown="if(event.ctrlKey && event.key==='Enter') buscarQuestao(); if(event.key==='Escape') limparBusca()"></textarea>
            <div class="busca-rodape">
                <select id="filtroDisciplina" class="busca-select" onchange="htmlHome._discFiltro = this.value">
                    <option value="">Todas as disciplinas</option>
                    ${DB.disciplinas.map(d => `
                        <option value="${d.id}" ${htmlHome._discFiltro === d.id ? 'selected' : ''}>${esc(d.nome)}</option>
                    `).join('')}
                </select>
                <div class="busca-acoes">
                    <button class="btn btn-cinza" onclick="limparBusca()" title="Limpar o texto e o resultado da busca">🧹 Limpar</button>
                    <button class="btn" onclick="buscarQuestao()">🔍 Buscar Resposta</button>
                </div>
            </div>
        </div>
        <div id="resultadoBusca"></div>
        <div class="inline-form">
            <input type="text" id="novaDisciplina" placeholder="Nome da disciplina" onkeydown="if(event.key==='Enter') adicionarDisciplina()">
            <button class="btn" onclick="adicionarDisciplina()">➕ Adicionar</button>
        </div>
        ${!temDisc ? emptyState('📚', 'Nenhuma disciplina cadastrada', 'Adicione uma disciplina acima para começar.') : `
            <div class="lista">
                ${DB.disciplinas.map(d => {
                    const totalAtiv = d.atividades.length;
                    const totalQdisc = d.atividades.reduce((s, a) => s + a.questoes.length, 0);
                    return `
                        <div class="card card-disciplina" onclick="abrirDisciplina('${d.id}')">
                            <div class="card-info">
                                <h3>📘 ${esc(d.nome)}</h3>
                                <p>${totalAtiv} atividade${totalAtiv !== 1 ? 's' : ''} · ${totalQdisc} questão${totalQdisc !== 1 ? 'ões' : ''}</p>
                            </div>
                            <div class="card-actions">
                                <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); excluirDisciplina('${d.id}')">🗑️</button>
                            </div>
                        </div>
                    `;
                }).join('')}
            </div>
        `}
    `;
}

/* ============================================================
   RENDER: Disciplina
   ============================================================ */
function htmlDisciplina() {
    const d = DB.getDisciplina(view.discId);
    if (!d) { setTimeout(() => irPara({ tipo: 'home' }), 0); return ''; }
    return `
        <div class="disciplina-card-unico">
            <div class="disciplina-topo">
                <h2>📘 ${esc(d.nome)}</h2>
                <button class="btn btn-outline btn-sm" onclick="irPara({tipo:'home'})">← Voltar</button>
            </div>
            <div class="disciplina-form-linha">
                <input type="text" id="novaAtividade" placeholder="Nome da atividade (ex: atividade 1 e 2)"
                       onkeydown="if(event.key==='Enter') adicionarAtividade()">
                <button class="btn" onclick="adicionarAtividade()">➕ Adicionar</button>
            </div>
            <div class="disciplina-lista-atividades">
                ${d.atividades.length === 0
                    ? '<p class="sem-atividade-texto">Nenhuma atividade cadastrada ainda.</p>'
                    : d.atividades.map(a => {
                        const s = calcStats(a);
                        const badgeCls = s.pctAcerto >= 60 ? 'badge-ok' : 'badge-bad';
                        return `
                            <div class="atividade-linha-interna" onclick="abrirAtividade('${a.id}')">
                                <div class="card-info">
                                    <h3>📝 ${esc(a.nome)}</h3>
                                    <p>${s.total} questões · ${s.acertos} acertos · ${s.erros} erros · ${s.emBranco} em branco</p>
                                </div>
                                <div class="card-actions">
                                    ${s.respondidas > 0 ? `<span class="badge ${badgeCls}">${s.acertos}/${s.total} (${s.pctAcerto}%)</span>` : ''}
                                    <button class="btn btn-danger btn-sm" onclick="event.stopPropagation(); excluirAtividade('${a.id}')">🗑️</button>
                                </div>
                            </div>
                        `;
                    }).join('')}
            </div>
        </div>
    `;
}

/* ============================================================
   RENDER: Atividade
   ============================================================ */
function htmlAtividade() {
    const d = DB.getDisciplina(view.discId);
    const a = DB.getAtividade(view.discId, view.ativId);
    if (!d || !a) { setTimeout(() => irPara({ tipo: 'home' }), 0); return ''; }
    const s = calcStats(a);
    return `
        <div class="breadcrumb">
            <span class="link" onclick="irPara({tipo:'home'})">📚 Disciplinas</span>
            <span class="sep">›</span>
            <span class="link" onclick="abrirDisciplina('${d.id}')">${esc(d.nome)}</span>
            <span class="sep">›</span>
            <span class="atual">${esc(a.nome)}</span>
        </div>
        <div class="page-header">
            <h2>📝 ${esc(a.nome)}</h2>
            <p class="page-sub">${esc(d.nome)}</p>
        </div>
        ${s.total > 0 ? `
            <div class="stats-grid">
                <div class="stat-card"><h3>${s.total}</h3><p>Questões</p></div>
                <div class="stat-card verde"><h3>${s.acertos}</h3><p>Acertos</p></div>
                <div class="stat-card vermelho"><h3>${s.erros}</h3><p>Erros</p></div>
                <div class="stat-card azul"><h3>${s.pctAcerto}%</h3><p>Aproveitamento</p></div>
            </div>
        ` : ''}
        <div class="btns-row">
            <button class="btn" onclick="toggleFormColar()">📋 Colar Questões</button>
            <button class="btn btn-outline" onclick="toggleFormImport()">📥 Importar Arquivo</button>
            <button class="btn btn-outline" onclick="toggleFormQuestao()">➕ Adicionar Manual</button>
        </div>
        <div id="formColar" class="form-questao" style="display:none;">
            <h3>📋 Colar Questões</h3>
            <div class="form-group">
                <label>Cole aqui o texto da(s) questão(ões) — uma ou várias de uma vez:</label>
                <textarea id="textoColar" class="preview-textarea" style="min-height:200px;" placeholder="Cole aqui o texto copiado do Moodle, Word, PDF, etc.&#10;&#10;Exemplo:&#10;Questão 1&#10;Enunciado: ...&#10;Opções:&#10;a. ...&#10;b. ...&#10;c. ...&#10;d. ...&#10;e. ...&#10;Resposta correta: d"></textarea>
                <p class="hint">Funciona com 1 questão ou com várias de uma vez. O gabarito pode vir como <b>Resposta correta: d</b>, <b>✅</b> ou <b>(CORRETA)</b>.</p>
            </div>
            <div class="form-actions">
                <button class="btn btn-success" onclick="processarTextoColado()">🔍 Processar</button>
                <button class="btn btn-cinza" onclick="cancelarColar()">Cancelar</button>
            </div>
            <div id="previewColar" style="margin-top:20px;"></div>
        </div>
        <div id="formImport" class="form-questao" style="display:none;">
            <h3>📥 Importar Arquivo</h3>
            <div class="form-group">
                <label>Selecione um ou mais arquivos (.txt, .docx, .pdf, .xls, .xlsx, .csv):</label>
                <input type="file" id="arquivoImport" accept=".txt,.docx,.pdf,.xls,.xlsx,.csv" multiple onchange="lerArquivoImport(event)">
                <p class="hint">PDFs escaneados não funcionam. Segure Ctrl para vários.</p>
            </div>
            <div id="previewImport"></div>
        </div>
        <div id="formQuestao" class="form-questao" style="display:none;">
            <h3>➕ Nova Questão (manual)</h3>
            <div class="form-group">
                <label>Enunciado:</label>
                <textarea id="qEnunciado" placeholder="Digite o enunciado..."></textarea>
            </div>
            <div class="form-group">
                <label>Alternativas:</label>
                ${[0, 1, 2, 3, 4].map(i => `<div class="alt-input"><span class="alt-letra">${letra(i)})</span><input type="text" id="alt${i}" placeholder="Alternativa ${letra(i)}"></div>`).join('')}
            </div>
            <div class="form-group">
                <label>✅ Resposta CORRETA:</label>
                <div class="radio-row">${[0, 1, 2, 3, 4].map(i => `<label><input type="radio" name="correta" value="${i}"> ${letra(i)}</label>`).join('')}</div>
            </div>
            <div class="form-group">
                <label>✍️ Sua resposta (opcional):</label>
                <div class="radio-row">${[0, 1, 2, 3, 4].map(i => `<label><input type="radio" name="aluno" value="${i}"> ${letra(i)}</label>`).join('')}</div>
            </div>
            <div class="form-actions">
                <button class="btn btn-success" onclick="salvarQuestao()">💾 Salvar</button>
                <button class="btn btn-cinza" onclick="fecharFormQuestao()">Cancelar</button>
            </div>
        </div>
        ${s.total === 0
            ? emptyState('❓', 'Nenhuma questão cadastrada', 'Use "Colar Questões" para adicionar de uma vez.')
            : `<div class="lista">${a.questoes.map((q, idx) => htmlQuestaoCard(q, idx)).join('')}</div>`
        }
    `;
}

/* ============================================================
   RENDER: Card de Questão
   ============================================================ */
function htmlQuestaoCard(q, idx) {
    const respondida = q.respostaAluno !== null && q.respostaAluno !== undefined;
    const acertou = respondida && q.respostaAluno === q.respostaCorreta;
    let classe = 'nao-respondida';
    if (respondida) classe = acertou ? 'correta' : 'errada';
    const badge = !respondida
        ? '<span class="badge badge-neutral">⏳ Não respondida</span>'
        : (acertou ? '<span class="badge badge-ok">✅ Correta</span>' : '<span class="badge badge-bad">❌ Errada</span>');
    return `
        <div class="questao-card ${classe}" id="q-${q.id}">
            <div class="questao-header">
                <h4>Questão ${idx + 1}</h4>
                ${badge}
                <div class="questao-actions">
                    ${respondida ? `<button class="btn btn-sm btn-outline" onclick="limparResposta('${q.id}')" title="Desmarcar resposta para refazer">🔄</button>` : ''}
                    <button class="btn btn-sm btn-outline" onclick="toggleFormQuestao('${q.id}')" title="Editar questão">✏️</button>
                    <button class="btn btn-danger btn-sm" onclick="excluirQuestao('${q.id}')" title="Excluir questão">🗑️</button>
                </div>
            </div>
            <p class="enunciado">${esc(q.enunciado)}</p>
            <div class="alternativas">
                ${q.alternativas.map((alt, i) => {
                    const isCorreta = i === q.respostaCorreta;
                    const isAluno = respondida && i === q.respostaAluno;
                    let cls = '';
                    if (isCorreta) cls += ' alt-correta';
                    if (isAluno && !isCorreta) cls += ' alt-errada';
                    if (!respondida) cls += ' clickable';
                    let tag = '';
                    if (isCorreta && isAluno) tag = '<span class="alt-tag alt-tag-ok">✓ Correta · Sua resposta</span>';
                    else if (isCorreta) tag = '<span class="alt-tag alt-tag-ok">✓ Resposta correta</span>';
                    else if (isAluno) tag = '<span class="alt-tag alt-tag-bad">✗ Sua resposta</span>';
                    const click = !respondida ? `onclick="marcarResposta('${q.id}', ${i})"` : '';
                    return `<div class="alternativa${cls}" ${click}><span class="alt-letra">${letra(i)})</span><span class="alt-texto">${esc(alt)}</span>${tag}</div>`;
                }).join('')}
            </div>
            ${!respondida ? '<p class="hint">💡 Clique na alternativa que você respondeu.</p>' : ''}
        </div>
    `;
}

function emptyState(icone, titulo, sub) {
    return `<div class="empty-state"><div class="empty-icon">${icone}</div><h3>${esc(titulo)}</h3><p>${esc(sub)}</p></div>`;
}

/* ============================================================
   INICIALIZAÇÃO
   ============================================================ */
(async () => {
    try {
        await FolderSync.restaurar();
    } catch (e) {
        console.warn('Erro ao restaurar pasta:', e);
    }
    render();
>>>>>>> 87bec2acc1396b1decde587add18cbf616f596b9
})();