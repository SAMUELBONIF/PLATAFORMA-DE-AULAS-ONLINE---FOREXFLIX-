// 1. CONFIGURAÇÕES DO SUPABASE (Substitua pelos seus dados)
const SUPABASE_URL = 'https://mogrgztiqjlvbjngukgo.supabase.co';
const SUPABASE_KEY = 'sb_publishable_l0-bhEb9TxbspgB_BbIRhQ_kPyvEeCg';
const _supabase = supabase.createClient(SUPABASE_URL, SUPABASE_KEY);



let cursoData = [];
let progresso = {}; 
let moduloAtualId = null;

// --- 2. LÓGICA DE TEMAS (DARK/LIGHT MODE) ---
function loadTheme() {
    const savedTheme = localStorage.getItem('theme');
    const icon = document.getElementById('theme-icon'); // Pegamos o elemento
    
    if (savedTheme === 'light') {
        document.body.classList.add('light-mode');
        // SÓ altera o innerText se o ícone existir na página atual
        if (icon) icon.innerText = '☀️';
    }
}

function toggleTheme() {
    const body = document.body;
    const icon = document.getElementById('theme-icon');
    body.classList.toggle('light-mode');
    
    const isLight = body.classList.contains('light-mode');
    localStorage.setItem('theme', isLight ? 'light' : 'dark');
    
    // Proteção para o caso do ícone não existir em todas as páginas
    if (icon) {
        icon.innerText = isLight ? '☀️' : '🌙';
    }
}



// --- 3. PROTEÇÃO DE ACESSO E SESSÃO ---
async function checkUser() {
    const { data: { user }, error: authError } = await _supabase.auth.getUser();
    
    if (!user || authError) {
        if (!window.location.pathname.includes('login.html')) {
            window.location.href = "login.html";
        }
        return;
    }

    if (user.email === "samuelbonifacio528@gmail.com") return;

    // AQUI: Usando 'profiles' (tabela correta) e mapeando para a variável 'perfil'
    const { data: perfil, error } = await _supabase
        .from('profiles') 
        .select('autorizado')
        .eq('id', user.id)
        .single();

    // Verificação de segurança: se houver erro na busca ou se autorizado for false
    if (error || !perfil || perfil.autorizado === false) {
        alert("Sua conta aguarda aprovação do administrador.");
        await _supabase.auth.signOut();
        window.location.replace("login.html");
    }

    document.body.style.display = "block"
}



async function verificarAutorizacao(user) {
    // O ADM (você) está sempre autorizado
    if (user.email === "samuelbonifacio528@gmail.com") return true;

    const { data, error } = await _supabase
        .from('profiles')
        .select('autorizado')
        .eq('id', user.id)
        .single();

    if (error || !data.autorizado) {
        alert("Sua conta está aguardando aprovação do administrador.");
        await _supabase.auth.signOut(); // Desloga o penetra
        window.location.href = "login.html";
        return false;
    }
    return true;
}





// --- 4. CARREGAR DADOS DO SUPABASE E TRATAR REDIRECIONAMENTO DO PERFIL ---
async function loadData() {
    // Buscamos os módulos e as aulas vinculadas a eles
    const { data, error } = await _supabase
        .from('modulos')
        .select(`
            id, 
            titulo, 
            capa, 
            created_at,
            aulas (
                id,
                modulo_id,
                titulo,
                video_id,
                descricao,
                pdf_link,
                created_at
            )
        `)
        .order('created_at', { ascending: true });

    if (error) {
        console.error("Erro ao carregar dados:", error);
    } else {
        // Organizamos as aulas por data de criação dentro de cada módulo
        cursoData = data.map(mod => ({
            ...mod,
            aulas: mod.aulas.sort((a, b) => new Date(a.created_at) - new Date(b.created_at))
        }));
        
        // Renderiza a interface inicial
        renderModulos();
        renderSelectModulos();

        // --- LÓGICA PARA ABRIR AULA VINDA DO PERFIL ---
        const urlParams = new URLSearchParams(window.location.search);
        const aulaIdDaUrl = urlParams.get('aula');

        if (aulaIdDaUrl) {
            console.log("Aula detectada na URL, tentando abrir:", aulaIdDaUrl);
            
            let aulaEncontrada = null;
            let moduloPaiId = null;

            // Percorre os dados para encontrar a aula correspondente ao ID da URL
            cursoData.forEach(mod => {
                const busca = mod.aulas.find(a => a.id === aulaIdDaUrl);
                if (busca) {
                    aulaEncontrada = busca;
                    moduloPaiId = mod.id;
                }
            });

            if (aulaEncontrada) {
                // Abre o container das aulas e dá o play automático
                abrirAulaPelaBusca(
                    moduloPaiId, 
                    aulaEncontrada.id, 
                    aulaEncontrada.video_id, 
                    aulaEncontrada.titulo, 
                    aulaEncontrada.descricao, 
                    aulaEncontrada.pdf_link
                );
            }
        }
    }
}
      

// --- 5. FUNÇÕES DE ADMIN ---
async function addModulo() {
    const titulo = document.getElementById('mod-title').value;
    const capaFile = document.getElementById('mod-capa-file').files[0];

    if (!titulo || !capaFile) {
        return alert("Por favor, preencha o título e selecione uma imagem de capa.");
    }

    // 1. Gerar um nome único para o arquivo para evitar conflitos
    const fileExt = capaFile.name.split('.').pop();
    const fileName = `${Math.random()}.${fileExt}`;
    const filePath = `${fileName}`;

    try {
        // 2. Fazer o upload para o Storage do Supabase
        const { data: uploadData, error: uploadError } = await _supabase.storage
            .from('capas')
            .upload(filePath, capaFile);

        if (uploadError) throw uploadError;

        // 3. Pegar a URL pública da imagem que acabamos de subir
        const { data: publicUrlData } = _supabase.storage
            .from('capas')
            .getPublicUrl(filePath);

        const capaUrl = publicUrlData.publicUrl;

        // 4. Salvar o módulo no banco de dados com o link da imagem
        const { error: dbError } = await _supabase
            .from('modulos')
            .insert([{ titulo: titulo, capa: capaUrl }]);

        if (dbError) throw dbError;

        alert("Módulo criado com sucesso!");
        document.getElementById('mod-title').value = '';
        document.getElementById('mod-capa-file').value = ''; // Limpa o campo de arquivo
        loadData();

    } catch (error) {
        alert("Erro ao criar módulo: " + error.message);
        console.error(error);
    }
}


async function addAula() {
    const moduloId = document.getElementById('select-modulo').value;
    const titulo = document.getElementById('aula-titulo').value; // Variável é 'titulo'
    const linkVideo = document.getElementById('aula-link').value;
    const desc = document.getElementById('aula-desc').value;
    const pdf = document.getElementById('aula-pdf-file').files[0];

    if (!moduloId || !titulo || !linkVideo) {
        alert("Preencha o módulo, título e o link do vídeo!");
        return;
    }

    let pdfUrl = '';
    if (pdf) {
        const fileExt = pdf.name.split('.').pop();
        const fileName = `${Math.random()}.${fileExt}`;
        const { data: uploadData, error: uploadError } = await _supabase.storage.from('materiais').upload(fileName, pdf);
        if (!uploadError) {
            const { data: publicUrlData } = _supabase.storage.from('materiais').getPublicUrl(fileName);
            pdfUrl = publicUrlData.publicUrl;
        }
    }

    // CORREÇÃO 1: Adicionar 'data' para receber o retorno do Supabase
    const { data, error } = await _supabase.from('aulas').insert([{
        modulo_id: moduloId,
        titulo: titulo,
        video_id: linkVideo,
        descricao: desc,
        pdf_link: pdfUrl
    }]).select(); // O select() é essencial

    if (error) {
        alert("Erro ao salvar aula: " + error.message);
    } else {
        // CORREÇÃO 2: Verificar se 'data' existe e usar a variável 'titulo' correta
        if (data && data.length > 0) {
            console.log("Aula criada, gerando notificação...");
            
            // Usamos 'titulo' (que definimos no início) e não 'tituloAula'
            await criarNotificacao(titulo, 'aula', data[0].id);

            alert("Aula adicionada com sucesso!");
            location.reload();
        } else {
            // Caso o insert funcione mas o select falhe em retornar o dado
            alert("Aula adicionada, mas houve um erro ao gerar a notificação visual.");
            location.reload();
        }
    }
}


// Função para eliminar um Módulo
async function deleteModulo(id, event) {
    event.stopPropagation(); // Impede de abrir o módulo ao clicar em excluir
    if (!confirm("Tem certeza que deseja eliminar este módulo e todas as suas aulas?")) return;

    const { error } = await _supabase.from('modulos').delete().eq('id', id);

    if (error) alert("Erro ao eliminar: " + error.message);
    else loadData();
}

// Função para eliminar uma Aula
// NO FINAL DO SEU script.js
async function deletarAula(id) {
    const confirmacao = confirm("Deseja realmente excluir esta aula?");
    if (!confirmacao) return;

    const { error } = await _supabase
        .from('aulas')
        .delete()
        .eq('id', id);

    if (error) {
        alert("Erro ao deletar: " + error.message);
    } else {
        alert("Aula deletada!");
        location.reload();
    }
}






