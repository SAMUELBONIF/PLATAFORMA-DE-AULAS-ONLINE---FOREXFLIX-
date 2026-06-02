async function playVideo(aulaId, videoUrlOuId, titulo, desc, pdf) {
    console.log("Recebido aulaId:", aulaId);
    const materialArea = document.getElementById('view-material');
    if (materialArea) {
        materialArea.innerHTML = pdf ? `<a href="${pdf}" target="_blank" class="btn-download">Material PDF</a>` : '';
    }

    // Carregar comentários da aula usando o ID real
    carregarComentarios(aulaId);
    
    // Salvar progresso
    localStorage.setItem('ultimaAula', JSON.stringify({ aulaId, videoUrlOuId, titulo, desc, pdf }));
} console.log("Recebido videoUrl:", videoUrlOuId);

    // Validação de segurança
    if (!aulaId || aulaId.toString().includes('http')) {
        console.error("ERRO CRÍTICO: A função playVideo recebeu uma URL no lugar do ID!");
        return;
    }

    // Extrair apenas o código (ex: fbIlhMJpP10) do link completo
    const videoID = extrairVideoID(videoUrlOuId);
    const embedUrl = `https://www.youtube.com/embed/${videoID}?rel=0&modestbranding=1`;
    
    // Atualiza a tela
    const player = document.getElementById('video-player');
    if (player) {
        player.innerHTML = `<iframe src="${embedUrl}" allowfullscreen frameborder="0"></iframe>`;
    }
    
    document.getElementById('view-titulo').innerText = titulo;
    document.getElementById('view-desc').innerText = desc || "";
    
   

// Função auxiliar para limpar o link do YouTube
function extrairVideoID(url) {
    if (!url) return '';
    const regExp = /^.*(youtu.be\/|v\/|u\/\w\/|embed\/|watch\?v=|\&v=)([^#\&\?]*).*/;
    const match = url.match(regExp);
    return (match && match[2].length === 11) ? match[2] : url;
}




function renderAulas(modulo) {
    const lista = document.getElementById('lista-aulas');
    if (!lista) return;
    
    const isAdmin = document.getElementById('btn-admin').style.display !== 'none';
    lista.innerHTML = ''; 

    if (!modulo.aulas || modulo.aulas.length === 0) {
        lista.innerHTML = '<li style="padding:10px; opacity:0.5">Nenhuma aula cadastrada.</li>';
        return;
    }

    modulo.aulas.forEach(aula => {
        const li = document.createElement('li');
        li.className = 'aula-item-container';
        
        const span = document.createElement('span');
        span.style.cursor = 'pointer';
        span.style.flexGrow = '1';
        span.innerText = `▶ ${aula.titulo}`;
        
        // ORDEM CORRETA (Baseada na sua tabela do Supabase):
        // 1º aula.id (UUID) -> Vai para aulaId
        // 2º aula.video_id (Link do YT) -> Vai para videoUrlOuId
        // 3º aula.titulo (Texto) -> Vai para titulo
        span.onclick = () => {
            playVideo(
                aula.id, 
                aula.video_id, 
                aula.titulo, 
                aula.descricao, 
                aula.pdf_link
            );
        };

        li.appendChild(span);

        if (isAdmin) {
            const btnDel = document.createElement('button');
            btnDel.className = 'btn-delete';
            btnDel.innerText = 'X';
            btnDel.onclick = (e) => {
                e.stopPropagation();
                deleteAula(aula.id);
            };
            li.appendChild(btnDel);
        }
        lista.appendChild(li);
    });
}