// função para editar modulo (pode ser chamada no futuro, não implementada na interface ainda)
async function updateModulo(moduloId) {
    const novoTitulo = document.getElementById('mod-title').value;
    const novaCapaFile = document.getElementById('mod-capa-file').files[0];

    if (!novoTitulo) {
        return alert("O título não pode estar vazio.");
    }

    try {
        let capaUrl = null;

        // 1. Se o usuário selecionou um NOVO arquivo, fazemos o upload
        if (novaCapaFile) {
            const fileExt = novaCapaFile.name.split('.').pop();
            const fileName = `${Math.random()}.${fileExt}`;
            const filePath = `${fileName}`;

            const { data: uploadData, error: uploadError } = await _supabase.storage
                .from('capas')
                .upload(filePath, novaCapaFile);

            if (uploadError) throw uploadError;

            const { data: publicUrlData } = _supabase.storage
                .from('capas')
                .getPublicUrl(filePath);

            capaUrl = publicUrlData.publicUrl;
        }

        // 2. Montamos o objeto de atualização
        const updates = {
            titulo: novoTitulo,
            // Só atualizamos a capa no banco se uma nova foi carregada
            ...(capaUrl && { capa: capaUrl }) 
        };

        // 3. Atualizamos no banco de dados filtrando pelo ID
        const { error: dbError } = await _supabase
            .from('modulos')
            .update(updates)
            .eq('id', moduloId);

        if (dbError) throw dbError;

        alert("Módulo atualizado com sucesso!");
        
        // Limpeza e reset
        document.getElementById('mod-title').value = '';
        document.getElementById('mod-capa-file').value = '';
        
        // Se você tiver um botão de "Salvar" que muda entre Adicionar e Editar, reset ele aqui
        loadData();

    } catch (error) {
        alert("Erro ao atualizar módulo: " + error.message);
        console.error(error);
    }
}


// Variável global para saber se estamos editando
let idModuloSendoEditado = null;

function prepararEdicao(id, titulo) {
    idModuloSendoEditado = id;
    document.getElementById('mod-title').value = titulo;
    
    // Opcional: Mudar o texto do botão de "Adicionar" para "Salvar Alterações"
    const btn = document.querySelector('button[onclick="addModulo()"]');
    if (btn) {
        btn.innerText = "Salvar Alterações";
        btn.onclick = () => updateModulo(idModuloSendoEditado);
    }
}





// --- 6. RENDERIZAÇÃO E INTERFACE ---
function renderModulos() {
    const grid = document.getElementById('grid-modulos');
    if(!grid) return;
    grid.innerHTML = '';
    
    // Verificamos se o usuário atual é o admin
    const isAdmin = document.getElementById('btn-admin').style.display !== 'none';

    cursoData.forEach(mod => {
        grid.innerHTML += `
            <div class="card-modulo" onclick="openModulo('${mod.id}')">
                <img src="${mod.capa || 'https://via.placeholder.com/400x225'}" alt="Capa">
                <h3>${mod.titulo}</h3>
                <div style="padding: 0 15px 15px">
                    <p style="font-size:0.8rem; opacity:0.6; margin:0">${mod.aulas ? mod.aulas.length : 0} aulas</p>
                    ${isAdmin ? `<button class="btn-delete" onclick="deleteModulo('${mod.id}', event)">Eliminar Módulo</button>` : ''}
                </div>
            </div>
        `;
    });
}

function openModulo(id) {
    moduloAtualId = id;
    const modulo = cursoData.find(m => m.id === id);
    document.getElementById('modulos-container').classList.add('hidden');
    document.getElementById('aulas-container').classList.remove('hidden');
    
    // EM VEZ DE MAPEAR MANUALMENTE, use a função que já tem a ordem certa:
    renderAulas(modulo); 
}



async function playVideo(aulaId, linkBruto, titulo, desc, pdf) {




// ADICIONE ESTA LINHA AQUI:
    salvarNoHistorico({ 
        aulaId: aulaId, 
        videoUrlOuId: linkBruto, 
        titulo: titulo 
    });




    // Esses logs agora devem mostrar os dados na ordem certa!
    console.log("--- Executando playVideo ---");
    console.log("1. ID recebido (UUID):", aulaId);
    console.log("2. Link recebido:", linkBruto);

    // Validação de segurança: Se o 1º parâmetro for um link, a ordem ainda está errada
    if (!aulaId || aulaId.toString().includes('http')) {
        console.error("DADO INVERTIDO: O ID recebeu uma URL:", aulaId);
        return;
    }

    // EXTRAÇÃO: Transforma "https://www.youtube.com/watch?v=fbIlhMJpP10" em "fbIlhMJpP10"
    const videoID = extrairVideoID(linkBruto);
    const embedUrl = `https://www.youtube.com/embed/${videoID}`;
    
    const player = document.getElementById('video-player');
    if (player) {
        player.innerHTML = `<iframe src="${embedUrl}" allowfullscreen frameborder="0" style="width:100%; height:100%; border-radius:12px;"></iframe>`;
    }
    
    document.getElementById('view-titulo').innerText = titulo || "Aula";
    document.getElementById('view-desc').innerText = desc || "";
    
    const materialArea = document.getElementById('view-material');
    if (materialArea) {
        materialArea.innerHTML = pdf ? `<a href="${pdf}" target="_blank" class="btn-download">Material PDF</a>` : '';
    }

    // Carregar comentários
    if (typeof carregarComentarios === 'function') carregarComentarios(aulaId);





    
}

// Função para limpar o link do YouTube (essencial!)
function extrairVideoID(url) {
    if (!url) return '';
    if (url.length === 11) return url; // Já é o ID
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : url;
}

   
    
    

function toggleAdmin() { document.getElementById('admin-panel').classList.toggle('hidden'); }

function backToModules() { 
    document.getElementById('modulos-container').classList.remove('hidden');
    document.getElementById('aulas-container').classList.add('hidden');
    renderModulos();
}

function renderSelectModulos() {
    const select = document.getElementById('select-modulo');
    if(select) {
        select.innerHTML = cursoData.map(m => `<option value="${m.id}">${m.titulo}</option>`).join('');
    }
}


async function renderAulas(modulo) {
    const lista = document.getElementById('lista-aulas');
    if (!lista) return;
    
    // 1. Verificar se é Admin para mostrar o botão de deletar
    const { data: { user } } = await _supabase.auth.getUser();
    const isAdmin = user?.email === "samuelbonifacio528@gmail.com";

    lista.innerHTML = ''; 

    if (!modulo.aulas || modulo.aulas.length === 0) {
        lista.innerHTML = '<li style="color: gray; padding: 10px;">Nenhuma aula cadastrada neste módulo.</li>';
        return;
    }

    modulo.aulas.forEach(aula => {
        const li = document.createElement('li');
        li.className = 'aula-item-container';
        li.style.display = 'flex';
        li.style.justifyContent = 'space-between';
        li.style.alignItems = 'center';
        li.style.padding = '10px';
        li.style.borderBottom = '1px solid #222';

        // Definir o botão de deletar apenas para Admin
        const btnDeletarHtml = isAdmin ? 
            `<button onclick="event.stopPropagation(); deletarAula('${aula.id}')" class="btn-delete-small" title="Excluir Aula">🗑️</button>` : '';

        // Conteúdo interno do LI usando Template String (forma correta)
        li.innerHTML = `
            <span style="cursor: pointer; flex-grow: 1;" onclick="executarPlay('${aula.id}')">
                ▶ ${aula.titulo}
            </span>
            <div class="acoes-aula" style="display: flex; gap: 10px; align-items: center;">
                ${btnDeletarHtml}
                <button class="btn-assistir" onclick="executarPlay('${aula.id}')">Assistir</button>
            </div>
        `;

        // Função auxiliar interna para chamar o playVideo com os dados certos
        window.executarPlay = (id) => {
            const a = modulo.aulas.find(item => item.id === id);
            if(a) {
                playVideo(
                    a.id,           // UUID
                    a.video_id,     // Link do YouTube
                    a.titulo,       // Título
                    a.descricao,    // Descrição
                    a.pdf_link      // Link do PDF
                );
            }
        };

        lista.appendChild(li);
    });
}




function filtrarConteudo() {
    const termo = document.getElementById('search-input').value.toLowerCase();
    const gridModulos = document.getElementById('grid-modulos');
    const searchResults = document.getElementById('search-results');
    const listaResultados = document.getElementById('lista-resultados-busca');

    if (termo.length > 0) {
        gridModulos.classList.add('hidden');
        searchResults.classList.remove('hidden');
        listaResultados.innerHTML = '';

        let encontrou = false;

        cursoData.forEach(mod => {
            mod.aulas.forEach(aula => {
                if (aula.titulo.toLowerCase().includes(termo) || (aula.descricao && aula.descricao.toLowerCase().includes(termo))) {
                    encontrou = true;
                    // Dentro do forEach da busca:
          listaResultados.innerHTML += `
                <li class="search-item" onclick="abrirAulaPelaBusca('${mod.id}', '${aula.id}', '${aula.video_id}', '${aula.titulo}', '${aula.descricao}', '${aula.pdf_link}')">
              <div>
                 <strong>${aula.titulo}</strong>
                 <br><small>${aula.descricao ? aula.descricao.substring(0, 60) + '...' : ''}</small>
                </div>
             <span class="mod-tag">${mod.titulo}</span>
         </li>
                    `;
                }
            });
        });

        if (!encontrou) {
            listaResultados.innerHTML = '<p style="text-align:center; opacity:0.5;">Nenhuma aula encontrada com esse termo.</p>';
        }
    } else {
        gridModulos.classList.remove('hidden');
        searchResults.classList.add('hidden');
    }
}

// Função para abrir a aula direto da busca
function abrirAulaPelaBusca(moduloId, aulaId, videoId, titulo, desc, pdf) {
    // 1. Abre o container do módulo
    openModulo(moduloId);
    // 2. Toca o vídeo e carrega comentários usando a ordem certa
    playVideo(aulaId, videoId, titulo, desc, pdf);
}



// Carregar aula recente ao iniciar
function loadRecent() {
    const lastAula = JSON.parse(localStorage.getItem('ultima_aula'));
    const container = document.getElementById('recent-container');
    const card = document.getElementById('recent-card');

    if (lastAula && lastAula.titulo) {
        container.classList.remove('hidden');
        card.onclick = () => abrirAulaPelaBusca(lastAula.moduloId, lastAula.videoId, lastAula.titulo, lastAula.desc, lastAula.pdf);
        card.innerHTML = `
            <div style="width: 100px; height: 60px; background: #000; border-radius: 4px; display:flex; align-items:center; justify-content:center; font-size: 0.7rem; color: var(--primary)">
                ▶ REPRODUZIR
            </div>
            <div style="text-align: left;">
                <h4 style="margin: 0; font-size: 0.9rem;">${lastAula.titulo}</h4>
                <small style="opacity: 0.6; font-size: 0.7rem;">Clique para continuar assistindo</small>
            </div>
        `;
    }
}

let aulaAtualIdParaComentarios = null;

// Chame esta função dentro da sua função playVideo(id, titulo, desc, pdf)
// Você precisará passar o ID real da aula (UUID) para ela

async function carregarComentarios(aulaId) {
    const display = document.getElementById('comments-display');
    if (!display) return;

    // VALIDAR SE É UM UUID (O link do Youtube tem 'http' ou 'youtu', o UUID não)
    if (!aulaId || aulaId.includes('http') || aulaId.includes('youtu')) {
        console.error("ERRO: Tentativa de carregar comentários com URL em vez de ID.");
        display.innerHTML = '<p style="opacity:0.5;">Erro ao carregar comentários desta aula.</p>';
        return; 
    }

    aulaAtualIdParaComentarios = aulaId;

    const { data, error } = await _supabase
        .from('comentarios')
        .select('*')
        .eq('aula_id', aulaId)
        .order('created_at', { ascending: true });

    if (error) {
        console.error("Erro Supabase:", error);
        display.innerHTML = '<p style="opacity:0.5;">Comentários indisponíveis.</p>';
        return;
    }

    if (!data || data.length === 0) {
        display.innerHTML = '<p style="opacity:0.5; padding:20px;">Nenhum comentário. Seja o primeiro!</p>';
        return;
    }

    const principais = data.filter(c => !c.parent_id);
    const respostas = data.filter(c => c.parent_id);

    display.innerHTML = principais.map(com => {
        const suasRespostas = respostas.filter(r => r.parent_id === com.id);
        return renderCommentHTML(com, suasRespostas);
    }).join('');
}




function renderCommentHTML(com, respostas) {
    const userEmail = com.user_email;
    return `
        <div class="comment-card" id="com-${com.id}">
            <div class="comment-header">
                <strong>${userEmail}</strong>
                <span>${new Date(com.created_at).toLocaleDateString()}</span>
            </div>
            <p id="text-${com.id}">${com.conteúdo}</p>
            <div class="comment-actions">
                <span onclick="reagir('${com.id}')">👍 ${com.reacoes.likes}</span>
                <span onclick="mostrarInputResposta('${com.id}')">Responder</span>
                <span onclick="prepararEdicao('${com.id}', '${com.conteúdo}')">Editar</span>
            </div>
            <div id="reply-box-${com.id}"></div>
            <div class="reply-container">
                ${respostas.map(r => `<div class="comment-card" style="font-size:0.9rem"><strong>${r.user_email}:</strong> ${r.conteúdo}</div>`).join('')}
            </div>
        </div>
    `;
}

async function postarComentario(parentId = null) {
    const { data: { user } } = await _supabase.auth.getUser();
    const textInput = parentId ? document.getElementById(`reply-input-${parentId}`) : document.getElementById('new-comment-text');
    const conteudo = textInput.value;

    if (!conteudo) return;

    const { error } = await _supabase.from('comentarios').insert([{
        aula_id: aulaAtualIdParaComentarios,
        user_id: user.id,
        user_email: user.email,
        conteúdo: conteudo,
        parent_id: parentId
    }]);

    if (!error) {
        textInput.value = '';
        carregarComentarios(aulaAtualIdParaComentarios);
    }
}

async function reagir(id) {
    // Lógica simples de incremento (Em produção, verificar se user já deu like)
    const { data } = await _supabase.from('comentarios').select('reacoes').eq('id', id).single();
    let novasReacoes = { ...data.reacoes, likes: data.reacoes.likes + 1 };
    
    await _supabase.from('comentarios').update({ reacoes: novasReacoes }).eq('id', id);
    carregarComentarios(aulaAtualIdParaComentarios);
}

function mostrarInputResposta(id) {
    document.getElementById(`reply-box-${id}`).innerHTML = `
        <input type="text" id="reply-input-${id}" class="edit-input" placeholder="Sua resposta...">
        <button onclick="postarComentario('${id}')">Enviar</button>
    `;
}

async function prepararEdicao(id, textoAntigo) {
    const p = document.getElementById(`text-${id}`);
    p.innerHTML = `<input type="text" id="edit-field-${id}" class="edit-input" value="${textoAntigo}">
                   <button onclick="salvarEdicao('${id}')">Salvar</button>`;
}

async function salvarEdicao(id) {
    const novoTexto = document.getElementById(`edit-field-${id}`).value;
    await _supabase.from('comentarios').update({ conteúdo: novoTexto }).eq('id', id);
    carregarComentarios(aulaAtualIdParaComentarios);
}


// Função para extrair o ID do vídeo (Corrige o erro de "not defined")
function extrairVideoID(url) {
    if (!url) return "";
    const regExp = /^.*((youtu.be\/)|(v\/)|(\/u\/\w\/)|(embed\/)|(watch\?))\??v?=?([^#&?]*).*/;
    const match = url.match(regExp);
    return (match && match[7].length == 11) ? match[7] : url;
}

// Função para abrir o módulo e a aula pela busca (Corrigida)
function abrirAulaPelaBusca(moduloId, aulaId, videoId, titulo, desc, pdf) {
    // 1. Abre o container do módulo
    openModulo(moduloId);
    // 2. Toca o vídeo e carrega comentários
    playVideo(aulaId, videoId, titulo, desc, pdf);
}





function salvarNoHistorico(aula) {
    let historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    // Remove se já existir para não duplicar e coloca no topo
    historico = historico.filter(a => a.aulaId !== aula.aulaId);
    historico.unshift(aula); 
    if(historico.length > 10) historico.pop(); // Limite de 10 aulas
    localStorage.setItem('historicoAulas', JSON.stringify(historico));
    renderHistorico();
}

function renderHistorico() {
    const container = document.getElementById('history-carousel');
    const historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    
    container.innerHTML = historico.map(aula => `
        <div class="carousel-item" onclick="playVideo('${aula.aulaId}', '${aula.videoUrlOuId}', '${aula.titulo}')">
            <div class="item-overlay">▶</div>
            <p>${aula.titulo}</p>
        </div>
    `).join('');
}


async function uploadAvatar() {
    const fileInput = document.getElementById('avatar-input');
    const file = fileInput.files[0];
    if (!file) return;

    const { data: { user } } = await _supabase.auth.getUser();
    
    // IMPORTANTE: O nome do arquivo deve começar com o ID do usuário
    // para que as regras de segurança (RLS) funcionem corretamente
    const fileExt = file.name.split('.').pop();
    const fileName = `${user.id}/${Date.now()}.${fileExt}`; // Criamos uma "subpasta" com o ID

    // 1. Upload para o Storage
    const { data: storageData, error: storageError } = await _supabase.storage
        .from('avatars')
        .upload(fileName, file, {
            upsert: true // Se já existir uma foto, ele substitui
        });

    if (storageError) {
        console.error("Erro no Storage:", storageError);
        alert("Erro ao subir imagem: " + storageError.message);
        return;
    }

    // 2. Pegar a URL pública
    const { data: { publicUrl } } = _supabase.storage
        .from('avatars')
        .getPublicUrl(fileName);

    // 3. Salvar na tabela Profiles
    const { error: dbError } = await _supabase
        .from('profiles')
        .upsert({ id: user.id, avatar_url: publicUrl });

    if (!dbError) {
        // Atualiza as imagens na tela
        if (document.getElementById('profile-avatar-img')) 
            document.getElementById('profile-avatar-img').src = publicUrl;
        if (document.getElementById('header-avatar')) 
            document.getElementById('header-avatar').src = publicUrl;
        
        alert("Foto atualizada com sucesso!");
    }
}


async function resetPassword() {
    const { data: { user } } = await _supabase.auth.getUser();
    const { error } = await _supabase.auth.resetPasswordForEmail(user.email);
    if (!error) alert("Link de redefinição enviado para seu e-mail!");
}

async function logout() {
    await _supabase.auth.signOut();
    window.location.reload();
}

function toggleProfile() {
    document.getElementById('profile-panel').classList.toggle('hidden');
    document.getElementById('modulos-container').classList.toggle('hidden');
    if(!document.getElementById('profile-panel').classList.contains('hidden')) {
        renderHistorico();
    }
}



function showToast(mensagem) {
    const toast = document.createElement('div');
    toast.className = 'toast-notification';
    toast.innerText = mensagem;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}


// --- FUNÇÃO DE NOTIFICAÇÃO (TOAST) ---
function showToast(mensagem, tipo = 'sucesso') {
    const toast = document.createElement('div');
    toast.className = `toast-notification ${tipo}`;
    toast.innerText = mensagem;
    document.body.appendChild(toast);
    setTimeout(() => toast.remove(), 3000);
}

// --- GESTÃO DO HISTÓRICO NO CARROSSEL ---
function salvarNoHistorico(aula) {
    let historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    // Remove duplicados e coloca no início
    historico = historico.filter(a => a.aulaId !== aula.aulaId);
    historico.unshift(aula); 
    if(historico.length > 8) historico.pop(); // Mantém as últimas 8
    localStorage.setItem('historicoAulas', JSON.stringify(historico));
}

function renderHistorico() {
    const container = document.getElementById('history-carousel');
    if (!container) return;
    
    const historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    
    if (historico.length === 0) return;

    container.innerHTML = historico.map(aula => `
        <div class="carousel-item" onclick="window.location.href='index.html?aula=${aula.aulaId}'">
            <div class="carousel-thumb">▶</div>
            <p title="${aula.titulo}">${aula.titulo}</p>
        </div>
    `).join('');
}

// --- DADOS DO PERFIL (AVATAR E EMAIL) ---
async function carregarDadosPerfil() {
    try {
        const { data: { user } } = await _supabase.auth.getUser();
        if (!user) return;

        const { data: profiles, error: profileError } = await _supabase
            .from('profiles')
            .select('*')
            .eq('id', user.id)
            .maybeSingle();
        
        console.log("Dados brutos do perfil:", profiles);

        // 1. ATUALIZAÇÃO DO NOME (Sem travar a função)
        const nameDisplay = document.getElementById('user-email-display');
        if (nameDisplay) { // Apenas executa se o elemento existir
            if (profiles) {
                const nomeUsuario = profiles.full_names || profiles.full_name;
                nameDisplay.innerText = nomeUsuario || user.email;
            } else {
                nameDisplay.innerText = user.email;
            }
        }

        // 2. ATUALIZAÇÃO DOS AVATARES E PONTOS (Independente do nome)
        if (profiles) {
            const imgHeader = document.getElementById('header-avatar');
            const imgProfile = document.getElementById('profile-avatar-img');
            const pontosDisplay = document.getElementById('user-points');

            // Atualiza o avatar do cabeçalho
            if (imgHeader && profiles.avatar_url) {
                imgHeader.src = profiles.avatar_url;
            }

            // Atualiza o avatar da página de perfil
            if (imgProfile && profiles.avatar_url) {
                imgProfile.src = profiles.avatar_url;
            }

            // Atualiza pontos
            if (pontosDisplay) {
                pontosDisplay.innerText = profiles.pontos || 0;
            }
        }

    } catch (err) {
        console.error("Erro no perfil:", err);
    }
}

// --- LOGOUT ---
async function logout() {
    await _supabase.auth.signOut();
    window.location.href = 'index.html'; // Redireciona para home (onde o checkUser pedirá login)
}




// Função para verificar e mostrar notificações
async function verificarNotificacoes() {
    // Busca a última notificação (limite de 1 para não sobrecarregar)
    const { data, error } = await _supabase
        .from('notificacoes')
        .select('*')
        .order('criado_at', { ascending: false })
        .limit(1)
        .maybeSingle();

    if (data) {
        const ultimaVista = localStorage.getItem('ultima_notificacao_id');
        
        // Se a notificação for nova (ID diferente da última vista)
        if (ultimaVista !== data.id) {
            showToast(`${data.titulo}: ${data.mensagem}`);
            localStorage.setItem('ultima_notificacao_id', data.id);
        }
    }
}

// Chame esta função dentro do seu checkUser(), logo após carregarDadosPerfil()
async function checkUser() {
    const { data: { user }, error } = await _supabase.auth.getUser();
    
    if (error || !user) {
        window.location.href = 'auth.html';
    } else {
        carregarDadosPerfil(); 
        verificarNotificacoes(); // <--- Adicione esta linha aqui!

        if(user.email !== "samuelbonifacio528@gmail.com") { 
            const btnAdmin = document.getElementById('btn-admin');
            if(btnAdmin) btnAdmin.style.display = 'none';
        }
        loadData(); 
    }
}

function salvarNoHistorico(aula) {
    let historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    
    // Remove a aula se ela já existir (para movê-la para o topo)
    historico = historico.filter(a => a.aulaId !== aula.aulaId);
    
    // Adiciona no início do array
    historico.unshift(aula); 
    
    // Mantém apenas as últimas 8 aulas
    if(historico.length > 8) historico.pop(); 
    
    localStorage.setItem('historicoAulas', JSON.stringify(historico));
}


function renderHistorico() {
    const container = document.getElementById('history-carousel');
    if (!container) return;
    
    const historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    
    // Se houver histórico, removemos a mensagem de vazio
    if (historico.length > 0) {
        container.innerHTML = historico.map(aula => `
            <div class="carousel-item" onclick="window.location.href='index.html?aula=${aula.aulaId}'">
                <div class="carousel-thumb">▶</div>
                <p title="${aula.titulo}">${aula.titulo}</p>
            </div>
        `).join('');
    } else {
        container.innerHTML = '<p class="empty-msg">Ainda não assistiu a nenhuma aula.</p>';
    }
}





// --- LÓGICA DO BLOG ---


// Variável global para guardar os posts carregados
let postsBlogData = [];

async function carregarPosts() {
    try {
        // 1. Identifica o utilizador atual e verifica se é o Admin
        const { data: { user } } = await _supabase.auth.getUser();
        const isAdmin = user?.email === "samuelbonifacio528@gmail.com";

        // 2. Busca todos os posts ordenados pela data agendada (mais recentes primeiro)
        const { data, error } = await _supabase
            .from('blog_posts')
            .select('*')
            .order('data_agendada', { ascending: false });

        if (error) throw error;

        const agora = new Date();

        // 3. LÓGICA DE AGENDAMENTO:
        // Se for Admin: vê todos os posts (incluindo os futuros).
        // Se for Aluno: só vê posts onde a data_agendada já passou ou é agora.
        postsBlogData = isAdmin 
            ? data 
            : data.filter(post => new Date(post.data_agendada) <= agora);

        // 4. Verifica se há um ID de post na URL (vindo do Letreiro de Notícias)
        const urlParams = new URLSearchParams(window.location.search);
        const postIdDaUrl = urlParams.get('post');

        if (postIdDaUrl) {
            // Se houver ID na URL, abre o post detalhado diretamente
            abrirPostDetalhado(postIdDaUrl);
        } else {
            // Caso contrário, renderiza a grade de "caixinhas"
            renderizarGradePosts();
        }

    } catch (error) {
        console.error("Erro ao carregar posts:", error.message);
    }
}
async function abrirPostDetalhado(postId) {
    const post = postsBlogData.find(p => p.id === postId);
    if (!post) return;

    const { data: { user } } = await _supabase.auth.getUser();
    const isAdmin = user?.email === "samuelbonifacio528@gmail.com";
    const jaCurtiu = localStorage.getItem(`curtiu_${post.id}`) ? 'liked' : '';

    // Esconde a grade e mostra o detalhe
    
    document.getElementById('blog-grid').classList.add('hidden');
    document.getElementById('btn-voltar-blog').classList.remove('hidden');
    const detalheContainer = document.getElementById('blog-post-detalhe');
    detalheContainer.classList.remove('hidden');

    detalheContainer.innerHTML = `
        <div class="blog-post-full">
            <img src="${post.capa_url || ''}" class="blog-capa-detalhe">
            <div class="blog-header-actions">
                <h1>${post.titulo}</h1>
                ${isAdmin ? `
                    <div class="admin-btns">
                        <button onclick="prepararEdicaoPost('${post.id}')" class="btn-edit-small">✏️</button>
                        <button onclick="eliminarPost('${post.id}')" class="btn-delete-small">🗑️</button>
                    </div>
                ` : ''}
            </div>
            
            <p class="post-text-full" style="color: #e2e8f0 !important; line-height: 1.6; white-space: pre-wrap;">
                ${post.conteudo}
            </p>

            
            
            <div class="blog-actions">
                <button onclick="curtirPost('${post.id}')" class="btn-like ${jaCurtiu}" id="btn-like-${post.id}">
                    ❤️ <span id="like-count-${post.id}">${post.likes || 0}</span>
                </button>
            </div>

            <div class="blog-comments-section" id="blog-comments-${post.id}">
                </div>
        </div>
    `;

    const corpoTexto = document.getElementById('texto-corpo-post');
    if (corpoTexto) {
        corpoTexto.setAttribute('style', 'color: #888888 !important; white-space: pre-wrap !important; display: block !important;');
    }

    // Sistema de recompensa
    if (!sessionStorage.getItem(`lido_${postId}`)) {
        adicionarPontos(5);
        sessionStorage.setItem(`lido_${postId}`, 'true');
    }

    // Carrega os comentários e foca no topo da página
    abrirComentariosBlog(post.id);
    window.scrollTo(0, 0);
}

function voltarParaGeralBlog() {
    document.getElementById('blog-grid').classList.remove('hidden');
    document.getElementById('blog-post-detalhe').classList.add('hidden');
    document.getElementById('btn-voltar-blog').classList.add('hidden');
}
            

async function publicarPost() {
    try {
        const titulo = document.getElementById('post-titulo').value;
        const conteudo = document.getElementById('post-conteudo').value;
        const categoria = document.getElementById('post-categoria').value;
        const dataAgendada = document.getElementById('post-data-agendada').value || new Date().toISOString();
        const capaFile = document.getElementById('post-capa').files[0];

        if (!titulo || !conteudo) return alert("Preencha o título e o conteúdo!");

        let capaUrl = "";
        if (capaFile) {
            const fileName = `${Date.now()}-${capaFile.name}`;
            const { data: uploadData, error: uploadError } = await _supabase.storage
                .from('capas')
                .upload(`blog/${fileName}`, capaFile);
            
            if (uploadError) throw uploadError;
            const { data: urlData } = _supabase.storage.from('capas').getPublicUrl(`blog/${fileName}`);
            capaUrl = urlData.publicUrl;
        }

        // 1. INSERIR O POST E PEDIR OS DADOS DE VOLTA (.select())
        const { data: novoPost, error: postError } = await _supabase
            .from('blog_posts')
            .insert([{
                titulo, conteudo, capa_url: capaUrl, categoria, data_agendada: dataAgendada
            }])
            .select(); // Essencial para pegar o ID

        if (postError) throw postError;

        // 2. SE O POST FOI CRIADO, CRIAR A NOTIFICAÇÃO IMEDIATAMENTE
        if (novoPost && novoPost.length > 0) {
            console.log("Post criado com ID:", novoPost[0].id);
            
            // Aguarda a notificação ser gravada no banco antes de prosseguir
            await criarNotificacao(titulo, 'post', novoPost[0].id);
            
            alert("Sucesso! Post publicado e notificação enviada.");
            location.reload(); // Só recarrega depois de tudo pronto
        }

    } catch (err) {
        console.error("Erro no processo de publicação:", err.message);
        alert("Erro ao publicar: " + err.message);
    }
}
function toggleModalPost() {
    document.getElementById('modal-post').classList.toggle('hidden');
}




// --- SISTEMA DE COMENTÁRIOS DO BLOG ---

let postAtualIdParaComentarios = null;

async function abrirComentariosBlog(postId) {
    const display = document.getElementById(`blog-comments-${postId}`);
    postAtualIdParaComentarios = postId;

    // Criar a estrutura da área de comentários se ainda não existir
    display.innerHTML = `
        <div class="blog-comments-container">
            <div id="blog-comments-list-${postId}" class="comments-list">
                <p style="opacity:0.5;">A carregar comentários...</p>
            </div>
            <div class="comment-input-group">
                <textarea id="new-blog-comment-${postId}" placeholder="Escreve um comentário..." rows="2"></textarea>
                <button onclick="postarComentarioBlog('${postId}')" class="btn-primary">Enviar</button>
            </div>
        </div>
    `;

    carregarComentariosBlog(postId);
}

async function carregarComentariosBlog(postId) {
    const list = document.getElementById(`blog-comments-list-${postId}`);
    
    const { data, error } = await _supabase
        .from('blog_comentarios')
        .select('*')
        .eq('post_id', postId)
        .order('criado_at', { ascending: true });

    if (error) {
        list.innerHTML = '<p>Erro ao carregar comentários.</p>';
        return;
    }

    if (data.length === 0) {
        list.innerHTML = '<p style="opacity:0.5; padding: 10px 0;">Sê o primeiro a comentar!</p>';
        return;
    }

    list.innerHTML = data.map(com => `
        <div class="comment-card blog-comment">
            <div class="comment-header">
                <strong>${com.user_email}</strong>
                <span>${new Date(com.criado_at).toLocaleDateString()}</span>
            </div>
            <p>${com.conteudo}</p>
        </div>
    `).join('');
}

async function postarComentarioBlog(postId) {
    const { data: { user } } = await _supabase.auth.getUser();
    const input = document.getElementById(`new-blog-comment-${postId}`);
    const conteudo = input.value;

    if (!conteudo.trim()) return;

    const { error } = await _supabase.from('blog_comentarios').insert([{
        post_id: postId,
        user_id: user.id,
        user_email: user.email,
        conteudo: conteudo
    }]);

    if (!error) {
        input.value = '';
        carregarComentariosBlog(postId);
        if (typeof showToast === 'function') showToast("Comentário enviado!");
    } else {
        alert("Erro ao enviar comentário: " + error.message);
    }
}


// --- FUNÇÕES ADMIN BLOG ---

async function eliminarPost(id) {
    if (!confirm("Tem certeza que deseja apagar este post permanentemente?")) return;

    const { error } = await _supabase.from('blog_posts').delete().eq('id', id);

    if (error) {
        alert("Erro ao eliminar: " + error.message);
    } else {
        document.getElementById(`post-${id}`).remove();
        if (typeof showToast === 'function') showToast("Post eliminado!");
    }
}

function prepararEdicaoPost(id) {
    const tituloAtual = document.getElementById(`post-title-${id}`).innerText;
    const conteudoAtual = document.getElementById(`post-text-${id}`).innerText;

    // Transforma o texto em inputs editáveis na própria página
    document.getElementById(`post-title-${id}`).innerHTML = `
        <input type="text" id="edit-post-title-${id}" class="edit-input" value="${tituloAtual}" style="width:100%">`;
    
    document.getElementById(`post-text-${id}`).innerHTML = `
        <textarea id="edit-post-text-${id}" class="edit-input" rows="5" style="width:100%">${conteudoAtual}</textarea>
        <button onclick="salvarEdicaoPost('${id}')" class="btn-primary" style="margin-top:10px">Salvar Alterações</button>
        <button onclick="carregarPosts()" class="btn-secondary">Cancelar</button>`;
}

async function salvarEdicaoPost(id) {
    const novoTitulo = document.getElementById(`edit-post-title-${id}`).value;
    const novoConteudo = document.getElementById(`edit-post-text-${id}`).value;

    const { error } = await _supabase
        .from('blog_posts')
        .update({ titulo: novoTitulo, conteudo: novoConteudo })
        .eq('id', id);

    if (error) {
        alert("Erro ao salvar: " + error.message);
    } else {
        carregarPosts(); // Recarrega o feed para mostrar o texto fixo novamente
        if (typeof showToast === 'function') showToast("Post atualizado!");
    }
}


// --- LÓGICA DE LIKES DO BLOG ---

async function curtirPost(postId) {
    // Evitar que o usuário clique várias vezes na mesma sessão
    const jaCurtiu = localStorage.getItem(`curtiu_${postId}`);
    if (jaCurtiu) {
        if (typeof showToast === 'function') showToast("Você já curtiu este post!", "erro");
        return;
    }

    // 1. Buscar valor atual
    const { data: post } = await _supabase
        .from('blog_posts')
        .select('likes')
        .eq('id', postId)
        .single();

    const novosLikes = (post.likes || 0) + 1;

    // 2. Atualizar no Supabase
    const { error } = await _supabase
        .from('blog_posts')
        .update({ likes: novosLikes })
        .eq('id', postId);

    if (!error) {
        // Atualizar interface
        const countSpan = document.getElementById(`like-count-${postId}`);
        if (countSpan) countSpan.innerText = novosLikes;
        
        // Marcar no localStorage para evitar flood
        localStorage.setItem(`curtiu_${postId}`, true);
        
        // Efeito visual no botão
        document.getElementById(`btn-like-${postId}`).classList.add('liked');
    }
}



async function carregarTickerNoticias() {
    const tickerContainer = document.getElementById('news-ticker');
    if (!tickerContainer) return;

    const { data, error } = await _supabase
        .from('blog_posts')
        .select('id, titulo')
        .order('criado_at', { ascending: false })
        .limit(5); // Pega apenas os 5 mais recentes

    if (error || !data || data.length === 0) {
        tickerContainer.innerHTML = "<span>Confira as novidades no nosso blog oficial!</span>";
        return;
    }

    // Cria as notícias com link para a página do blog
    tickerContainer.innerHTML = data.map(post => `
        <span onclick="window.location.href='blog.html#post-${post.id}'">
            🔥 ${post.titulo}
        </span>
    `).join(' • ');
}


async function verificarConclusaoCurso() {
    // 1. Verifica se o elemento existe na página atual antes de continuar
    const secaoCertificado = document.getElementById('certificacao-section');
    if (!secaoCertificado) return; // Se não existir o elemento, para a função aqui sem dar erro

    // 2. Pegar total de aulas assistidas
    const historico = JSON.parse(localStorage.getItem('historicoAulas') || '[]');
    const totalAssistidas = historico.length;

    // 3. Buscar o total de aulas existentes no banco
    const { count, error } = await _supabase
        .from('aulas')
        .select('*', { count: 'exact', head: true });

    if (error) {
        console.error("Erro ao contar aulas:", error.message);
        return;
    }

    // 4. Se o aluno assistiu a todas, remove a classe hidden
    if (totalAssistidas >= count && count > 0) {
        secaoCertificado.classList.remove('hidden');
    }
}


async function gerarPDFCertificado() {
    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({
        orientation: 'landscape',
        unit: 'mm',
        format: 'a4'
    });

    // 1. Obtém o ID do usuário logado
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert("Usuário não autenticado!");

    // 2. Busca o nome completo na tabela 'profiles'
    const { data: profile } = await _supabase
        .from('profiles')
        .select('full_names')
        .eq('id', user.id)
        .maybeSingle();

    // 3. Define qual nome usar: Nome Completo ou, se vazio, a parte antes do @ do e-mail
    const nomeExibicao = (profile && profile.full_names) 
        ? profile.full_names.toUpperCase() 
        : user.email.split('@')[0].toUpperCase();

    const dataConclusao = new Date().toLocaleDateString();

    // --- DESIGN DO CERTIFICADO ---
    
    // Fundo e Borda
    doc.setFillColor(26, 26, 26); 
    doc.rect(0, 0, 297, 210, 'F');
    doc.setDrawColor(0, 168, 107); 
    doc.setLineWidth(5);
    doc.rect(10, 10, 277, 190);

    // Texto: Título
    doc.setTextColor(0, 168, 107);
    doc.setFontSize(40);
    doc.setFont("helvetica", "bold");
    doc.text("CERTIFICADO DE CONCLUSÃO", 148.5, 60, { align: "center" });

    // Texto: Nome do Aluno
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(20);
    doc.setFont("helvetica", "normal");
    doc.text("Certificamos que", 148.5, 90, { align: "center" });
    
    doc.setFontSize(35);
    doc.setFont("helvetica", "bold");
    doc.text(nomeExibicao, 148.5, 110, { align: "center" }); // <--- NOME COMPLETO AQUI

    // Texto: Detalhes
    doc.setFontSize(18);
    doc.setFont("helvetica", "normal");
    doc.text("concluiu com êxito o treinamento completo da", 148.5, 130, { align: "center" });
    
    doc.setTextColor(0, 168, 107);
    doc.setFontSize(25);
    doc.text("ACADEMIA ADUMI - FOREX TRADERS", 148.5, 145, { align: "center" });

    // Rodapé
    doc.setTextColor(150, 150, 150);
    doc.setFontSize(12);
    doc.text(`Data de Emissão: ${dataConclusao}`, 148.5, 175, { align: "center" });
    doc.text("Verificado por Supabase Authentication", 148.5, 182, { align: "center" });

    // Salvar o arquivo usando o nome do aluno no título do arquivo
    doc.save(`Certificado_Adumi_${nomeExibicao.replace(/\s+/g, '_')}.pdf`);
}




function renderizarGradePosts() {
    const grid = document.getElementById('blog-grid');
    if (!grid) return;

    grid.innerHTML = postsBlogData.map((post, index) => `
        <div class="card-modulo fade-in" 
             onclick="abrirPostDetalhado('${post.id}')" 
             style="animation-delay: ${index * 0.1}s"> 
            <img src="${post.capa_url || 'https://via.placeholder.com/300x180'}" class="capa-modulo">
            <div class="info-modulo">
                <h3>${post.titulo}</h3>
                <small>📅 ${new Date(post.criado_at).toLocaleDateString()}</small>
            </div>
        </div>
    `).join('');


    
}


function filtrarPosts(cat) {
    // 1. Atualizar visual dos botões
    document.querySelectorAll('.btn-filter').forEach(btn => {
        btn.classList.toggle('active', btn.innerText === cat || (cat === 'Todos' && btn.innerText === 'Todos'));
    });

    // 2. Filtrar os dados
    const grid = document.getElementById('blog-grid');
    const postsFiltrados = cat === 'Todos' 
        ? postsBlogData 
        : postsBlogData.filter(p => p.categoria === cat);

    // 3. Renderizar apenas os filtrados
    renderizarGradePosts(postsFiltrados);
}

// Atualize a renderizarGradePosts para aceitar uma lista personalizada
function renderizarGradePosts(listaParaExibir = postsBlogData) {
    const grid = document.getElementById('blog-grid');
    if (!grid) return;

    if (listaParaExibir.length === 0) {
        grid.innerHTML = "<p style='color: gray; text-align: center; grid-column: 1/-1;'>Nenhum post encontrado nesta categoria.</p>";
        return;
    }

    grid.innerHTML = listaParaExibir.map((post, index) => {
        const agora = new Date();
        const dataPost = new Date(post.data_agendada);
        const isAgendado = dataPost > agora;

        return `
            <div class="card-modulo fade-in" 
                 onclick="abrirPostDetalhado('${post.id}')" 
                 style="animation-delay: ${index * 0.1}s; position: relative;">
                
                <div class="badge-categoria">${post.categoria || 'Geral'}</div>
                
                ${isAgendado ? `
                    <span style="background: #ff9800; color: #000; padding: 4px 8px; border-radius: 4px; 
                          font-size: 0.65rem; font-weight: bold; position: absolute; top: 40px; left: 10px; z-index: 10;">
                        ⏳ AGENDADO (${dataPost.toLocaleDateString()} ${dataPost.getHours()}:${dataPost.getMinutes()})
                    </span>
                ` : ''}

                <img src="${post.capa_url || 'https://via.placeholder.com/300x180'}" class="capa-modulo">
                
                <div class="info-modulo">
                    <h3>${post.titulo}</h3>
                    <small>📅 ${dataPost.toLocaleDateString()}</small>
                </div>
            </div>
        `;
    }).join('');
}



async function limparNotificacoes() {
    const { error } = await _supabase
        .from('notificacoes')
        .update({ lida: true })
        .eq('lida', false); // Apenas as que ainda não foram lidas

    if (!error) {
        document.getElementById('notificacao-badge').classList.add('hidden');
        document.getElementById('notificacao-badge').innerText = "0";
        // Opcional: recarregar a lista para mostrar visual de "lido"
        carregarNotificacoes();
    }
}

async function criarNotificacao(tituloConteudo, tipoConteudo, idReferencia) {
    const { error } = await _supabase
        .from('notificacoes')
        .insert([{ 
            titulo: tituloConteudo, 
            tipo: tipoConteudo, 
            referencia_id: idReferencia,
            lida: false 
        }]);

    if (error) {
        console.error("Erro ao inserir na tabela notificacoes:", error.message);
    } else {
        console.log("Linha adicionada na tabela de notificações!");
    }
}

async function carregarNotificacoes() {
    const { data, error } = await _supabase
        .from('notificacoes')
        .select('*')
        .eq('lida', false) // Só pega o que não foi lido
        .order('criado_at', { ascending: false });

    const badge = document.getElementById('notificacao-badge');
    const lista = document.getElementById('lista-notificacoes');

    if (!error && data.length > 0) {
        badge.innerText = data.length;
        badge.classList.remove('hidden');
        
        lista.innerHTML = data.map(n => `
            <div class="notificacao-item" onclick="irParaNotificacao('${n.tipo}', '${n.referencia_id}')">
                <small>${n.tipo === 'post' ? '📰 NOVO POST' : '🎥 NOVA AULA'}</small>
                <span>${n.titulo}</span>
            </div>
        `).join('');
    } else {
        badge.classList.add('hidden');
        lista.innerHTML = '<p style="padding:10px; font-size:0.8rem; color:gray;">Sem notificações novas.</p>';
    }
}

function irParaNotificacao(tipo, id) {
    if (tipo === 'aula') {
        window.location.href = `index.html?aula=${id}`;
    } else {
        window.location.href = `blog.html?post=${id}`;
    }
}

function toggleModalNotificacoes() {
    document.getElementById('modal-notificacoes').classList.toggle('hidden');
    // Ao abrir, podemos esconder o badge (lida)
    document.getElementById('notificacao-badge').classList.add('hidden');
}


async function carregarRanking() {
    const listaRanking = document.getElementById('lista-ranking');
    if (!listaRanking) return;

    // Busca os 10 alunos com mais pontos (AJUSTE 'profiles' SE NECESSÁRIO)
    const { data, error } = await _supabase
        .from('profiles') 
        .select('nome, pontos, nivel')
        .order('pontos', { ascending: false })
        .limit(10);

    if (error) {
        console.error("Erro ao carregar ranking:", error.message);
        return;
    }

    listaRanking.innerHTML = data.map((aluno, index) => `
        <div class="rank-item fade-in" style="animation-delay: ${index * 0.1}s">
            <span class="rank-pos">#${index + 1}</span>
            <span class="rank-nome">${aluno.nome || 'Aluno Anônimo'} 
                <span class="rank-nivel">${aluno.nivel}</span>
            </span>
            <span class="rank-pontos">${aluno.pontos || 0} XP</span>
        </div>
    `).join('');
}




// Altere 'profiles' para o nome exato da sua tabela se for diferente
const TABELA_USER = 'profiles'; 

async function adicionarPontos(quantidade) {
    try {
        const { data: { user } } = await _supabase.auth.getUser();
        if (!user) return;

        // 1. Buscar dados atuais
        const { data: profiles, error: fetchError } = await _supabase
            .from(TABELA_USER)
            .select('pontos')
            .eq('id', user.id)
            .single();

        if (fetchError) throw fetchError;

        const novosPontos = (profiles.pontos || 0) + quantidade;

        // 2. Lógica de Níveis
        let novoNivel = 'Iniciante';
        if (novosPontos >= 500) novoNivel = 'Elite';
        else if (novosPontos >= 200) novoNivel = 'Pro';
        else if (novosPontos >= 50) novoNivel = 'Intermédio';

        // 3. Salvar no Banco
        const { error: updateError } = await _supabase
            .from(TABELA_USER)
            .update({ pontos: novosPontos, nivel: novoNivel })
            .eq('id', user.id);

        if (updateError) throw updateError;

        console.log(`⭐ Ganhaste ${quantidade} XP! Total: ${novosPontos} (${novoNivel})`);
        
        // Opcional: Atualizar o ranking se ele estiver visível na página
        if(document.getElementById('lista-ranking')) carregarRanking();

    } catch (err) {
        console.error("Erro ao processar XP:", err.message);
    }
}

// 1. Carrega a lista de alunos que aguardam aprovação
async function carregarPendentes() {
    const listaDiv = document.getElementById('lista-pendentes');
    if (!listaDiv) return;

    listaDiv.innerHTML = '<p style="text-align: center; opacity: 0.5;">Buscando novos cadastros...</p>';

    const { data: pendentes, error } = await _supabase
        .from('profiles')
        .select('id, nome, email, criado_em')
        .eq('autorizado', false);

    if (error) {
        console.error("Erro ao carregar pendentes:", error.message);
        return;
    }

    if (!pendentes || pendentes.length === 0) {
        listaDiv.innerHTML = '<p style="text-align: center; padding: 20px; opacity: 0.5;">✅ Nenhum aluno aguardando aprovação no momento.</p>';
        return;
    }

    listaDiv.innerHTML = pendentes.map(aluno => `
        <div class="card-modulo" style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 10px; border-left: 4px solid #f1c40f;">
            <div>
                <strong style="display: block; color: var(--primary);">${aluno.nome || 'Sem Nome'}</strong>
                <small style="color: #888;">${aluno.email || 'Email não disponível'}</small>
            </div>
            <div style="display: flex; gap: 10px;">
                <button onclick="autorizarAluno('${aluno.id}')" class="btn-approve">Autorizar ✅</button>
                <button onclick="recusarAluno('${aluno.id}')" class="btn-reject">Recusar</button>
            </div>
        </div>
    `).join('');
}

// 2. Função para dar acesso ao aluno
async function autorizarAluno(id) {
    const { error } = await _supabase
        .from('profiles')
        .update({ autorizado: true })
        .eq('id', id);

    if (error) {
        alert("Erro ao autorizar: " + error.message);
    } else {
        alert("Acesso liberado com sucesso!");
        carregarPendentes(); // Atualiza a lista na tela
    }
}

// 3. Função para deletar um cadastro não desejado
async function recusarAluno(id) {
    if (!confirm("Tem certeza que deseja recusar e excluir este cadastro?")) return;

    const { error } = await _supabase
        .from('profiles')
        .delete()
        .eq('id', id);

    if (error) {
        alert("Erro ao recusar: " + error.message);
    } else {
        carregarPendentes();
    }
}

async function autorizarAluno(id) {
    const { error } = await _supabase
        .from('profiles')
        .update({ autorizado: true })
        .eq('id', id);

    if (!error) {
        alert("Aluno autorizado com sucesso!");
        carregarPendentes(); // Atualiza a lista
    }
}


// 1. Função para carregar a estrutura completa no Admin
async function carregarGestaoConteudo() {
    const container = document.getElementById('gestao-conteudo');
    if (!container) return;

    const { data: modulos, error } = await _supabase
        .from('modulos')
        .select('id, titulo, aulas(id, titulo)')
        .order('id', { ascending: true });

    if (error) return;

    container.innerHTML = modulos.map(mod => `
        <div class="card-modulo" style="margin-bottom: 10px; padding: 0; overflow: hidden;">
            <div onclick="toggleModulo('${mod.id}')" style="display: flex; justify-content: space-between; align-items: center; padding: 15px; cursor: pointer; background: #b37373ff;">
                <h3 style="margin: 0; font-size: 1rem; color: var(--primary);">📦 ${mod.titulo}</h3>
                <div style="display: flex; gap: 10px; align-items: center;">
                    <button onclick="event.stopPropagation(); deletarModulo('${mod.id}')" class="btn-delete-small">Apagar</button>
                    <span id="seta-${mod.id}">▼</span>
                </div>
            </div>
            
            <div id="corpo-${mod.id}" style="display: none; padding: 15px; background: #f8f3f3; border-top: 1px solid #f8f3f3;">
                <ul style="list-style: none; padding: 0; margin: 0;">
                    ${mod.aulas.length > 0 ? mod.aulas.map(aula => `
                        <li style="display: flex; justify-content: space-between; align-items: center; padding: 8px 0; border-bottom: 1px solid #f8f3f3;">
                            <span style="font-size: 0.9rem;">▶ ${aula.titulo}</span>
                            <button onclick="deletarAula('${aula.id}')" class="btn-delete-small">🗑️</button>
                        </li>
                    `).join('') : '<li style="color:gray; font-size:0.8rem;">Nenhuma aula neste módulo.</li>'}
                </ul>
            </div>
        </div>
    `).join('');
}

// Função para abrir/fechar o módulo
function toggleModulo(id) {
    const corpo = document.getElementById(`corpo-${id}`);
    const seta = document.getElementById(`seta-${id}`);
    
    if (corpo.style.display === "none") {
        corpo.style.display = "block";
        seta.innerText = "▲";
    } else {
        corpo.style.display = "none";
        seta.innerText = "▼";
    }
}

// 2. Função para Deletar Módulo (Cuidado!)
async function deletarModulo(id) {
    if (!confirm("AVISO: Apagar um módulo apagará todas as aulas dentro dele. Desejas continuar?")) return;

    const { error } = await _supabase.from('modulos').delete().eq('id', id);

    if (error) alert("Erro: " + error.message);
    else carregarGestaoConteudo();
}




async function autorizarAluno(id) {
    const { error } = await _supabase
        .from('profiles') // Confirme se o nome da sua tabela é 'profiles'
        .update({ autorizado: true })
        .eq('id', id);

    if (error) {
        alert("Erro ao autorizar: " + error.message);
    } else {
        alert("Acesso concedido com sucesso! 🎉");
        carregarPendentes(); // Atualiza a lista automaticamente
    }
}

async function recusarAluno(id) {
    if(!confirm("Deseja realmente excluir este pedido de acesso?")) return;

    const { error } = await _supabase
        .from('profiles')
        .delete()
        .eq('id', id);

    if (error) alert("Erro ao recusar: " + error.message);
    else carregarPendentes();
}



window.onload = async () => {
    // 1. SEGURANÇA: Bloqueia o usuário se não estiver autorizado
    await checkUser(); 

    // 2. CARREGAMENTO: Verifica se o elemento existe antes de chamar a função
    if (document.getElementById('profiles-nome')) carregarDadosPerfil();
    if (document.getElementById('lista-notificacoes')) carregarNotificacoes();
    
    // Chama a verificação de curso (que já tem a proteção interna contra erros)
    verificarConclusaoCurso();
};


let player; // Variável global para o player

// Esta função é chamada automaticamente pela API do YouTube
function onYouTubeIframeAPIReady() {
    // Inicialmente vazio ou com um vídeo padrão
}

// Função que você deve chamar quando o aluno clica em uma aula
function carregarVideoYouTube(videoId) {
    if (player) {
        player.loadVideoById(videoId);
    } else {
        player = new YT.Player('player', {
            height: '360',
            width: '640',
            videoId: videoId,
            playerVars: {
                'rel': 0,
                'modestbranding': 1,
                'controls': 1 // Mantemos os controles nativos para evitar bugs
            }
        });
    }
}

// --- FUNÇÕES DOS BOTÕES CUSTOMIZADOS ---

function forward10() {
    if (player) {
        const currentTime = player.getCurrentTime();
        player.seekTo(currentTime + 10, true);
    }
}

function rewind10() {
    if (player) {
        const currentTime = player.getCurrentTime();
        player.seekTo(currentTime - 10, true);
    }
}

function changeSpeed(speed) {
    if (player) {
        player.setPlaybackRate(parseFloat(speed));
    }
}

async function salvarTrade() {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return alert("Você precisa estar logado!");

    const btn = document.querySelector('.btn-submit');
    const inputAntes = document.getElementById('file-antes');
    const inputDepois = document.getElementById('file-depois');
    const ativo = document.getElementById('trade-ativo').value;
    const descricao = document.getElementById('trade-descricao').value;

    if (!ativo) return alert("Por favor, digite o nome do ativo.");

    btn.innerText = "⏳ Enviando imagens...";
    btn.disabled = true;

    // 1. Chama a função de upload para as duas imagens
    const urlAntes = await uploadImagem(inputAntes.files[0]);
    const urlDepois = await uploadImagem(inputDepois.files[0]);

    // 2. Prepara os dados para o banco
    const dataInput = document.getElementById('trade-data').value;
    const dataFormatada = dataInput ? new Date(dataInput).toISOString() : new Date().toISOString();

    const dados = {
        user_id: user.id,
        ativo: ativo,
        horario: dataFormatada,
        descricao: descricao,
        resultado: document.getElementById('trade-resultado').value,
        foto_antes: urlAntes || 'https://via.placeholder.com/300x150?text=Sem+Foto',
        foto_depois: urlDepois || 'https://via.placeholder.com/300x150?text=Sem+Foto'
    };

    // 3. Salva na tabela
    const { error } = await _supabase.from('trades').insert([dados]);

    if (error) {
        alert("Erro ao salvar trade: " + error.message);
    } else {
        alert("Trade registrada com sucesso! ✅");
        // Limpar campos
        document.getElementById('trade-ativo').value = '';
        document.getElementById('trade-descricao').value = '';
        inputAntes.value = '';
        inputDepois.value = '';
        // Recarregar lista
        carregarTrades('total');
    }

    btn.innerText = "Publicar no Jornal";
    btn.disabled = false;
}


async function carregarTrades(filtro = 'total') {
    const { data: { user } } = await _supabase.auth.getUser();
    if (!user) return;

    let query = _supabase.from('trades').select('*').eq('user_id', user.id).order('horario', { ascending: false });

    // Lógica de Filtro de Data
    const agora = new Date();
    if (filtro === 'semana') {
        const seteDias = new Date();
        seteDias.setDate(agora.getDate() - 7);
        query = query.gte('horario', seteDias.toISOString());
    } else if (filtro === 'mes') {
        const umMesAtras = new Date();
        umMesAtras.setMonth(agora.getMonth() - 1);
        query = query.gte('horario', umMesAtras.toISOString());
    }

    const { data: trades, error } = await query;
    if (error) {
        console.error("Erro ao carregar:", error.message);
        return;
    }

    // NOME CORRETO DA FUNÇÃO ABAIXO
    renderizarDashboard(trades);
}

function renderizarDashboard(trades) {
    const lista = document.getElementById('lista-trades');
    const winrateText = document.getElementById('winrate-percent');
    const totalText = document.getElementById('total-trades');
    const ratioText = document.getElementById('ratio-trades');
    
    if (!lista) return;
    lista.innerHTML = '';
    
    if (!trades || trades.length === 0) {
        lista.innerHTML = '<p style="grid-column: 1/-1; text-align: center; padding: 20px; opacity: 0.5;">Nenhuma trade encontrada.</p>';
        winrateText.innerText = "0%";
        totalText.innerText = "0";
        ratioText.innerText = "0 / 0";
        return;
    }

    let takes = 0;
    trades.forEach(trade => {
        if(trade.resultado === 'Take') takes++;
        
        const card = `
            <div class="trade-card">
                <div class="trade-images">
                    <img src="${trade.foto_antes || 'https://via.placeholder.com/150'}" alt="Antes">
                    <img src="${trade.foto_depois || 'https://via.placeholder.com/150'}" alt="Depois">
                    <div class="result-badge ${trade.resultado === 'Take' ? 'take-bg' : 'loss-bg'}">
                        ${trade.resultado.toUpperCase()}
                    </div>
                </div>
                <div class="info-content">
                    <div>
                        <h4>${trade.ativo}</h4>
                        <span>${new Date(trade.horario).toLocaleDateString()}</span>
                    </div>
                    <i class="fas fa-chart-line" style="opacity: 0.2"></i>
                </div>
            </div>
        `;
        lista.innerHTML += card;
    });

    const winrate = ((takes / trades.length) * 100).toFixed(1);
    winrateText.innerText = `${winrate}%`;
    winrateText.style.color = winrate >= 50 ? '#00a86b' : '#ff4757';
    totalText.innerText = trades.length;
    ratioText.innerText = `${takes}T / ${trades.length - takes}L`;
}


// FUNÇÃO PARA FAZER O UPLOAD DA IMAGEM PARA O STORAGE DO SUPABASE
async function uploadImagem(file) {
    if (!file) return null;
    
    try {
        const fileExt = file.name.split('.').pop();
        const fileName = `${Math.random() * 1000000}.${fileExt}`; // Nome aleatório para evitar conflitos
        const filePath = `trades_folder/${fileName}`;

        // Faz o upload para o bucket chamado 'trades'
        const { data, error } = await _supabase.storage
            .from('trades')
            .upload(filePath, file);

        if (error) throw error;

        // Pega a URL pública da imagem após o upload
        const { data: publicUrl } = _supabase.storage.from('trades').getPublicUrl(filePath);
        return publicUrl.publicUrl;

    } catch (error) {
        console.error("Erro no upload da imagem:", error.message);
        return null;
    }
}


// Chame carregarRanking() dentro do window.onload
// Chame carregarNotificacoes() no window.onload de todas as páginas


// CHAMA ESTA FUNÇÃO DENTRO DO SEU window.onload OU checkUser()
// Exemplo: no final da sua função loadData()



async function listarAlunosAdm() {
    const listaContainer = document.getElementById('lista-alunos-adm');
    if (!listaContainer) return;

    // Tente dar um console.log aqui para ver se a função é executada
    console.log("Buscando alunos...");

    const { data: alunos, error } = await _supabase
        .from('profiles')
        .select('full_name, email')
        .order('full_name', { ascending: true });

    if (error) {
        console.error("Erro Supabase:", error.message);
        return;
    }

    console.log("Alunos encontrados:", alunos);

    if (alunos.length === 0) {
        listaContainer.innerHTML = '<tr><td colspan="3">Nenhum aluno encontrado no banco.</td></tr>';
        return;
    }

    listaContainer.innerHTML = '';
    alunos.forEach(aluno => {
        const inicial = aluno.full_name ? aluno.full_name.charAt(0).toUpperCase() : '?';
        const row = `
            <tr>
                <td>
                    <div style="display:flex; align-items:center; gap:10px;">
                        <div style="width:30px; height:30px; background:#1a1a1a; color:white; border-radius:50%; display:flex; align-items:center; justify-content:center; font-weight:bold;">${inicial}</div>
                        ${aluno.full_name || 'Sem Nome'}
                    </div>
                </td>
                <td style="color: #0984e3;">${aluno.email || 'Sem Email'}</td>
                <td style="text-align: right;">
                    <button class="btn-detalhes" onclick="verPerfil('${aluno.email}')">Ver Detalhes</button>
                </td>
            </tr>
        `;
        listaContainer.innerHTML += row;
    });
}


async function verPerfil(emailAluno) {
    const modal = document.getElementById('modal-detalhes');
    const listaTrades = document.getElementById('modal-lista-trades');
    
    // 1. Mostrar modal e limpar dados antigos
    modal.style.display = 'flex';
    listaTrades.innerHTML = '<p>A carregar trades...</p>';

    try {
        // 2. Buscar dados do perfil para o cabeçalho do modal
        const { data: perfil } = await _supabase
            .from('profiles')
            .select('*')
            .eq('email', emailAluno)
            .single();

        document.getElementById('modal-nome-aluno').innerText = perfil.full_name || 'Sem Nome';
        document.getElementById('modal-email-aluno').innerText = perfil.email;
        document.getElementById('modal-avatar').innerText = perfil.full_name ? perfil.full_name.charAt(0).toUpperCase() : '?';

        // 3. Buscar as trades deste aluno específico usando o ID dele
        const { data: trades, error } = await _supabase
            .from('trades')
            .select('*')
            .eq('user_id', perfil.id)
            .order('horario', { ascending: false });

        if (error) throw error;

        // 4. Calcular estatísticas rápidas
        const takes = trades.filter(t => t.resultado === 'Take').length;
        const winrate = trades.length > 0 ? ((takes / trades.length) * 100).toFixed(1) : 0;
        
        document.getElementById('modal-winrate').innerText = `${winrate}%`;
        document.getElementById('modal-total').innerText = trades.length;

        // 5. Renderizar mini cards de trades
        listaTrades.innerHTML = '';
        if (trades.length === 0) {
            listaTrades.innerHTML = '<p style="grid-column: 1/-1;">Este aluno ainda não registou trades.</p>';
        } else {
            trades.forEach(trade => {
                const card = `
                    <div style="border: 1px solid #eee; border-radius: 10px; overflow: hidden; font-size: 0.8rem;">
                        <img src="${trade.foto_antes}" style="width: 100%; height: 80px; object-fit: cover;">
                        <div style="padding: 10px;">
                            <strong>${trade.ativo}</strong>
                            <span style="color: ${trade.resultado === 'Take' ? '#00a86b' : '#ff4757'}; float: right;">
                                ${trade.resultado}
                            </span>
                        </div>
                    </div>
                `;
                listaTrades.innerHTML += card;
            });
        }
    } catch (err) {
        console.error("Erro ao carregar detalhes:", err.message);
        alert("Erro ao carregar dados do aluno.");
    }
}

function fecharModal() {
    document.getElementById('modal-detalhes').style.display = 'none';
}


window.fecharModal = function() {
    const modal = document.getElementById('modal-detalhes');
    if (modal) {
        modal.style.display = 'none';
        console.log("Modal fechado com sucesso!");
    } else {
        console.log("Erro: Elemento modal-detalhes não encontrado.");
    }
};


function toggleMobileMenu() {
    const nav = document.getElementById('nav-links');
    nav.classList.toggle('active');
}
// --- 7. INICIALIZAÇÃO ---
loadTheme();
checkUser();